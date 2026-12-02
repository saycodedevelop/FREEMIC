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
struct WifiRun { uint32_t underruns; int silent, maxQueued; };
static WifiRun simulateWifi(BufferProfile profile, double clockPpm, int callbackFrames, bool stress, int channels) {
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
    buffer.configure(profile);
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
    const char* names[]={"normal","low latency","stable"};
    std::cout<<names[int(profile)]<<(channels==2 ? " stereo" : "")<<" clock "<<clockPpm<<" ppm, callback="<<callbackFrames<<(stress ? "" : " (clean)")<<": underruns="<<buffer.underruns()<<", silent="<<silent<<", max queue="<<maxQueued<<" frames"<<std::endl;
    return {buffer.underruns(), silent, maxQueued};
}
static void simulatedWifi(double clockPpm, int callbackFrames=48, bool fast=false, bool stress=true, int channels=1) {
    const auto run=simulateWifi(fast ? BufferProfile::LowLatency : BufferProfile::Normal, clockPpm, callbackFrames, stress, channels);
    const int maxQueued=run.maxQueued, silent=run.silent;
    // The fast profile trades reserve for latency under adversarial Wi-Fi jitter.
    // Permit at most ~0.13% briefly concealed blocks (recurring bursts must back off the faster
    // low-latency decay); stable and clean fast runs must have none.
    assert(run.underruns <= (fast && stress ? 16u : 0u));
    assert(silent==0);
    assert(maxQueued<Frames*16);
}
/** The stable profile on every jitter pattern above: never an underrun or a silent sample. */
static void stableOnSimulatedWifi() {
    for (double ppm : {0.0, -1500.0, 1500.0})
        for (int callback : {48, 192, 1920})
            for (int channels : {1, 2}) {
                const auto run=simulateWifi(BufferProfile::Stable, ppm, callback, true, channels);
                assert(run.underruns==0 && run.silent==0);
                assert(run.maxQueued<Frames*40); // 200 ms
            }
}
/** Bursty Wi-Fi (power save, channel scans, a busy access point): 0-8 ms jitter on every packet
 *  plus a 25-60 ms stall every 1.5-3.5 s whose packets then arrive together. Deterministic. */
static uint32_t burstyJitter(BufferProfile profile, double clockPpm, int channels=1) {
    struct Event { double time; Block b; };
    std::vector<Event> events;
    constexpr int Seconds=120;
    const double rate=1.0+clockPpm/1000000.;
    uint32_t seed=12345;
    auto random=[&seed](double from, double to) {
        seed=seed*1664525u+1013904223u;
        return from+(to-from)*double(seed>>8)/double(1u<<24);
    };
    double stallStart=1.5e6, stallEnd=stallStart+random(25e3,60e3);
    for (uint32_t seq=0;seq<Seconds*200;++seq) {
        const double sent=seq*5000./rate;
        if (sent>=stallEnd) { stallStart=sent+random(1.5e6,3.5e6); stallEnd=stallStart+random(25e3,60e3); }
        double arrival=sent+random(0,8000);
        if (sent>=stallStart && arrival<stallEnd) arrival=stallEnd+random(0,1000);
        events.push_back({arrival,block(seq,0.4f,channels)});
    }
    std::sort(events.begin(),events.end(),[](const Event& a,const Event& b){return a.time<b.time;});
    PlayoutBuffer buffer; buffer.configure(profile); buffer.reset(7,channels);
    buffer.reserveForCallback(192);
    size_t event=0;
    int maxQueued=0;
    for (int sampleTime=0;sampleTime<Seconds*Rate-Rate/10;sampleTime+=192) {
        const double time=sampleTime*(1000000./Rate);
        while (event<events.size() && events[event].time<=time) buffer.push(events[event++].b);
        for (int i=0;i<192;++i) { float l=0, r=0; buffer.read(l,r); assert(std::isfinite(l) && std::isfinite(r)); }
        maxQueued=std::max(maxQueued,buffer.queuedFrames());
    }
    std::cout<<"bursty jitter, "<<(profile==BufferProfile::Stable ? "stable" : profile==BufferProfile::LowLatency ? "low latency" : "normal")
             <<(channels==2 ? " stereo" : "")<<", clock "<<clockPpm<<" ppm: underruns="<<buffer.underruns()
             <<", reserve now "<<buffer.targetMs()<<" ms, max queue="<<maxQueued/48<<" ms"<<std::endl;
    assert(maxQueued<Frames*44);
    return buffer.underruns();
}
static void burstyJitterLowVersusStable() {
    for (double ppm : {0.0, -1500.0, 1500.0}) {
        const uint32_t low=burstyJitter(BufferProfile::LowLatency, ppm);
        const uint32_t normal=burstyJitter(BufferProfile::Normal, ppm);
        const uint32_t stable=burstyJitter(BufferProfile::Stable, ppm);
        assert(low>=20 && normal>0); // the trace really hurts the short reserves
        assert(stable==0);
    }
    assert(burstyJitter(BufferProfile::Stable, 1500, 2)==0);
}
/** A 440 Hz sine across blocks, so a jump or a gap shows as a large sample step. */
static Block sine(uint32_t sequence) {
    Block b; b.session=7; b.sequence=sequence; b.channels=1;
    for (int i=0;i<Frames;++i) b.set(i, 0.4f*std::sin(6.2831853f*440.f*float((sequence*Frames+i)%48000)/48000.f));
    return b;
}
/** Switching low -> stable -> normal -> low while playing: no underrun, no silence, no click
 *  (the largest sample step stays near the sine's own 0.023). */
static void profileSwitchingIsSmooth() {
    PlayoutBuffer buffer; buffer.configure(BufferProfile::LowLatency); buffer.reset(7); buffer.reserveForCallback(192);
    assert(buffer.targetMs()==15);
    uint32_t sequence=0;
    for (;sequence<3;++sequence) buffer.push(sine(sequence));
    float previous=0, worst=0;
    int samples=0, quiet=0;
    auto play=[&](int seconds) {
        for (int i=0;i<seconds*Rate;++i) {
            if (i%Frames==0) buffer.push(sine(sequence++));
            const float x=buffer.read();
            if (samples>Frames) { worst=std::max(worst,std::abs(x-previous)); if (std::abs(x)<0.0001f && std::abs(previous)<0.0001f) ++quiet; }
            previous=x; ++samples;
        }
    };
    play(1);
    buffer.configure(BufferProfile::Stable); buffer.reserveForCallback(192);
    assert(buffer.targetMs()==80);
    play(20); // fills from 15 to 80 ms by playing up to 0.4 % slower
    assert(buffer.queuedFrames()>Frames*14);
    buffer.configure(BufferProfile::Normal); buffer.reserveForCallback(192);
    assert(buffer.targetMs()==30);
    play(1); // the surplus is dropped once, crossfaded
    assert(buffer.queuedFrames()<Frames*10);
    buffer.configure(BufferProfile::LowLatency); buffer.reserveForCallback(192);
    play(1);
    assert(buffer.targetMs()==15);
    std::cout<<"profile switching: largest sample step "<<worst<<", underruns="<<buffer.underruns()<<std::endl;
    assert(buffer.underruns()==0 && quiet==0 && worst<0.06f);
    // Requests: FollowGlobal follows the switch; Low and Stable ignore it.
    assert(resolveProfile(int(BufferRequest::FollowGlobal),true)==BufferProfile::LowLatency);
    assert(resolveProfile(int(BufferRequest::FollowGlobal),false)==BufferProfile::Normal);
    assert(resolveProfile(int(BufferRequest::Low),false)==BufferProfile::LowLatency);
    assert(resolveProfile(int(BufferRequest::Stable),true)==BufferProfile::Stable);
    assert(resolveProfile(99,true)==BufferProfile::LowLatency);
    // A new session keeps the profile: stable primes at 80 ms, its callback margin is 3 blocks.
    buffer.configure(BufferProfile::Stable); buffer.reset(9); buffer.reserveForCallback(1920);
    assert(buffer.targetMs()==80 && buffer.currentProfile()==BufferProfile::Stable);
    buffer.reserveForCallback(4800); // 20 blocks + 3
    assert(buffer.targetMs()==115);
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
/** 0.8.5: the stable profile grows to cover a delay it could not play through (up to 400 ms), so
 *  the next one of that length plays through. Lost packets (the stream skips ahead) and pauses of
 *  seconds (nothing sent) teach nothing: a larger reserve would not help them. */
static void stableLearnsOutages() {
    PlayoutBuffer buffer; buffer.configure(BufferProfile::Stable); buffer.reset(7); buffer.reserveForCallback(192);
    uint32_t sequence=0;
    std::vector<Block> held;
    enum Link { Send, Hold, Lose, Pause };
    // [ms] of 1 ms steps, a packet every 5 ms: sent, held up (delivered at once by release()), lost,
    // or not made at all (a pause); 48 frames read per ms.
    auto run=[&](int ms, Link link) {
        for (int t=0;t<ms;++t) {
            if (t%5==0 && link!=Pause) {
                const Block b=block(sequence++);
                if (link==Send) buffer.push(b); else if (link==Hold) held.push_back(b);
            }
            for (int i=0;i<48;++i) { const float sample=buffer.read(); assert(std::isfinite(sample)); }
        }
    };
    auto release=[&] { for (const auto& b:held) buffer.push(b); held.clear(); };
    run(3000,Send);
    assert(buffer.targetMs()==80 && buffer.underruns()==0);
    run(200,Hold); release(); run(2000,Send);
    const uint32_t first=buffer.underruns();
    std::cout<<"stable: a 200 ms delay at 80 ms: "<<first<<" dropouts, then "<<buffer.targetMs()<<" ms";
    assert(first>=4 && buffer.targetMs()>=190 && buffer.targetMs()<=400);
    run(200,Hold); release(); run(2000,Send);
    const uint32_t second=buffer.underruns()-first;
    std::cout<<"; the same delay again: "<<second<<" dropouts\n";
    assert(second==0);
    // Never above 400 ms, whatever the delay.
    run(380,Hold); release(); run(2000,Send); run(380,Hold); release(); run(2000,Send);
    assert(buffer.targetMs()<=400);
    // Lost packets and a pause of seconds: no growth beyond the concealed blocks.
    PlayoutBuffer lossy; lossy.configure(BufferProfile::Stable); lossy.reset(7); lossy.reserveForCallback(192);
    sequence=0;
    auto play=[&](int ms, Link link) {
        for (int t=0;t<ms;++t) {
            if (t%5==0 && link!=Pause) { const Block b=block(sequence++); if (link==Send) lossy.push(b); }
            for (int i=0;i<48;++i) lossy.read();
        }
    };
    play(3000,Send); play(200,Lose); play(2000,Send);
    assert(lossy.underruns()>=4 && lossy.targetMs()<=100);
    play(3000,Pause); play(2000,Send);
    assert(lossy.targetMs()<=120);
    // Other profiles never learn delays.
    PlayoutBuffer normal; normal.reset(7); normal.reserveForCallback(192);
    sequence=0;
    for (int t=0;t<3000;++t) {
        if (t%5==0) { const Block b=block(sequence++); if (t<1000) normal.push(b); else if (t<1200) held.push_back(b); else { if (t==1200) { for (const auto& h:held) normal.push(h); held.clear(); } normal.push(b); } }
        for (int i=0;i<48;++i) normal.read();
    }
    assert(normal.targetMs()<=60);
}
/** Packets that arrive after their place was played are counted as late (not duplicates). */
static void latePacketsAreCounted() {
    PlayoutBuffer buffer; buffer.reset(7);
    for (uint32_t s=0;s<6;++s) assert(buffer.push(block(s)));
    for (int i=0;i<3*Frames;++i) buffer.read();
    assert(buffer.latePackets()==0);
    assert(!buffer.push(block(0))); // played long ago
    assert(!buffer.push(block(5))); // still queued: a duplicate, not late
    assert(buffer.latePackets()==1);
    buffer.reset(7);
    assert(buffer.latePackets()==0);
}
int main() {
    reordered(); stereoPlayout(); lossAndRestart(); fastStartupAndSwitching(); decayAfterJitter(true); decayAfterJitter(false);
    simulatedWifi(0); simulatedWifi(-1500); simulatedWifi(1500); simulatedWifi(-1500,1920); simulatedWifi(1500,1920);
    simulatedWifi(0,192,true); simulatedWifi(-1500,192,true); simulatedWifi(1500,192,true); simulatedWifi(1500,1920,true);
    simulatedWifi(-1500,192,true,false); simulatedWifi(1500,192,true,false);
    simulatedWifi(0,48,false,true,2); simulatedWifi(-1500,1920,false,true,2); simulatedWifi(1500,192,true,true,2);
    simulatedWifi(-1500,192,true,false,2);
    stableOnSimulatedWifi(); burstyJitterLowVersusStable(); profileSwitchingIsSmooth();
    stableLearnsOutages(); latePacketsAreCounted();
    std::cout<<"Stereo playout (sides, layout rejection, concealment, restart, drift), reordering, duplicate/session rejection, wraparound, loss concealment, restart and 60-second clock drift simulations and jitter-reserve decay (2 s fast, 5 s stable), stable buffer profile (no underruns, bursty jitter vs low latency, smooth switching, outage learning up to 400 ms), late packet count passed\n";
}