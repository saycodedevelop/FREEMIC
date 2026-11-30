#include "PlayoutBuffer.h"
#include <cassert>
#include <iostream>
#include <vector>
using namespace kl;
/** Mono: every sample is value. Stereo: left = value, right = -value/2 (tells the sides apart). */
static Block block(uint32_t sequence, float value=0.4f, int channels=1) {
    Block b; b.session=7; b.sequence=sequence; b.channels=channels;
    if (channels==1) b.fill(value);
    else for (int i=0;i<Frames;++i) { b.set(2*i,value); b.set(2*i+1,-value/2); }
    return b;
}
static void reordered() {
    PlayoutBuffer buffer; buffer.reset(7);
    for (uint32_t i : {0,2,1,3,5,4}) assert(buffer.push(block(i,0.1f*(i+1))));
    assert(!buffer.push(block(2)));
    auto foreign=block(6); foreign.session=8; assert(!buffer.push(foreign));
    float sample=0;
    for (int i=0;i<120;++i) sample=buffer.read();
    assert(std::abs(sample-0.1f)<0.01f);
    for (int i=0;i<240;++i) sample=buffer.read();
    assert(std::abs(sample-0.2f)<0.01f);
    assert(!buffer.push(block(0)));
    assert(buffer.underruns()==0);
    buffer.reset(7);
    for (uint32_t i=0;i<6;++i) buffer.push(block(0xfffffffcu+i));
    for (int i=0;i<1000;++i) assert(std::isfinite(buffer.read()));
    assert(buffer.underruns()==0);
}
static void lossAndRestart() {
    PlayoutBuffer buffer; buffer.reset(7);
    for (uint32_t i=0;i<6;++i) buffer.push(block(i));
    // A single dropped datagram should not cause a fresh 30 ms silent rebuffer.
    for (int i=0;i<15*Frames;++i) {
        if (i>0 && i%Frames==0) { uint32_t seq=uint32_t(i/Frames+5); if (seq!=6) buffer.push(block(seq)); }
        const float sample=buffer.read();
        assert(std::isfinite(sample));
        if (i>100) assert(sample>0.15f);
    }
    assert(buffer.underruns()==1);
    assert(buffer.targetMs()>30);
    for (int i=0;i<Rate;++i) buffer.read();
    for (uint32_t i=1000;i<1012;++i) buffer.push(block(i));
    float output=0;
    for (int i=0;i<Frames;++i) output=buffer.read();
    assert(output>0.3f);
    assert(buffer.targetMs()<=60);
    buffer.reset(8);
    assert(!buffer.push(block(0)));
    assert(buffer.read()==0);
}
static void simulatedWifi(double clockPpm, int callbackFrames=48, bool fast=false, bool stress=true, int channels=1) {
    struct Event { double time; Block b; };
    std::vector<Event> events;
    constexpr int Seconds=60;
    const double rate=1.0+clockPpm/1000000.;
    for (uint32_t seq=0;seq<Seconds*200;++seq) {
        // Delayed and reversed datagrams, plus periodically bunched Wi-Fi deliveries.
        const double jitter[]={0,7000,-2000,3000,-1000};
        double arrival=seq*5000./rate+(stress ? jitter[seq%5] : 0);
        if (stress && seq%100<3) arrival=(seq-seq%100+3)*5000./rate;
        events.push_back({arrival,block(seq,0.4f,channels)});
    }
    std::sort(events.begin(),events.end(),[](const Event& a,const Event& b){return a.time<b.time;});
    PlayoutBuffer buffer; buffer.reset(7,channels);
    buffer.configureLowLatency(fast);
    size_t event=0;
    int maxQueued=0, silent=0;
    buffer.reserveForCallback(callbackFrames);
    for (int sampleTime=0;sampleTime<Seconds*Rate-Rate/10;sampleTime+=callbackFrames) {
        const double time=sampleTime*(1000000./Rate);
        while (event<events.size() && events[event].time<=time) buffer.push(events[event++].b);
        for (int i=0;i<callbackFrames;++i) {
            float x=0, right=0;
            buffer.read(x,right);
            assert(std::isfinite(x) && std::abs(x)<=1 && std::isfinite(right) && std::abs(right)<=1);
            if (channels==1) assert(right==x);
            // Stereo keeps its sides through reordering, concealment and resampling.
            if (sampleTime>Rate*0.15 && (x<0.1f || (channels==2 && right>-0.05f))) ++silent;
        }
        maxQueued=std::max(maxQueued,buffer.queuedFrames());
    }
    std::cout<<(channels==2 ? "stereo " : "")<<"clock "<<clockPpm<<" ppm, callback="<<callbackFrames<<": underruns="<<buffer.underruns()<<", silent="<<silent<<", max queue="<<maxQueued<<" frames"<<std::endl;
    // The fast profile trades reserve for latency under adversarial Wi-Fi jitter.
    // Permit at most ~0.13% briefly concealed blocks (recurring bursts must back off the faster
    // low-latency decay); stable and clean fast runs must have none.
    assert(buffer.underruns() <= (fast && stress ? 16u : 0u));
    assert(silent==0);
    assert(maxQueued<Frames*16);
}
static void fastStartupAndSwitching() {
    PlayoutBuffer buffer; buffer.configureLowLatency(true); buffer.reset(7);
    buffer.reserveForCallback(192);
    assert(buffer.targetMs()==15);
    buffer.push(block(0)); buffer.push(block(1));
    for (int i=0;i<Frames;++i) assert(buffer.read()==0);
    buffer.push(block(2));
    float output=0;
    for (int i=0;i<Frames;++i) output=buffer.read();
    assert(output>0.3f);
    buffer.configureLowLatency(false); buffer.reserveForCallback(192);
    assert(buffer.targetMs()>=30);
    buffer.configureLowLatency(true); buffer.reserveForCallback(1920);
    assert(buffer.targetMs()>=45);
}
static void decayAfterJitter(bool fast) {
    // One missing datagram raises the reserve by a block; a clean run lowers it again,
    // after 400 good blocks (2 s) in the low-latency profile and 1000 (5 s) when stable.
    PlayoutBuffer buffer; buffer.configureLowLatency(fast); buffer.reset(7); buffer.reserveForCallback(192);
    const int base=fast ? 15 : 30, decay=fast ? 400 : 1000;
    assert(buffer.targetMs()==base);
    uint32_t sequence=0;
    for (;sequence<uint32_t(base/5);++sequence) buffer.push(block(sequence));
    const uint32_t lost=sequence+2;
    int afterLoss=-1;
    for (int i=0;i<(decay+200)*Frames;++i) {
        if (i%Frames==0) { if (sequence!=lost) buffer.push(block(sequence)); ++sequence; }
        assert(std::isfinite(buffer.read()));
        if (afterLoss<0 && buffer.underruns()==1) { afterLoss=0; assert(buffer.targetMs()==base+5); }
        else if (afterLoss>=0) {
            ++afterLoss;
            if (afterLoss==(decay-20)*Frames) assert(buffer.targetMs()==base+5);
            if (afterLoss==(decay+20)*Frames) assert(buffer.targetMs()==base);
        }
    }
    assert(afterLoss>(decay+20)*Frames);
    assert(buffer.underruns()==1);
}
static void stereoPlayout() {
    // Reordered stereo arrives in sequence with left/right intact.
    PlayoutBuffer buffer; buffer.reset(7,2);
    assert(buffer.channelCount()==2);
    for (uint32_t i : {0,2,1,3,5,4}) assert(buffer.push(block(i,0.1f*(i+1),2)));
    // Mono packets for a stereo session (and the reverse) are refused.
    assert(!buffer.push(block(6,0.4f,1)));
    PlayoutBuffer mono; mono.reset(7);
    assert(!mono.push(block(0,0.4f,2)) && mono.push(block(0,0.4f,1)));
    float left=0, right=0;
    for (int i=0;i<120;++i) buffer.read(left,right);
    assert(std::abs(left-0.1f)<0.01f && std::abs(right+0.05f)<0.01f);
    for (int i=0;i<240;++i) buffer.read(left,right);
    assert(std::abs(left-0.2f)<0.01f && std::abs(right+0.1f)<0.01f);
    // Mono view of a stereo session is (L+R)/2.
    assert(std::abs(buffer.read()-0.05f)<0.01f);
    assert(buffer.underruns()==0);
    // A single lost stereo block is concealed on both sides with the right polarity.
    PlayoutBuffer lossy; lossy.reset(7,2);
    for (uint32_t i=0;i<6;++i) lossy.push(block(i,0.4f,2));
    for (int i=0;i<15*Frames;++i) {
        if (i>0 && i%Frames==0) { uint32_t seq=uint32_t(i/Frames+5); if (seq!=6) lossy.push(block(seq,0.4f,2)); }
        lossy.read(left,right);
        assert(std::isfinite(left) && std::isfinite(right));
        if (i>100) assert(left>0.15f && right<-0.075f);
    }
    assert(lossy.underruns()==1);
    // A long gap fades both sides out and the session restarts from new packets.
    for (int i=0;i<Rate;++i) lossy.read(left,right);
    assert(std::abs(left)<0.001f && std::abs(right)<0.001f);
    for (uint32_t i=1000;i<1012;++i) assert(lossy.push(block(i,0.4f,2)));
    for (int i=0;i<Frames;++i) lossy.read(left,right);
    assert(left>0.3f && right<-0.15f);
    // A new mono session in the same buffer plays centered.
    lossy.reset(8,1);
    assert(lossy.channelCount()==1);
    Block next=block(0,0.3f,1); next.session=8;
    for (uint32_t i=0;i<8;++i) { next.sequence=i; assert(lossy.push(next)); }
    for (int i=0;i<Frames;++i) lossy.read(left,right);
    assert(std::abs(left-0.3f)<0.01f && left==right);
}
int main() {
    reordered(); stereoPlayout(); lossAndRestart(); fastStartupAndSwitching(); decayAfterJitter(true); decayAfterJitter(false);
    simulatedWifi(0); simulatedWifi(-1500); simulatedWifi(1500); simulatedWifi(-1500,1920); simulatedWifi(1500,1920);
    simulatedWifi(0,192,true); simulatedWifi(-1500,192,true); simulatedWifi(1500,192,true); simulatedWifi(1500,1920,true);
    simulatedWifi(-1500,192,true,false); simulatedWifi(1500,192,true,false);
    simulatedWifi(0,48,false,true,2); simulatedWifi(-1500,1920,false,true,2); simulatedWifi(1500,192,true,true,2);
    simulatedWifi(-1500,192,true,false,2);
    std::cout<<"Stereo playout (sides, layout rejection, concealment, restart, drift), reordering, duplicate/session rejection, wraparound, loss concealment, restart and 60-second clock drift simulations and jitter-reserve decay (2 s fast, 5 s stable) passed\n";
}