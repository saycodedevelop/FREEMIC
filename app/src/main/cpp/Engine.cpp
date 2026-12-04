#include "AudioCore.h"
#include "PlayoutBuffer.h"
#include "MixerDsp.h"
#include "PopFilter.h"
#include "FeedbackSuppressor.h"
#include "AutoLevel.h"
#include "PitchShift.h"
#include "RecordTap.h"
#include "OpusTransport.h"
#include "Resend.h"
#include "PacketCrypto.h"
#include <oboe/Oboe.h>
#include <jni.h>
#include <arpa/inet.h>
#include <netinet/in.h>
#include <android/multinetwork.h>
#include <sys/socket.h>
#include <sys/resource.h>
#include <poll.h>
#include <unistd.h>
#include <chrono>
#include <cstring>
#include <memory>
#include <mutex>
#include <thread>

using namespace kl;
static_assert(std::atomic<float>::is_always_lock_free, "audio controls must be lock free");
static_assert(MaxPacketBytes + TagBytes <= ResendHistory::MaxBytes, "the sender keeps any packet for resend, sealed too");

// Microphone mixer slots. Keep equal to HostSessions.MAX_MICROPHONES (Kotlin).
// ~220 KB per slot (inbound queue + 640 ms playout ring + 0.8.7 Opus hold of 16 packets), heap-allocated with the Engine; stereo
// music sessions use the same blocks (PCM16, see AudioCore.h), so the size is unchanged.
static constexpr size_t MaxPeers = 8;
/** Values per slot in peerStats(): id, peak bits, playout ms, notches, format, concealed blocks,
 *  (0.8.5) lost, recovered and late packets, and (0.9.1) 1 once its packets arrive encrypted. */
static constexpr size_t PeerStatsStride = 10;
static int64_t nowMs() {
    return std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now().time_since_epoch()).count();
}

class Engine final : public oboe::AudioStreamDataCallback, public oboe::AudioStreamErrorCallback {
    struct Peer {
        std::atomic<uint32_t> id{0}, ip{0};
        std::atomic<int> channels{1}; // 2 for a stereo music session; stored before `id`
        Queue<64> queue;
        PlayoutBuffer playout;
        ChannelControl control; // Per-channel fader/mute, reset when the slot gets a new session.
        ChannelStrip strip; // Vocal removal, bass/treble, reverb send; reset with the fader.
        PitchShifter pitch; // Song key (music channels; the repository rejects microphones).
        PopFilter pop; // Pop & wind filter (mono microphones); off until the repository enables it.
        FeedbackSuppressor feedback; // Howl notches (mono microphones); off until the repository enables it.
        AutoLevel leveler; // Auto level (mono microphones); off until the repository sets the mode.
        std::atomic<int> duck{0}; // kl::DuckRole (music ducking); None until the repository sets it.
        OpusReceiver opus; // Opus packets of the session (network thread only).
        std::atomic<int> format{0}; // Last packet's format (FormatPcm16 / FormatOpus; 0 = none yet).
        std::atomic<uint32_t> missing{0}; // Concealed blocks of the session (audio callback), for the Auto transport.
        // 0.8.5: sequence gaps of the session's packets and resend requests (network thread only).
        ResendRequests resend;
        std::atomic<bool> resendOn{false}; // The sender announced RESEND: ask it for missing PCM packets.
        std::atomic<bool> resendOpus{false}; // 0.8.7: it also announced RED: Opus packets too (music waits for them).
        sockaddr_in audioFrom{}; // Where the session's audio comes from (network thread only).
        uint32_t fromId=0; // Session of audioFrom (network thread only).
        std::atomic<uint32_t> lost{0}, recovered{0}, late{0}; // For the signal light's cause.
        // 0.9.1: the session's audio key (KL1 KEY), and whether its packets arrive sealed; from the
        // first sealed packet on, plain packets of the session are dropped.
        SessionKey key;
        std::atomic<bool> sealed{false};
        std::atomic<float> level{0}; // Pre-fader peak since the last peerStats() poll.
        std::atomic<int> bufferMs{0}; // Playout target, written by the audio callback.
        std::atomic<int> buffer{0}; // kl::BufferRequest; FollowGlobal for a new session.
        uint32_t playingId=0;
    };
    std::array<Peer,MaxPeers> peers;
    Queue<32> captured;
    std::shared_ptr<oboe::AudioStream> stream;
    std::thread worker;
    std::atomic<bool> running{false}, failed{false};
    std::atomic<float> vu{0}, hostGain{1};
    std::atomic<int> underruns{0}, queuedMs{0}, delayMs{0};
    bool mic=false;
    bool external=false; // Sender fed by pushExternal (music capture) instead of an Oboe input.
    bool stereo=false; // Music sender whose host accepted STEREO: 984-byte L/R packets.
    int outputChannels=2; // Host: channel count of the opened output stream (set before start).
    std::atomic<bool> fast{true};
    std::atomic<bool> muted{false}; // Mic only: written by JNI, read by the audio callback.
    // Mic only: the main device is measuring latency (KL1 MEASURE): send the raw microphone
    // (mute still applies) instead of the gain/gate/EQ/echo/reverb output.
    std::atomic<bool> measureBypass{false};
    MuteRamp muteRamp;
    int socketFd=-1;
    sockaddr_in destination{};
    uint32_t session=0;
    Effects effects;
    Dsp dsp;
    Block capture{};
    int captureOffset=0;
    std::array<float, Rate/2+1> delayLeft{}, delayRight{};
    size_t delayPos=0;
    float smoothHostGain=1;
    // Host only (created by start before the stream opens): shared master reverb (~108 KB), echo (48 KB)
    // and the latency probe (1.8 MB capture on its first measurement, ~3.5 MB of FFT buffers
    // on the analyzer thread).
    std::unique_ptr<Reverb> reverb;
    std::unique_ptr<Echo> echo;
    // Sender (0.8.3): the codec the main device asked for (Kotlin thread writes, network thread applies).
    std::atomic<int> opusKbps{0}, opusBlocks{2}, codecVersion{0};
    std::atomic<bool> opusRed{false}; // 0.8.7: attach the previous packet (format 3)
    OpusSender opus; // Network thread only.
    int appliedCodec=0;
    bool opusActive=false;
    // Sender (0.8.5): packets kept for resend requests (0.8.7 also Opus), and pauses in what was sent (network thread).
    ResendHistory history;
    SendPauses pauses;
    std::atomic<uint32_t> pausedBlocks{0};
    // Sender (0.9.1): the session's audio key once the main device answered KL1 KEY; until then the
    // audio is held back for KeyWaitMs after the start, then sent plain (older main devices).
    SessionKey sendKey;
    int64_t plainFrom=0;
    Ducker ducker; // Lowers music channels while microphones are heard (audio callback only).
    Ducker talker=Ducker::talkover(); // 0.8.8: lowers every music channel while the MC talks (audio callback only).
    std::atomic<bool> ducking{false}, talkingOver{false}; // Written by the callback, read by the repository's poll.
    std::unique_ptr<LatencyProbe> probe;
    std::atomic<uint32_t> probeSession{0}; // session id of the last measureLatency request
    // Runs the probe's FFT analysis during a measurement (not the audio callback, not the
    // network worker: a phone may need ~10 ms per repeat). Ends with the measurement.
    std::thread analyzer;
    // Final mix copied for recording (1 MB on the first take); token of the current take.
    RecordTap recorder;
    int recordingToken=0;
    // Host only: feedback analysis thread (FFT every 25 ms per channel with the switch on).
    FeedbackWorker feedbackWorker;

    bool openAudio(int deviceId) {
        oboe::AudioStreamBuilder builder;
        // The host renders a stereo bus; the microphone stays mono. Oboe converts the channel
        // count when a route cannot (mono Bluetooth SCO, mono speakers); the callback follows
        // whatever count the stream finally reports.
        builder.setDirection(mic ? oboe::Direction::Input : oboe::Direction::Output)
            ->setPerformanceMode(oboe::PerformanceMode::LowLatency)
            ->setSharingMode(oboe::SharingMode::Exclusive)
            ->setSampleRate(Rate)->setChannelCount(mic ? 1 : 2)->setFormat(oboe::AudioFormat::Float)
            ->setFormatConversionAllowed(true)->setChannelConversionAllowed(true)
            ->setSampleRateConversionQuality(oboe::SampleRateConversionQuality::Medium)
            ->setDataCallback(this)->setErrorCallback(this);
        if (mic) builder.setInputPreset(oboe::InputPreset::Unprocessed);
        else builder.setUsage(oboe::Usage::Game)->setContentType(oboe::ContentType::Music);
        if (deviceId != 0) builder.setDeviceId(deviceId);
        auto result=builder.openStream(stream);
        if (result != oboe::Result::OK) {
            builder.setSharingMode(oboe::SharingMode::Shared);
            result=builder.openStream(stream);
        }
        if (result != oboe::Result::OK && !mic) {
            // Last resort for outputs that refuse stereo entirely: the 0.5.0 mono stream.
            builder.setChannelCount(1);
            result=builder.openStream(stream);
        }
        if (result != oboe::Result::OK || !stream || stream->getSampleRate()!=Rate) return false;
        outputChannels=std::max(1, stream->getChannelCount());
        stream->setBufferSizeInFrames(stream->getFramesPerBurst()*((mic || fast.load()) ? 2 : 4));
        return stream->requestStart()==oboe::Result::OK;
    }
    void networkLoop() {
        setpriority(PRIO_PROCESS, 0, -16); // Best effort for the audio network worker.
        std::array<uint8_t,2048> bytes{};
        while (running.load(std::memory_order_acquire)) {
            if (mic) {
                Block b;
                int budget=8;
                // The main device's KL1 CODEC (0.8.3): Opus at this bitrate and packet length, or PCM.
                const int version=codecVersion.load(std::memory_order_acquire);
                if (version!=appliedCodec) {
                    appliedCodec=version;
                    const int kbps=opusKbps.load(std::memory_order_relaxed);
                    opusActive=kbps>0 && opus.configure(stereo ? 2 : 1, opusBlocks.load(std::memory_order_relaxed), kbps*1000, external,
                                                        opusRed.load(std::memory_order_relaxed));
                }
                uint8_t key[KeyBytes];
                const bool secure=sendKey.get(session, key);
                const bool hold=!secure && nowMs()<plainFrom; // waiting for the main device's key (0.9.1)
                while (budget-- && captured.pop(b)) {
                    if (hold) continue;
                    int length=opusActive ? opus.push(b, bytes.data()) : 0;
                    if (opusActive && length==0) continue; // collecting a 10 ms packet
                    const bool pcm=length<=0;
                    if (pcm) length=encode(b, bytes.data()); // PCM: 504 mono, 984 stereo
                    if (secure) length=sealPacket(key, bytes.data(), length); // 0.9.1: + 16 bytes, KLE1
                    if (length<=0) continue;
                    sendto(socketFd, bytes.data(), length, MSG_DONTWAIT,
                        reinterpret_cast<sockaddr*>(&destination), sizeof(destination));
                    history.sent(get32(bytes.data()+8), bytes.data(), length); // by the packet's first sequence (sealed as sent)
                    pauses.sent(nowMs());
                    pausedBlocks.store(pauses.pausedBlocks(), std::memory_order_relaxed);
                }
                crypto_wipe(key, sizeof(key));
                // Resend requests from the main device (0.8.5): the same packets again.
                std::array<uint8_t,64> request{};
                for (int n=0;n<8;++n) {
                    sockaddr_in from{}; socklen_t fromLength=sizeof(from);
                    const int count=recvfrom(socketFd, request.data(), request.size(), MSG_DONTWAIT,
                        reinterpret_cast<sockaddr*>(&from), &fromLength);
                    if (count<0) break;
                    if (from.sin_addr.s_addr!=destination.sin_addr.s_addr) continue;
                    history.answer(request.data(), count, [this](const uint8_t* packet, int length) {
                        sendto(socketFd, packet, length, MSG_DONTWAIT, reinterpret_cast<sockaddr*>(&destination), sizeof(destination));
                    });
                }
                std::this_thread::sleep_for(std::chrono::milliseconds(1));
            } else {
                pollfd fd{socketFd, POLLIN, 0};
                const bool ready=poll(&fd,1,10)>0;
                // Drain a bounded burst per wake-up: up to MaxPeers mics each send 200 packets/s.
                for (int budget=ready ? 4*int(MaxPeers) : 0; budget>0; --budget) {
                    sockaddr_in from{}; socklen_t length=sizeof(from);
                    int count=recvfrom(socketFd, bytes.data(), bytes.size(), MSG_DONTWAIT,
                        reinterpret_cast<sockaddr*>(&from), &length);
                    if (count<0) break;
                    // 0.9.1: a sealed packet opens only with its session's key (else it is dropped).
                    const bool wasSealed=isSealed(bytes.data(),count);
                    if (wasSealed && !(count=openSealed(bytes.data(),count,from.sin_addr.s_addr))) continue;
                    PacketInfo info;
                    if (!parsePacket(bytes.data(),count,info)) continue;
                    for (auto& peer:peers) {
                        auto id=peer.id.load(std::memory_order_acquire);
                        if (!id || id!=info.session || peer.ip.load()!=from.sin_addr.s_addr) continue;
                        // Stereo packets only from sessions that negotiated STEREO, mono otherwise.
                        if (info.channels!=peer.channels.load(std::memory_order_relaxed)) break;
                        // An encrypted session's plain packets are not its own (0.9.1).
                        if (!wasSealed && peer.sealed.load(std::memory_order_relaxed)) break;
                        peer.format.store(info.format,std::memory_order_relaxed);
                        // 0.8.5: sequence gaps (lost / recovered) and where to ask for missing packets
                        // (PCM; 0.8.7 Opus from senders that resend it; blocks carried by format 3 are recovered).
                        const bool pcm=info.format==FormatPcm16;
                        const bool opusResend=peer.resendOpus.load(std::memory_order_relaxed);
                        const int64_t now=nowMs();
                        peer.resend.arrived(id, info.sequence, pcm ? 1 : info.frames/Frames, now, pcm || opusResend, carriedBlocks(info));
                        peer.audioFrom=from; peer.fromId=id;
                        peer.lost.store(peer.resend.lostPackets(),std::memory_order_relaxed);
                        peer.recovered.store(peer.resend.recoveredPackets(),std::memory_order_relaxed);
                        if (info.format==FormatPcm16) {
                            Block block;
                            if (decode(bytes.data(),count,block)) peer.queue.push(block); // Reorder and conceal on the audio consumer.
                        } else {
                            // Opus (0.8.3): decoded here into 5 ms blocks, a gap filled from the next packet
                            // (format 3) or concealed by Opus; music waits a little for resent packets (0.8.7).
                            peer.opus.setHold(opusHoldMs(opusResend, peer.buffer.load(std::memory_order_relaxed)==int(BufferRequest::Stable),
                                                         peer.bufferMs.load(std::memory_order_relaxed)));
                            peer.opus.receive(info, now, [&peer](const Block& block) { peer.queue.push(block); });
                        }
                        break;
                    }
                }
                // Missing packets: ask at once, retries every 20 ms (also without new packets); Opus
                // packets that waited long enough for a resent one go on (0.8.7).
                const int64_t now=nowMs();
                for (auto& peer:peers) {
                    askResend(peer);
                    if (peer.opus.held()) peer.opus.flush(now, [&peer](const Block& block) { peer.queue.push(block); });
                }
            }
        }
    }
    /** Host, network thread (0.9.1): opens a sealed packet in place with the key of its live session
     *  from that address; the KLA1 length, or 0 (no such session, no key yet, not authentic). */
    int openSealed(uint8_t* packet, int length, in_addr_t ip) {
        const uint32_t id=get32(packet+4);
        for (auto& peer:peers) {
            if (!id || peer.id.load(std::memory_order_acquire)!=id || peer.ip.load()!=ip) continue;
            uint8_t key[KeyBytes];
            if (!peer.key.get(id, key)) return 0;
            const int plain=openPacket(key, packet, length);
            crypto_wipe(key, sizeof(key));
            if (plain) peer.sealed.store(true, std::memory_order_relaxed);
            return plain;
        }
        return 0;
    }
    /** Host, network thread: sends the resend requests that are due for one channel (0.8.5). */
    void askResend(Peer& peer) {
        const auto id=peer.id.load(std::memory_order_acquire);
        if (!id || peer.fromId!=id || !peer.resendOn.load(std::memory_order_relaxed)) return;
        std::array<uint8_t,ResendBytes> request{};
        for (int n=0;n<4;++n) {
            const int length=peer.resend.request(request.data(), nowMs());
            if (!length) break;
            sendto(socketFd, request.data(), length, MSG_DONTWAIT, reinterpret_cast<sockaddr*>(&peer.audioFrom), sizeof(peer.audioFrom));
        }
    }
    void preparePeer(Peer& p) {
        const auto id=p.id.load(std::memory_order_acquire);
        if (p.playingId!=id) {
            const int layout=p.channels.load(std::memory_order_relaxed);
            p.playingId=id; p.playout.reset(id,layout); p.control.snap(); p.strip.snap(layout==2); p.pitch.snap(layout==2); p.pop.snap(layout==2);
            p.feedback.snap(layout==2); p.leveler.snap(layout==2);
        }
        Block block;
        int budget=64;
        while (budget-- && p.queue.pop(block)) if (id && block.session==id) p.playout.push(block);
    }
public:
    ~Engine() { stop(); }
    void lowLatency(bool enabled) {
        fast.store(enabled);
        if (stream && !mic) stream->setBufferSizeInFrames(stream->getFramesPerBurst()*(enabled ? 2 : 4));
    }
    bool start(bool isMic, const char* ip, uint32_t id, int deviceId, uint64_t network=0, bool externalSource=false,
               bool stereoSource=false) {
        mic=isMic; external=isMic && externalSource; stereo=external && stereoSource; session=id;
        history.reset(isMic ? id : 0); pauses.reset(); pausedBlocks.store(0);
        sendKey.clear(); plainFrom=nowMs()+KeyWaitMs;
        capture.session=id; capture.channels=stereo ? 2 : 1;
        if (!mic) { reverb=std::make_unique<Reverb>(); echo=std::make_unique<Echo>(); probe=std::make_unique<LatencyProbe>(); }
        socketFd=socket(AF_INET,SOCK_DGRAM,0);
        if (socketFd<0) return false;
        if (mic && network && android_setsocknetwork(network, socketFd) != 0) { stop(); return false; }
        int buffer=262144;
        setsockopt(socketFd,SOL_SOCKET,SO_RCVBUF,&buffer,sizeof(buffer));
        if (mic) {
            // 0.8.4: DSCP EF (46) puts the audio in Wi-Fi's voice queue (WMM AC_VO): it goes ahead
            // of bulk traffic and waits less for the air. Routers that ignore it change nothing.
            int tos=AudioTos;
            setsockopt(socketFd,IPPROTO_IP,IP_TOS,&tos,sizeof(tos));
            destination.sin_family=AF_INET; destination.sin_port=htons(AudioPort);
            if (inet_pton(AF_INET,ip,&destination.sin_addr)!=1) { stop(); return false; }
        } else {
            sockaddr_in local{}; local.sin_family=AF_INET; local.sin_port=htons(AudioPort);
            local.sin_addr.s_addr=htonl(INADDR_ANY);
            if (bind(socketFd,reinterpret_cast<sockaddr*>(&local),sizeof(local))<0) { stop(); return false; }
        }
        muteRamp.reset(muted.load()); // Before the stream exists: no race with the callback.
        running.store(true,std::memory_order_release);
        worker=std::thread([this] { networkLoop(); });
        if (!external && !openAudio(deviceId)) { stop(); return false; }
        if (!mic) feedbackWorker.start([this] { for (auto& p:peers) p.feedback.analyze(); });
        return true;
    }
    void stop() {
        if (stream) { stream->requestStop(); stream->close(); stream.reset(); }
        running.store(false,std::memory_order_release);
        feedbackWorker.stop();
        if (worker.joinable()) worker.join();
        if (analyzer.joinable()) analyzer.join();
        if (socketFd>=0) { close(socketFd); socketFd=-1; }
    }
    bool allow(uint32_t id, const char* ip, bool stereoPeer) {
        in_addr address{};
        if (!id || inet_pton(AF_INET,ip,&address)!=1) return false;
        for (auto& p:peers) if (p.id.load()==0) {
            // Defaults are visible to the callback before it can see the new session id.
            p.control.resetControls(); p.strip.resetControls(); p.pitch.resetControls(); p.pop.resetControls();
            p.feedback.resetControls(); p.leveler.resetControls(); p.level.store(0); p.duck.store(int(DuckRole::None)); p.format.store(0);
            p.buffer.store(int(BufferRequest::FollowGlobal)); p.channels.store(stereoPeer ? 2 : 1);
            p.resendOn.store(false); p.resendOpus.store(false); p.lost.store(0); p.recovered.store(0); p.late.store(0);
            p.key.clear(); p.sealed.store(false);
            p.ip.store(address.s_addr); p.id.store(id,std::memory_order_release); return true;
        }
        return false;
    }
    void remove(uint32_t id) { for (auto& p:peers) if (p.id.load()==id) p.id.store(0); }
    Peer* find(uint32_t id) {
        if (!id) return nullptr;
        for (auto& p:peers) if (p.id.load(std::memory_order_acquire)==id) return &p;
        return nullptr;
    }
    void peerGain(uint32_t id, float gain) { if (auto* p=find(id)) p->control.setGain(gain); }
    void peerMuted(uint32_t id, bool on) { if (auto* p=find(id)) p->control.setMuted(on); }
    void peerEq(uint32_t id, float bass, float treble) { if (auto* p=find(id)) p->strip.setEq(bass,treble); }
    void peerReverb(uint32_t id, float send) { if (auto* p=find(id)) p->strip.setReverbSend(send); }
    void peerEcho(uint32_t id, float send) { if (auto* p=find(id)) p->strip.setEchoSend(send); }
    /** Sender: [kbps] 0 = PCM, else Opus at that bitrate in packets of [ms] (5 or 10), with the
     *  previous packet attached when [red] (0.8.7). */
    void senderCodec(int kbps, int ms, bool red) {
        opusBlocks.store(ms >= 10 ? 2 : 1, std::memory_order_relaxed);
        opusRed.store(red, std::memory_order_relaxed);
        opusKbps.store(std::max(0, kbps), std::memory_order_relaxed);
        codecVersion.fetch_add(1, std::memory_order_release);
    }
    void peerDuck(uint32_t id, int role) { if (auto* p=find(id)) p->duck.store(std::clamp(role,0,4)); }
    /** 0.8.5: the sender announced RESEND (KL1 CODECS ... RESEND): ask it for missing PCM packets;
     *  [opus] (0.8.7, RED): Opus packets too. */
    void peerResend(uint32_t id, bool on, bool opus) {
        if (auto* p=find(id)) { p->resendOpus.store(on && opus); p->resendOn.store(on); }
    }
    /** Sender (0.9.1): the main device's public key from KL1 KEY; with this session's [secret] it gives
     *  the audio key, and every packet from the next one on is sealed. False for a bad key. */
    bool senderKey(const uint8_t secret[KeyBytes], const uint8_t hostPublic[KeyBytes]) {
        if (!mic || !session) return false;
        uint8_t own[KeyBytes], key[KeyBytes];
        publicKey(secret, own);
        const bool ok=audioKey(secret, hostPublic, own, hostPublic, session, key);
        if (ok) sendKey.set(session, key);
        crypto_wipe(key, sizeof(key));
        return ok;
    }
    /** Main device (0.9.1): KL1 KEY of session [id] with the sender's public key; [secret] is this side's
     *  fresh secret for the session. Installs the audio key and writes this side's public key to
     *  [hostPublic]; false for an unknown session or a bad key. */
    bool peerKey(uint32_t id, const uint8_t secret[KeyBytes], const uint8_t senderPublic[KeyBytes], uint8_t hostPublic[KeyBytes]) {
        auto* p=find(id);
        if (mic || !p) return false;
        uint8_t key[KeyBytes];
        publicKey(secret, hostPublic);
        const bool ok=audioKey(secret, senderPublic, senderPublic, hostPublic, id, key);
        if (ok) p->key.set(id, key);
        crypto_wipe(key, sizeof(key));
        return ok;
    }
    /** Sender (0.8.5): 5 ms blocks missing from pauses in what this phone sent (KL1 HEALTH paused=). */
    uint32_t senderPaused() const { return pausedBlocks.load(std::memory_order_relaxed); }
    bool isDucking() const { return ducking.load(std::memory_order_relaxed); }
    bool isTalkingOver() const { return talkingOver.load(std::memory_order_relaxed); }
    void peerVocalRemoval(uint32_t id, bool on) { if (auto* p=find(id)) p->strip.setVocalRemoval(on); }
    void peerPitch(uint32_t id, int semitones) { if (auto* p=find(id)) p->pitch.setSemitones(semitones); }
    void peerPopFilter(uint32_t id, bool on) { if (auto* p=find(id)) p->pop.setEnabled(on); }
    void peerFeedback(uint32_t id, bool on) { if (auto* p=find(id)) p->feedback.setEnabled(on); }
    /** AutoLevel::Mode: 0 off, 1 light, 2 medium (others ignored). */
    void peerAutoLevel(uint32_t id, int mode) { if (auto* p=find(id)) p->leveler.setMode(mode); }
    /** kl::BufferRequest: 0 follow the Low latency switch, 1 low latency, 2 stable (others ignored). */
    void peerBuffer(uint32_t id, int request) { auto* p=find(id); if (p && request>=0 && request<=2) p->buffer.store(request); }
    /** Host recording (docs/MIXER.md "Recording"). Called with engineLock held by the encoder
     *  thread, which owns the tap's consumer side. Returns the take's token (0 for a sender). */
    int recordStart(int token) {
        if (mic) return 0;
        recorder.start(); recordingToken=token; return token;
    }
    /** Frames copied (interleaved stereo PCM16), or -1 when [token] is not the current take. */
    int recordRead(int token, int16_t* out, int maxFrames) {
        if (mic || token==0 || token!=recordingToken) return -1;
        return recorder.read(out,maxFrames);
    }
    void recordStop(int token) { if (token!=0 && token==recordingToken) { recorder.stop(); recordingToken=0; } }
    int recordDropped(int token) const { return token!=0 && token==recordingToken ? static_cast<int>(recorder.droppedFrames()) : 0; }
    /** Host: starts measuring the channel with session [id]; false if unknown or busy. */
    bool measureLatency(uint32_t id) {
        if (mic || !probe || !id) return false;
        if (!LatencyProbe::terminal(probe->result().phase)) return false; // one is running
        for (size_t i=0;i<MaxPeers;++i) if (peers[i].id.load(std::memory_order_acquire)==id) {
            // The previous analyzer stops within one 5 ms step once its measurement ended.
            if (analyzer.joinable()) analyzer.join();
            if (!probe->start(static_cast<int>(i))) return false;
            probeSession.store(id);
            analyzer=std::thread([this] {
                while (running.load(std::memory_order_acquire)) {
                    probe->analyze(std::chrono::duration_cast<std::chrono::milliseconds>(
                        std::chrono::steady_clock::now().time_since_epoch()).count());
                    if (LatencyProbe::terminal(probe->result().phase)) break;
                    std::this_thread::sleep_for(std::chrono::milliseconds(5));
                }
            });
            return true;
        }
        return false;

    }
    /** Host: stops a running measurement (the channel fades back in). */
    bool cancelLatency() { return !mic && probe && probe->cancel(); }
    /** [phase, session id, ms * 100, confidence * 1000, detections, preparation ms left,
     *  progress * 1000] (LatencyProbe::Phase / Result). */
    std::array<int32_t,7> latency() const {
        if (!probe) return {};
        const auto r=probe->result();
        return {r.phase, static_cast<int32_t>(probeSession.load()), static_cast<int32_t>(std::lround(r.ms*100)),
                static_cast<int32_t>(std::lround(r.confidence*1000)), r.detections, r.prepareLeftMs,
                static_cast<int32_t>(std::lround(r.progress*1000))};
    }
    /** Per slot: session id, pre-fader peak since the previous call (float bits), playout ms,
     *  feedback notches in use, last packet format (0.8.3), concealed blocks of the session,
     *  (0.8.5) its lost, recovered and late packets, and (0.9.1) 1 once its packets arrive sealed. */
    std::array<int32_t,MaxPeers*PeerStatsStride> peerStats() {
        std::array<int32_t,MaxPeers*PeerStatsStride> out{};
        for (size_t i=0;i<MaxPeers;++i) {
            auto& p=peers[i];
            const auto id=p.id.load(std::memory_order_acquire);
            const float level=p.level.exchange(0.f);
            if (!id) continue;
            int32_t bits; std::memcpy(&bits,&level,sizeof(bits));
            int32_t* o=out.data()+i*PeerStatsStride;
            o[0]=static_cast<int32_t>(id); o[1]=bits; o[2]=p.bufferMs.load();
            o[3]=p.feedback.activeNotches(); o[4]=p.format.load(); o[5]=static_cast<int32_t>(p.missing.load());
            o[6]=static_cast<int32_t>(p.lost.load()); o[7]=static_cast<int32_t>(p.recovered.load()); o[8]=static_cast<int32_t>(p.late.load());
            o[9]=p.sealed.load() ? 1 : 0;
        }
        return out;
    }
    /** External sender (music capture thread, the single producer): interleaved PCM16 at
     *  48 kHz, any channel count, cut into 240-frame packets. Stereo sessions keep the first
     *  two channels as L/R (a mono source is copied to both); mono sessions downmix as in
     *  0.5.0. Applies only the mute ramp (no microphone DSP). Lock and allocation free. */
    void pushExternal(const int16_t* pcm, int frames, int channels) {
        if (!mic || !external || channels<1) return;
        const bool silent=muted.load(std::memory_order_relaxed);
        float peak=0;
        if (stereo) {
            constexpr float scale=1.f/32768.f;
            const int right=channels>1 ? 1 : 0;
            for (int i=0;i<frames;++i) {
                const float g=muteRamp.next(silent);
                const float l=pcm[i*channels]*scale*g, r=pcm[i*channels+right]*scale*g;
                peak=std::max(peak,std::max(std::abs(l),std::abs(r)));
                capture.set(captureOffset*2,l); capture.set(captureOffset*2+1,r);
                if (++captureOffset==Frames) {
                    captured.push(capture); capture.sequence++; capture.timestamp+=Frames; captureOffset=0;
                }
            }
            vu.store(peak);
            return;
        }
        const float scale=1.f/(32768.f*static_cast<float>(channels));
        for (int i=0;i<frames;++i) {
            int sum=0;
            for (int c=0;c<channels;++c) sum+=pcm[i*channels+c];
            const float x=static_cast<float>(sum)*scale*muteRamp.next(silent);
            peak=std::max(peak,std::abs(x)); capture.set(captureOffset++,x);
            if (captureOffset==Frames) {
                captured.push(capture); capture.sequence++; capture.timestamp+=Frames; captureOffset=0;
            }
        }
        vu.store(peak);
    }
    Effects& controls() { return effects; }
    void setMuted(bool on) { muted.store(on,std::memory_order_relaxed); }
    void setMeasureBypass(bool on) { measureBypass.store(on,std::memory_order_relaxed); }
    void mix(float gain, int delay) { hostGain.store(std::clamp(gain,0.f,2.f)); delayMs.store(std::clamp(delay,0,500)); }
    std::array<float,4> metrics() { return {vu.load(),float(underruns.load()),float(queuedMs.load()),failed.load()?1.f:0.f}; }
    oboe::DataCallbackResult onAudioReady(oboe::AudioStream*, void* data, int32_t frames) override {
        auto* samples=static_cast<float*>(data);
        float peak=0;
        if (mic) {
            // Muted: keep capturing and sending (silent) packets so the host's playout and
            // session stay steady and unmuting is instant. No locks or allocations here.
            const bool silent=muted.load(std::memory_order_relaxed);
            const bool raw=measureBypass.load(std::memory_order_relaxed);
            for (int i=0;i<frames;++i) {
                const float g=muteRamp.next(silent);
                // The DSP keeps running while bypassed, so its echo/reverb state stays current.
                const float processed=dsp.process(samples[i]*g,effects)*g;
                float x=raw ? std::clamp(samples[i]*g,-1.f,1.f) : processed;
                peak=std::max(peak,std::abs(x)); capture.set(captureOffset++,x);
                if (captureOffset==Frames) {
                    captured.push(capture); capture.sequence++; capture.timestamp+=Frames; captureOffset=0;
                }
            }
        } else {
            const bool low = fast.load();
            for (auto& p:peers) {
                preparePeer(p);
                p.playout.configure(resolveProfile(p.buffer.load(std::memory_order_relaxed),low));
                p.playout.reserveForCallback(frames);
            }
            const size_t delay=static_cast<size_t>(delayMs.load())*48;
            const float gain=hostGain.load();
            std::array<float,MaxPeers> peaks{};
            const int out=outputChannels;
            const bool measuring=probe && probe->block([this](int slot) { return peers[static_cast<size_t>(slot)].playingId; });
            const int measured=measuring ? probe->measuredSlot() : -1;
            const int ducked=probe ? probe->duckSlot() : -1;
            recorder.begin();
            for (int i=0;i<frames;++i) {
                // Stereo bus: mono channels centered (same sample both sides, 0.5.0 loudness),
                // stereo music keeps L/R. Channel level = max of L/R (pre-DSP, pre-fader).
                // Per channel: vocal removal + EQ, fader, post-fader sends to the shared reverb and echo;
                // microphones also pop & wind filter + feedback notches before the EQ and auto
                // level after it (docs/MIXER.md "Channel DSP").
                float left=0, right=0, send=0, echoSend=0, voice=0, mc=0, probeInput=0;
                const float lowered=ducker.gain(), talkover=talker.gain();
                const float duck=ducked>=0 ? probe->duck() : 1.f;
                for (size_t n=0;n<MaxPeers;++n) {
                    auto& p=peers[n];
                    if (!p.playingId) continue;
                    float l=0, r=0;
                    p.playout.read(l,r);
                    peaks[n]=std::max(peaks[n],std::max(std::abs(l),std::abs(r)));
                    if (static_cast<int>(n)==measured) probeInput=0.5f*(l+r);
                    p.pitch.process(l,r); // bypassed (bit-exact, no delay) at 0 semitones
                    // Microphones: pop & wind filter, then the feedback notches (bit-exact bypass while off).
                    if (p.pop.mono()) l=r=p.feedback.process(p.pop.process(l));
                    p.strip.process(l,r);
                    if (p.leveler.mono()) l=r=p.leveler.process(l,p.feedback.howling()); // auto level, pre-fader
                    float g=p.control.next();
                    if (static_cast<int>(n)==ducked) g*=duck;
                    const int role=p.duck.load(std::memory_order_relaxed);
                    g*=musicDuckGain(role,lowered,talkover); // music under voices and under the MC (0.8.8)
                    l*=g; r*=g;
                    // Post-fader safety soft clip (pop & wind filter or auto level on).
                    if (p.pop.active()) { l=p.pop.limit(l); r=p.pop.limit(r); }
                    else if (p.leveler.active()) { l=p.leveler.limit(l); r=p.leveler.limit(r); }
                    left+=l; right+=r;
                    send+=p.strip.sendGain()*(l+r);
                    echoSend+=p.strip.echoGain()*(l+r);
                    if (isVoiceRole(role)) voice+=0.5f*(l+r);
                    if (role==int(DuckRole::Talkover)) mc+=0.5f*(l+r);
                }
                ducker.process(voice);
                talker.process(mc);
                float wetL=0, wetR=0, echoL=0, echoR=0;
                if (reverb) reverb->process(send,wetL,wetR);
                if (echo) echo->process(echoSend,echoL,echoR);
                left+=wetL+echoL; right+=wetR+echoR;
                smoothHostGain+=0.001f*(gain-smoothHostGain);
                left*=smoothHostGain; right*=smoothHostGain;
                delayLeft[delayPos]=left; delayRight[delayPos]=right;
                const size_t from=(delayPos+delayLeft.size()-delay)%delayLeft.size();
                left=delayLeft[from]; right=delayRight[from];
                if (measuring) {
                    // After master gain and the extra delay: the probe measures the acoustic
                    // loop, not the user's video-sync delay.
                    const float chirp=probe->tick(probeInput);
                    left+=chirp; right+=chirp;
                }
                left=std::clamp(left,-1.f,1.f); right=std::clamp(right,-1.f,1.f);
                recorder.push(left,right); // exactly what the output gets (stereo)
                delayPos=(delayPos+1)%delayLeft.size();
                float* frame=samples+static_cast<size_t>(i)*out;
                if (out==1) frame[0]=0.5f*(left+right); // Mono route: downmix (L+R)/2.
                else {
                    frame[0]=left; frame[1]=right;
                    for (int c=2;c<out;++c) frame[c]=0.5f*(left+right);
                }
                peak=std::max(peak,std::max(std::abs(left),std::abs(right)));
            }
            recorder.end();
            ducking.store(ducker.ducking(),std::memory_order_relaxed);
            talkingOver.store(talker.ducking(),std::memory_order_relaxed);
            for (size_t n=0;n<MaxPeers;++n) {
                auto& p=peers[n];
                p.bufferMs.store(p.playingId ? p.playout.targetMs() : 0,std::memory_order_relaxed);
                p.missing.store(p.playingId ? p.playout.underruns() : 0,std::memory_order_relaxed);
                p.late.store(p.playingId ? p.playout.latePackets() : 0,std::memory_order_relaxed);
                // Peak-hold until the UI poll takes it (exchange); a lost race only drops one peak.
                if (p.playingId && peaks[n]>p.level.load(std::memory_order_relaxed)) p.level.store(peaks[n],std::memory_order_relaxed);
            }
            int queued=0;
            uint32_t missed=0;
            for (auto& p:peers) if (p.playingId) {
                queued=std::max(queued,p.playout.queuedFrames());
                missed+=p.playout.underruns();
            }
            queuedMs.store(queued/48);
            underruns.store(static_cast<int>(missed));
        }
        vu.store(peak);
        return oboe::DataCallbackResult::Continue;
    }
    void onErrorAfterClose(oboe::AudioStream*, oboe::Result) override {
        // Never destroy/reopen streams on the error callback thread. UI requests reconnect.
        failed.store(true);
    }
};

static std::unique_ptr<Engine> engine;
// Guards replacing/destroying `engine` against the music capture thread (pushCapture).
// Every other JNI entry runs on the repository's main thread.
static std::mutex engineLock;
static Effects savedEffects;
static float savedGain=1;
static int savedDelay=0;
static bool savedFast=true;
static bool savedMuted=false;
static uint64_t savedMicNetwork=0;
static std::atomic<int> nextRecordingToken{0};
static void copyEffects(Effects& to,const Effects& from) {
    to.gain.store(from.gain.load()); to.gate.store(from.gate.load()); to.echoMs.store(from.echoMs.load());
    to.feedback.store(from.feedback.load()); to.echoMix.store(from.echoMix.load()); to.reverb.store(from.reverb.load());
    to.low.store(from.low.load()); to.mid.store(from.mid.load()); to.high.store(from.high.load());
}
extern "C" {
JNIEXPORT jboolean JNICALL Java_com_karaokelink_core_audio_NativeAudio_startHost(JNIEnv*,jobject,jint device) {
    std::lock_guard<std::mutex> guard(engineLock);
    engine.reset(); engine=std::make_unique<Engine>(); copyEffects(engine->controls(),savedEffects); engine->mix(savedGain,savedDelay); engine->lowLatency(savedFast);
    if (engine->start(false,"",0,device)) return JNI_TRUE;
    engine.reset(); return JNI_FALSE;
}
JNIEXPORT jboolean JNICALL Java_com_karaokelink_core_audio_NativeAudio_startMic(JNIEnv* env,jobject,jstring ip,jint session,jint device) {
    std::lock_guard<std::mutex> guard(engineLock);
    engine.reset(); engine=std::make_unique<Engine>(); copyEffects(engine->controls(),savedEffects); engine->setMuted(savedMuted);
    const char* address=env->GetStringUTFChars(ip,nullptr);
    if (!address) { engine.reset(); return JNI_FALSE; }
    bool ok=engine->start(true,address,static_cast<uint32_t>(session),device,savedMicNetwork);
    env->ReleaseStringUTFChars(ip,address);
    if (!ok) engine.reset();
    return ok ? JNI_TRUE : JNI_FALSE;
}
JNIEXPORT jboolean JNICALL Java_com_karaokelink_core_audio_NativeAudio_startSender(JNIEnv* env,jobject,jstring ip,jint session,jboolean stereo) {
    std::lock_guard<std::mutex> guard(engineLock);
    engine.reset(); engine=std::make_unique<Engine>(); engine->setMuted(savedMuted);
    const char* address=env->GetStringUTFChars(ip,nullptr);
    if (!address) { engine.reset(); return JNI_FALSE; }
    bool ok=engine->start(true,address,static_cast<uint32_t>(session),0,savedMicNetwork,true,stereo==JNI_TRUE);
    env->ReleaseStringUTFChars(ip,address);
    if (!ok) engine.reset();
    return ok ? JNI_TRUE : JNI_FALSE;
}
JNIEXPORT void JNICALL Java_com_karaokelink_core_audio_NativeAudio_pushCapture(JNIEnv* env,jobject,jobject buffer,jint frames,jint channels) {
    if (frames<=0 || channels<=0) return;
    auto* pcm=static_cast<const int16_t*>(env->GetDirectBufferAddress(buffer));
    const jlong capacity=env->GetDirectBufferCapacity(buffer);
    if (!pcm || capacity<static_cast<jlong>(frames)*channels*2) return;
    std::lock_guard<std::mutex> guard(engineLock);
    if (engine) engine->pushExternal(pcm,frames,channels);
}
JNIEXPORT jboolean JNICALL Java_com_karaokelink_core_audio_NativeAudio_allowPeer(JNIEnv* env,jobject,jint id,jstring ip,jboolean stereo) {
    const char* address=env->GetStringUTFChars(ip,nullptr);
    if (!address) return JNI_FALSE;
    bool ok=engine && engine->allow(id,address,stereo==JNI_TRUE);
    env->ReleaseStringUTFChars(ip,address); return ok ? JNI_TRUE : JNI_FALSE;
}
JNIEXPORT void JNICALL Java_com_karaokelink_core_audio_NativeAudio_removePeer(JNIEnv*,jobject,jint id) { if(engine) engine->remove(id); }
/** Copies a 32-byte key argument; false for null or another length. */
static bool keyArgument(JNIEnv* env, jbyteArray array, uint8_t out[KeyBytes]) {
    if (!array || env->GetArrayLength(array)!=KeyBytes) return false;
    env->GetByteArrayRegion(array, 0, KeyBytes, reinterpret_cast<jbyte*>(out));
    return !env->ExceptionCheck();
}
JNIEXPORT jbyteArray JNICALL Java_com_karaokelink_core_audio_NativeAudio_securePublicKey(JNIEnv* env,jobject,jbyteArray secret) {
    uint8_t own[KeyBytes], pub[KeyBytes];
    if (!keyArgument(env, secret, own)) return nullptr;
    publicKey(own, pub);
    crypto_wipe(own, sizeof(own));
    jbyteArray out=env->NewByteArray(KeyBytes);
    if (out) env->SetByteArrayRegion(out, 0, KeyBytes, reinterpret_cast<const jbyte*>(pub));
    return out;
}
JNIEXPORT jboolean JNICALL Java_com_karaokelink_core_audio_NativeAudio_setSenderKey(JNIEnv* env,jobject,jbyteArray secret,jbyteArray hostKey) {
    uint8_t own[KeyBytes], host[KeyBytes];
    const bool ok=keyArgument(env, secret, own) && keyArgument(env, hostKey, host) && engine && engine->senderKey(own, host);
    crypto_wipe(own, sizeof(own));
    return ok ? JNI_TRUE : JNI_FALSE;
}
JNIEXPORT jbyteArray JNICALL Java_com_karaokelink_core_audio_NativeAudio_setPeerKey(JNIEnv* env,jobject,jint id,jbyteArray secret,jbyteArray senderKey) {
    uint8_t own[KeyBytes], sender[KeyBytes], host[KeyBytes];
    const bool ok=keyArgument(env, secret, own) && keyArgument(env, senderKey, sender) && engine
        && engine->peerKey(static_cast<uint32_t>(id), own, sender, host);
    crypto_wipe(own, sizeof(own));
    if (!ok) return nullptr;
    jbyteArray out=env->NewByteArray(KeyBytes);
    if (out) env->SetByteArrayRegion(out, 0, KeyBytes, reinterpret_cast<const jbyte*>(host));
    return out;
}
JNIEXPORT void JNICALL Java_com_karaokelink_core_audio_NativeAudio_setPeerGain(JNIEnv*,jobject,jint id,jfloat gain) {
    if(engine) engine->peerGain(static_cast<uint32_t>(id),gain);
}
JNIEXPORT void JNICALL Java_com_karaokelink_core_audio_NativeAudio_setPeerMuted(JNIEnv*,jobject,jint id,jboolean on) {
    if(engine) engine->peerMuted(static_cast<uint32_t>(id),on==JNI_TRUE);
}
JNIEXPORT void JNICALL Java_com_karaokelink_core_audio_NativeAudio_setPeerEq(JNIEnv*,jobject,jint id,jfloat bass,jfloat treble) {
    if(engine) engine->peerEq(static_cast<uint32_t>(id),bass,treble);
}
JNIEXPORT void JNICALL Java_com_karaokelink_core_audio_NativeAudio_setPeerReverb(JNIEnv*,jobject,jint id,jfloat send) {
    if(engine) engine->peerReverb(static_cast<uint32_t>(id),send);
}
JNIEXPORT void JNICALL Java_com_karaokelink_core_audio_NativeAudio_setPeerEcho(JNIEnv*,jobject,jint id,jfloat send) {
    if(engine) engine->peerEcho(static_cast<uint32_t>(id),send);
}
JNIEXPORT void JNICALL Java_com_karaokelink_core_audio_NativeAudio_setSenderCodec(JNIEnv*,jobject,jint kbps,jint ms,jboolean red) {
    std::lock_guard<std::mutex> guard(engineLock);
    if(engine) engine->senderCodec(kbps,ms,red==JNI_TRUE);
}
JNIEXPORT void JNICALL Java_com_karaokelink_core_audio_NativeAudio_setPeerDuck(JNIEnv*,jobject,jint id,jint role) {
    if(engine) engine->peerDuck(static_cast<uint32_t>(id),role);
}
JNIEXPORT void JNICALL Java_com_karaokelink_core_audio_NativeAudio_setPeerResend(JNIEnv*,jobject,jint id,jboolean on,jboolean opus) {
    if(engine) engine->peerResend(static_cast<uint32_t>(id),on==JNI_TRUE,opus==JNI_TRUE);
}
JNIEXPORT jint JNICALL Java_com_karaokelink_core_audio_NativeAudio_senderPaused(JNIEnv*,jobject) {
    std::lock_guard<std::mutex> guard(engineLock);
    return engine ? static_cast<jint>(engine->senderPaused()) : 0;
}
JNIEXPORT jboolean JNICALL Java_com_karaokelink_core_audio_NativeAudio_ducking(JNIEnv*,jobject) {
    return engine && engine->isDucking() ? JNI_TRUE : JNI_FALSE;
}
JNIEXPORT jboolean JNICALL Java_com_karaokelink_core_audio_NativeAudio_talkingOver(JNIEnv*,jobject) {
    return engine && engine->isTalkingOver() ? JNI_TRUE : JNI_FALSE;
}
JNIEXPORT void JNICALL Java_com_karaokelink_core_audio_NativeAudio_setPeerVocalRemoval(JNIEnv*,jobject,jint id,jboolean on) {
    if(engine) engine->peerVocalRemoval(static_cast<uint32_t>(id),on==JNI_TRUE);
}
JNIEXPORT void JNICALL Java_com_karaokelink_core_audio_NativeAudio_setPeerPitch(JNIEnv*,jobject,jint id,jint semitones) {
    if(engine) engine->peerPitch(static_cast<uint32_t>(id),semitones);
}
JNIEXPORT void JNICALL Java_com_karaokelink_core_audio_NativeAudio_setPeerPopFilter(JNIEnv*,jobject,jint id,jboolean on) {
    if(engine) engine->peerPopFilter(static_cast<uint32_t>(id),on==JNI_TRUE);
}
JNIEXPORT void JNICALL Java_com_karaokelink_core_audio_NativeAudio_setPeerFeedback(JNIEnv*,jobject,jint id,jboolean on) {
    if(engine) engine->peerFeedback(static_cast<uint32_t>(id),on==JNI_TRUE);
}
JNIEXPORT void JNICALL Java_com_karaokelink_core_audio_NativeAudio_setPeerAutoLevel(JNIEnv*,jobject,jint id,jint mode) {
    if(engine) engine->peerAutoLevel(static_cast<uint32_t>(id),mode);
}
JNIEXPORT void JNICALL Java_com_karaokelink_core_audio_NativeAudio_setPeerBufferMode(JNIEnv*,jobject,jint id,jint request) {
    if(engine) engine->peerBuffer(static_cast<uint32_t>(id),request);
}
// Recording: the encoder thread calls these (engineLock keeps the engine alive meanwhile).
JNIEXPORT jint JNICALL Java_com_karaokelink_core_audio_NativeAudio_recordStart(JNIEnv*,jobject) {
    std::lock_guard<std::mutex> guard(engineLock);
    if (!engine) return 0;
    int token=nextRecordingToken.fetch_add(1)+1;
    if (token<=0) { nextRecordingToken.store(1); token=1; }
    return engine->recordStart(token);
}
JNIEXPORT jint JNICALL Java_com_karaokelink_core_audio_NativeAudio_recordRead(JNIEnv* env,jobject,jint token,jobject buffer,jint maxFrames) {
    auto* pcm=static_cast<int16_t*>(env->GetDirectBufferAddress(buffer));
    const jlong capacity=env->GetDirectBufferCapacity(buffer);
    if (!pcm || maxFrames<=0 || capacity<static_cast<jlong>(maxFrames)*4) return -1;
    std::lock_guard<std::mutex> guard(engineLock);
    return engine ? engine->recordRead(token,pcm,maxFrames) : -1;
}
JNIEXPORT void JNICALL Java_com_karaokelink_core_audio_NativeAudio_recordStop(JNIEnv*,jobject,jint token) {
    std::lock_guard<std::mutex> guard(engineLock);
    if (engine) engine->recordStop(token);
}
JNIEXPORT jint JNICALL Java_com_karaokelink_core_audio_NativeAudio_recordDropped(JNIEnv*,jobject,jint token) {
    std::lock_guard<std::mutex> guard(engineLock);
    return engine ? engine->recordDropped(token) : 0;
}
JNIEXPORT jboolean JNICALL Java_com_karaokelink_core_audio_NativeAudio_measureLatency(JNIEnv*,jobject,jint id) {
    return engine && engine->measureLatency(static_cast<uint32_t>(id)) ? JNI_TRUE : JNI_FALSE;
}
JNIEXPORT jboolean JNICALL Java_com_karaokelink_core_audio_NativeAudio_cancelLatency(JNIEnv*,jobject) {
    return engine && engine->cancelLatency() ? JNI_TRUE : JNI_FALSE;
}
JNIEXPORT jintArray JNICALL Java_com_karaokelink_core_audio_NativeAudio_latencyResult(JNIEnv* env,jobject) {
    const auto values=engine ? engine->latency() : std::array<int32_t,7>{};
    auto out=env->NewIntArray(static_cast<jsize>(values.size()));
    if(out) env->SetIntArrayRegion(out,0,static_cast<jsize>(values.size()),reinterpret_cast<const jint*>(values.data()));
    return out;
}
JNIEXPORT jintArray JNICALL Java_com_karaokelink_core_audio_NativeAudio_peerStats(JNIEnv* env,jobject) {

    const auto values=engine ? engine->peerStats() : std::array<int32_t,MaxPeers*PeerStatsStride>{};
    auto out=env->NewIntArray(static_cast<jsize>(values.size()));
    if(out) env->SetIntArrayRegion(out,0,static_cast<jsize>(values.size()),reinterpret_cast<const jint*>(values.data()));
    return out;
}
JNIEXPORT void JNICALL Java_com_karaokelink_core_audio_NativeAudio_stop(JNIEnv*,jobject) {
    std::lock_guard<std::mutex> guard(engineLock);
    engine.reset();
}
JNIEXPORT jfloatArray JNICALL Java_com_karaokelink_core_audio_NativeAudio_metrics(JNIEnv* env,jobject) {
    const auto values=engine ? engine->metrics() : std::array<float,4>{};
    auto out=env->NewFloatArray(4); if(out) env->SetFloatArrayRegion(out,0,4,values.data()); return out;
}
JNIEXPORT void JNICALL Java_com_karaokelink_core_audio_NativeAudio_setEffects(JNIEnv*,jobject,
    jfloat gain,jfloat gate,jfloat echo,jfloat feedback,jfloat echoMix,jfloat reverb,jfloat low,jfloat mid,jfloat high) {
    savedEffects.gain.store(std::clamp(gain,0.f,4.f)); savedEffects.gate.store(std::clamp(gate,0.f,0.2f));
    savedEffects.echoMs.store(std::clamp(echo,5.f,700.f)); savedEffects.feedback.store(std::clamp(feedback,0.f,0.85f));
    savedEffects.echoMix.store(std::clamp(echoMix,0.f,1.f)); savedEffects.reverb.store(std::clamp(reverb,0.f,1.f));
    savedEffects.low.store(std::clamp(low,0.f,2.f)); savedEffects.mid.store(std::clamp(mid,0.f,2.f)); savedEffects.high.store(std::clamp(high,0.f,2.f));
    if(engine) copyEffects(engine->controls(),savedEffects);
}
JNIEXPORT void JNICALL Java_com_karaokelink_core_audio_NativeAudio_setLowLatency(JNIEnv*,jobject,jboolean enabled) {
    savedFast=enabled; if(engine) engine->lowLatency(enabled);
}
JNIEXPORT void JNICALL Java_com_karaokelink_core_audio_NativeAudio_setMicMuted(JNIEnv*,jobject,jboolean on) {
    savedMuted=on; if(engine) engine->setMuted(on);
}
JNIEXPORT void JNICALL Java_com_karaokelink_core_audio_NativeAudio_setMicMeasure(JNIEnv*,jobject,jboolean on) {
    if(engine) engine->setMeasureBypass(on==JNI_TRUE);
}
JNIEXPORT void JNICALL Java_com_karaokelink_core_audio_NativeAudio_setMicNetwork(JNIEnv*,jobject,jlong network) {
    savedMicNetwork=static_cast<uint64_t>(network);
}
JNIEXPORT void JNICALL Java_com_karaokelink_core_audio_NativeAudio_setHostMix(JNIEnv*,jobject,jfloat gain,jint delay) {
    savedGain=gain; savedDelay=delay; if(engine) engine->mix(gain,delay);
}
}