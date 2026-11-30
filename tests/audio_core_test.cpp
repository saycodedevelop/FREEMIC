#include "AudioCore.h"
#include <cassert>
#include <thread>
#include <iostream>
using namespace kl;
static void stereoWireFormat() {
    // Stereo music: 240 interleaved L/R frames, 24+960 = 984 bytes, channels byte 2.
    static_assert(StereoPacketBytes==984 && PacketBytes==504 && packetBytes(2)==984, "sizes");
    Block stereo; stereo.session=77; stereo.sequence=5; stereo.timestamp=1200; stereo.channels=2;
    for(int i=0;i<Frames;++i) { stereo.set(i*2,0.25f); stereo.set(i*2+1,-0.5f+i/480.f); }
    std::array<uint8_t,MaxChannels*Frames*2+Header> packet{};
    assert(encode(stereo,packet.data())==StereoPacketBytes);
    assert(packet[22]==2 && packet[23]==1 && get16(packet.data()+20)==Frames);
    Block decoded;
    assert(decode(packet.data(),StereoPacketBytes,decoded));
    assert(decoded.channels==2 && decoded.session==77 && decoded.sequence==5 && decoded.timestamp==1200);
    for(int i=0;i<Frames;++i) {
        assert(std::abs(decoded.sample(i*2)-0.25f)<0.00007f);
        assert(std::abs(decoded.sample(i*2+1)-(-0.5f+i/480.f))<0.00007f);
    }
    assert(decoded.pcm==stereo.pcm);
    // The length must match the channel byte exactly: stereo header with mono length and back.
    assert(!decode(packet.data(),PacketBytes,decoded));
    for(int n: {0,23,24,503,505,983,985,1024}) assert(!decode(packet.data(),n,decoded));
    auto mono=packet; mono[22]=1;
    assert(!decode(mono.data(),StereoPacketBytes,decoded));
    assert(decode(mono.data(),PacketBytes,decoded) && decoded.channels==1);
    for(int channels: {0,3,255}) { auto bad=packet; bad[22]=uint8_t(channels); assert(!decode(bad.data(),StereoPacketBytes,decoded)); }
    auto badFormat=packet; badFormat[23]=2; assert(!decode(badFormat.data(),StereoPacketBytes,decoded));
    auto badFrames=packet; badFrames[21]=120; assert(!decode(badFrames.data(),StereoPacketBytes,decoded));
    // A decoded mono packet after a stereo one is mono again (no stale right channel in use).
    Block one; one.session=9; one.fill(0.5f);
    std::array<uint8_t,PacketBytes> small{};
    assert(encode(one,small.data())==PacketBytes);
    assert(decode(small.data(),PacketBytes,decoded) && decoded.channels==1 && decoded.count()==Frames);
    // Stereo blocks keep the 0.5.0 per-block footprint (PCM16 instead of float samples).
    static_assert(sizeof(Block)<=sizeof(float)*Frames+32, "Block must not double in size");
}
int main() {
    Block original; original.session=123; original.sequence=0xfffffffe; original.timestamp=42;
    for(int i=0;i<Frames;++i) original.set(i,(i%5-2)*0.5f);
    std::array<uint8_t,PacketBytes> packet{};
    assert(encode(original,packet.data())==PacketBytes);
    assert(packet[4]==0 && packet[7]==123 && packet[8]==255);
    Block decoded;
    assert(decode(packet.data(),packet.size(),decoded));
    assert(decoded.session==123 && decoded.sequence==0xfffffffe && decoded.timestamp==42 && decoded.channels==1);
    for(int i=0;i<Frames;++i) assert(std::abs((i%5-2)*0.5f-decoded.sample(i))<0.00007f);
    // Byte-exact 0.5.0 mono layout: header bytes 22/23 and big-endian PCM16 (0.5 -> 16383).
    assert(packet[22]==1 && packet[23]==1 && packet[Header+2*3]==0x3f && packet[Header+2*3+1]==0xff);
    assert(decoded.sample(3)==16383/32768.f && decoded.sample(0)==-32767/32768.f);
    for(int n=0;n<PacketBytes;++n) assert(!decode(packet.data(),n,decoded));
    assert(!decode(packet.data(),PacketBytes+1,decoded));
    for(int offset: {0,16,20,22,23}) {
        auto bad=packet; bad[offset]^=0x7f; assert(!decode(bad.data(),bad.size(),decoded));
    }
    auto noSession=original; noSession.session=0; encode(noSession,packet.data());
    assert(!decode(packet.data(),packet.size(),decoded));
    stereoWireFormat();
    Queue<8> queue;
    Block empty;
    assert(!queue.pop(empty));
    for(int i=0;i<8;++i) { empty.sequence=i; assert(queue.push(empty)); }
    assert(!queue.push(empty));
    for(int i=0;i<8;++i) { assert(queue.pop(empty)); assert(empty.sequence==uint32_t(i)); }
    constexpr uint32_t Count=100000;
    std::thread producer([&] {
        Block b;
        for(uint32_t i=0;i<Count;++i) {
            b.sequence=i; b.timestamp=i*240; b.channels=1+int(i%2); b.pcm[0]=int16_t(i); b.pcm[479]=int16_t(~i);
            while(!queue.push(b)) std::this_thread::yield();
        }
    });
    for(uint32_t i=0;i<Count;++i) {
        Block b; while(!queue.pop(b)) std::this_thread::yield();
        assert(b.sequence==i && b.timestamp==i*240 && b.channels==1+int(i%2) && b.pcm[0]==int16_t(i) && b.pcm[479]==int16_t(~i));
    }
    producer.join();
    Dsp dsp; Effects effects;
    effects.gain.store(4); effects.feedback.store(0.85f); effects.echoMix.store(1); effects.reverb.store(1);
    for(int i=0;i<Rate*5;++i) {
        const float sample=dsp.process(i%240<120 ? 0.8f : -0.8f,effects);
        assert(std::isfinite(sample) && std::abs(sample)<=1);
    }
    // Mute: silent within one ramp, stays exactly silent, never leaks muted speech
    // into echo/reverb, and unmute restores full level within one ramp.
    MuteRamp ramp; Dsp muteDsp; Effects muteFx;
    muteFx.echoMix.store(1); muteFx.reverb.store(1); muteFx.feedback.store(0.85f);
    auto voice=[](int i) { return i%96<48 ? 0.5f : -0.5f; };
    for(int i=0;i<Rate/10;++i) { const float g=ramp.next(false); (void)muteDsp.process(voice(i)*g,muteFx); }
    assert(ramp.current()==1.f);
    float last=1;
    for(int i=0;i<MuteRamp::RampFrames;++i) { const float g=ramp.next(true); assert(g<=last); last=g; }
    assert(ramp.current()==0.f);
    for(int i=0;i<Rate*2;++i) { // Muted speech for 2 s while the echo tail decays.
        const float g=ramp.next(true);
        const float out=muteDsp.process(voice(i)*g,muteFx)*g;
        assert(out==0.f);
    }
    for(int i=0;i<MuteRamp::RampFrames;++i) (void)ramp.next(false);
    assert(ramp.current()==1.f);
    // A session that starts muted: speech while muted never enters echo/reverb state,
    // so nothing of it replays after unmuting.
    MuteRamp fresh; fresh.reset(true); Dsp freshDsp;
    for(int i=0;i<Rate;++i) { const float g=fresh.next(true); assert(freshDsp.process(voice(i)*g,muteFx)*g==0.f); }
    for(int i=0;i<Rate;++i) { const float g=fresh.next(false); assert(freshDsp.process(0.f,muteFx)*g==0.f); }
    MuteRamp startsMuted; startsMuted.reset(true);
    assert(startsMuted.next(true)==0.f);
    // Per-channel fader and mute: defaults, clamping, click-free ramps, exact end values.
    ChannelControl channel;
    assert(channel.gainValue()==1.f && !channel.mutedValue() && channel.next()==1.f);
    channel.setGain(5.f); assert(channel.gainValue()==2.f);
    channel.setGain(-1.f); assert(channel.gainValue()==0.f);
    channel.setGain(std::nanf("")); assert(channel.gainValue()==0.f);
    channel.setGain(INFINITY); assert(channel.gainValue()==0.f);
    channel.setGain(0.5f);
    float previous=1.f;
    for(int i=0;i<MuteRamp::RampFrames;++i) {
        const float g=channel.next(); assert(g<=previous && previous-g<=ChannelControl::Step+1e-6f); previous=g;
    }
    assert(channel.next()==0.5f);
    channel.setMuted(true);
    for(int i=0;i<MuteRamp::RampFrames;++i) (void)channel.next();
    assert(channel.next()==0.f && channel.next()==0.f);
    channel.setMuted(false); channel.setGain(2.f);
    for(int i=0;i<2*MuteRamp::RampFrames;++i) { const float g=channel.next(); assert(g>=0.f && g<=2.f); }
    assert(channel.next()==2.f);
    // A new session: defaults restored and applied immediately, no ramp from the old level.
    channel.setMuted(true); for(int i=0;i<4*MuteRamp::RampFrames;++i) (void)channel.next();
    channel.resetControls(); channel.snap();
    assert(channel.gainValue()==1.f && !channel.mutedValue() && channel.next()==1.f);
    std::cout << "PCM validation, mono 504 / stereo 984 wire format, SPSC stress, DSP bounds, mute ramp and channel controls passed\n";
}