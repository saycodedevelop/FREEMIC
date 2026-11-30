#include "AudioCore.h"
#include <cassert>
#include <thread>
#include <iostream>
using namespace kl;
int main() {
    Block original; original.session=123; original.sequence=0xfffffffe; original.timestamp=42;
    for(int i=0;i<Frames;++i) original.samples[i]=(i%5-2)*0.5f;
    std::array<uint8_t,PacketBytes> packet{};
    encode(original,packet.data());
    assert(packet[4]==0 && packet[7]==123 && packet[8]==255);
    Block decoded;
    assert(decode(packet.data(),packet.size(),decoded));
    assert(decoded.session==123 && decoded.sequence==0xfffffffe && decoded.timestamp==42);
    for(int i=0;i<Frames;++i) assert(std::abs(original.samples[i]-decoded.samples[i])<0.00007f);
    for(int n=0;n<PacketBytes;++n) assert(!decode(packet.data(),n,decoded));
    assert(!decode(packet.data(),PacketBytes+1,decoded));
    for(int offset: {0,16,20,22,23}) {
        auto bad=packet; bad[offset]^=0x7f; assert(!decode(bad.data(),bad.size(),decoded));
    }
    auto noSession=original; noSession.session=0; encode(noSession,packet.data());
    assert(!decode(packet.data(),packet.size(),decoded));
    Queue<8> queue;
    Block empty;
    assert(!queue.pop(empty));
    for(int i=0;i<8;++i) { empty.sequence=i; assert(queue.push(empty)); }
    assert(!queue.push(empty));
    for(int i=0;i<8;++i) { assert(queue.pop(empty)); assert(empty.sequence==uint32_t(i)); }
    constexpr uint32_t Count=100000;
    std::thread producer([&] {
        Block b;
        for(uint32_t i=0;i<Count;++i) { b.sequence=i; b.samples[0]=float(i); while(!queue.push(b)) std::this_thread::yield(); }
    });
    for(uint32_t i=0;i<Count;++i) {
        Block b; while(!queue.pop(b)) std::this_thread::yield();
        assert(b.sequence==i && b.samples[0]==float(i));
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
    std::cout << "PCM validation, wire format, SPSC stress, DSP bounds, mute ramp and channel controls passed\n";
}