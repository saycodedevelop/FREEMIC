package com.karaokelink.core.audio

import com.karaokelink.domain.LatencyFailure
import com.karaokelink.domain.LatencyMeasurement
import com.karaokelink.domain.LatencyState
import com.karaokelink.domain.MicEffects

/** All lifecycle calls are serialized by the repository; callbacks never enter the JVM. */
class NativeAudio {
    companion object { init { System.loadLibrary("karaokelink") } }
    external fun startHost(deviceId: Int): Boolean
    external fun startMic(ip: String, session: Int, deviceId: Int): Boolean
    /** Music sender: like [startMic] but without an audio input; PCM arrives via [pushCapture].
     *  [stereo] only when the host answered ACCEPT ... STEREO: 984-byte L/R packets. */
    external fun startSender(ip: String, session: Int, stereo: Boolean): Boolean
    /** Music capture thread: [frames] interleaved native-order PCM16 frames at 48 kHz in a
     *  direct [pcm] buffer, packetized as L/R for a stereo sender, otherwise downmixed to
     *  mono. Ignored without a music sender. */
    external fun pushCapture(pcm: java.nio.ByteBuffer, frames: Int, channels: Int)
    /** Host: reserve a mixer slot; [stereo] for a music session that negotiated STEREO. */
    external fun allowPeer(session: Int, ip: String, stereo: Boolean): Boolean
    external fun removePeer(session: Int)
    external fun stop()
    external fun metrics(): FloatArray
    external fun setEffects(gain: Float, gate: Float, echoMs: Float, feedback: Float,
                            echoMix: Float, reverb: Float, low: Float, mid: Float, high: Float)
    external fun setLowLatency(enabled: Boolean)
    external fun setMicNetwork(handle: Long)
    /** Mic mute: capture keeps running and sends silent packets, so the host session stays live. */
    external fun setMicMuted(muted: Boolean)
    external fun setHostMix(gain: Float, delayMs: Int)
    /** Host: per-channel fader 0..2 by session id (clamped; unknown ids ignored). */
    external fun setPeerGain(id: Int, gain: Float)
    /** Host: per-channel mute by session id; the channel keeps draining, so unmute is live. */
    external fun setPeerMuted(id: Int, muted: Boolean)
    /** Host: bass/treble shelves in dB (clamped to -12..12) by session id. */
    external fun setPeerEq(id: Int, bass: Float, treble: Float)
    /** Host: post-fader send 0..1 into the shared master reverb. */
    external fun setPeerReverb(id: Int, send: Float)
    /** Host: post-fader send 0..1 into the shared karaoke echo. */
    external fun setPeerEcho(id: Int, send: Float)
    /** Sender (0.8.3): the main device's KL1 CODEC: [kbps] 0 = PCM, else Opus at that bitrate in
     *  packets of [ms] (5 or 10), with the previous packet attached when [red] (0.8.7, format 3). */
    external fun setSenderCodec(kbps: Int, ms: Int, red: Boolean)
    /** Host: music ducking role by session id ([com.karaokelink.domain.DuckRole]: 0.8.8 adds the MC's
     *  microphone and plain music); a new session starts at NONE. */
    external fun setPeerDuck(id: Int, role: Int)
    /** Host (0.8.8): every music channel is turned down right now under the MC's microphone. */
    external fun talkingOver(): Boolean
    /** Host: the lowered music channels are turned down right now (a microphone is heard). */
    external fun ducking(): Boolean
    /** Host (0.8.5): the sender announced RESEND (`KL1 CODECS ... RESEND`): ask it for missing PCM
     *  packets (docs/PROTOCOL.md "Resend"); [opus] (0.8.7, it also announced RED): Opus packets too,
     *  and a music channel's Opus gaps wait a little for them. A new session starts without it. */
    external fun setPeerResend(id: Int, on: Boolean, opus: Boolean)
    /** 0.9.1 (docs/PROTOCOL.md "KEY"): the X25519 public key of a 32-byte [secret]; null for another size. */
    external fun securePublicKey(secret: ByteArray): ByteArray?
    /** Sender (0.9.1): the main device's public key from `KL1 KEY`; with this session's [secret] it gives
     *  the audio key, and every packet from the next one on is encrypted. False for a bad key or no sender. */
    external fun setSenderKey(secret: ByteArray, hostKey: ByteArray): Boolean
    /** Main device (0.9.1): `KL1 KEY` of session [id] with the sender's public key; [secret] is this side's
     *  fresh secret for the session. Installs the audio key and returns this side's public key; null for
     *  an unknown session or a bad key. From the first encrypted packet on, plain ones are dropped. */
    external fun setPeerKey(id: Int, secret: ByteArray, senderKey: ByteArray): ByteArray?
    /** Sender (0.8.5): 5 ms blocks missing from pauses in what this phone sent (`KL1 HEALTH paused=`). */
    external fun senderPaused(): Int
    /** Host: vocal removal (applied to stereo sessions only). */
    external fun setPeerVocalRemoval(id: Int, enabled: Boolean)
    /** Host: key change in semitones (clamped to -6..6; 0 = bit-exact bypass). Music channels only. */
    external fun setPeerPitch(id: Int, semitones: Int)
    /** Host: playout buffer by session id, kl::BufferRequest ([com.karaokelink.domain.BufferMode.request]):
     *  0 follow [setLowLatency], 1 low latency, 2 stable. A new session starts at 0. */
    external fun setPeerBufferMode(id: Int, request: Int)
    /** Host: pop & wind filter (80 Hz high-pass, plosive suppressor, safety soft clip) by session
     *  id; mono sessions only. A new session starts off: the repository enables it for microphones. */
    external fun setPeerPopFilter(id: Int, enabled: Boolean)
    /** Host: feedback suppression (howl detector + up to 8 narrow notches) by session id; mono
     *  sessions only. A new session starts off: the repository enables it for microphones. */
    external fun setPeerFeedback(id: Int, enabled: Boolean)
    /** Host: vocal auto level by session id, [com.karaokelink.domain.AutoLevel.code]: 0 off,
     *  1 light, 2 medium (others ignored); mono sessions only. A new session starts at 0. */
    external fun setPeerAutoLevel(id: Int, mode: Int)
    /** Host recording, encoder thread only: arms the final-mix tap and returns the take's token
     *  (0 without a host engine). */
    external fun recordStart(): Int
    /** Encoder thread: copies up to [maxFrames] interleaved stereo PCM16 frames (native order) into
     *  the direct [pcm] buffer; returns the count, or -1 when the take is over (host stopped). */
    external fun recordRead(token: Int, pcm: java.nio.ByteBuffer, maxFrames: Int): Int
    external fun recordStop(token: Int)
    /** Frames the audio callback dropped because the encoder fell more than 5.5 s behind. */
    external fun recordDropped(token: Int): Int
    /** Host: starts a latency measurement of session [id]; false if unknown or one is running. */
    external fun measureLatency(id: Int): Boolean
    /** Host: stops a running measurement (the channel fades back in); false when none runs. */
    external fun cancelLatency(): Boolean
    /** Host: `[phase, sessionId, ms * 100, confidence * 1000, detections, prepareLeftMs,
     *  progress * 1000]`; use [latency]. */
    external fun latencyResult(): IntArray
    /** Sender: the main device measures latency (KL1 MEASURE): send the raw microphone. */
    external fun setMicMeasure(on: Boolean)
    /** Host: the probe's state, null while idle. */
    fun latency(): LatencyMeasurement? = parseLatency(latencyResult())
    /** Host: per mixer slot `[sessionId, levelFloatBits, bufferMs, feedbackNotches]`; use [peers]. Reading
     *  clears each slot's peak, so poll from one place only. */
    external fun peerStats(): IntArray
    /** Host: occupied mixer slots with their pre-fader peak since the previous call. */
    fun peers(): List<PeerStats> = parsePeerStats(peerStats())
    /** The sender's processing is the noise gate only (0.7.5): unity gain, echo and reverb off,
     *  flat EQ. Volume, tone and reverb are applied on the main device (KL1 SET / STATE). */
    fun effects(e: MicEffects) = setEffects(1f, e.gate, 140f, 0f, 0f, 0f, 1f, 1f, 1f)
}
/** Decodes [NativeAudio.latencyResult] (kl::LatencyProbe::Phase in LatencyProbe.h). */
fun parseLatency(raw: IntArray): LatencyMeasurement? {
    if (raw.size < 7) return null
    val id = raw[1]
    val detections = raw[4]
    fun failed(failure: LatencyFailure) = LatencyMeasurement(id, LatencyState.FAILED, failure = failure, detections = detections)
    return when (raw[0]) {
        1, 2, 11 -> LatencyMeasurement(id, LatencyState.PREPARING,
            countdown = if (raw[0] == 2) (raw[5].coerceIn(0, 5000) + 999) / 1000 else 5)
        3 -> LatencyMeasurement(id, LatencyState.MEASURING, progress = (raw[6] / 1000f).coerceIn(0f, 1f))
        4 -> LatencyMeasurement(id, LatencyState.MEASURING, progress = 1f)
        5 -> LatencyMeasurement(id, LatencyState.DONE, raw[2] / 100f, raw[3] / 1000f, detections = detections)
        6 -> failed(LatencyFailure.QUIET)
        7 -> failed(LatencyFailure.NOISY)
        8 -> failed(LatencyFailure.SILENT)
        9 -> failed(LatencyFailure.CHANNEL_GONE)
        10 -> failed(LatencyFailure.TIMEOUT)
        else -> null
    }
}
/** One occupied native mixer slot. [level] is the pre-fader peak (0..1) since the previous poll;
 *  [feedbackNotches] the feedback suppressor's notches in use (0..8); [format] the last packet's
 *  format (1 PCM, 2 Opus, 3 Opus with the previous packet, 0 none yet); [missing] the session's concealed 5 ms blocks so far; (0.8.5)
 *  its packets [lost] on the way, [recovered] (resent or reordered) and [late] (after their turn);
 *  (0.9.1) [encrypted] once its packets arrive encrypted. */
data class PeerStats(val id: Int, val level: Float, val bufferMs: Int, val feedbackNotches: Int = 0, val format: Int = 0,
                     val missing: Int = 0, val lost: Int = 0, val recovered: Int = 0, val late: Int = 0, val encrypted: Boolean = false)
/** Values per slot in [NativeAudio.peerStats] (Engine.cpp PeerStatsStride). */
const val PEER_STATS_STRIDE = 10
/** Decodes [NativeAudio.peerStats]: id 0 marks an empty slot. */
fun parsePeerStats(raw: IntArray): List<PeerStats> = (0 until raw.size / PEER_STATS_STRIDE).mapNotNull { slot ->
    val o = slot * PEER_STATS_STRIDE
    val id = raw[o]
    if (id == 0) null
    else PeerStats(id, Float.fromBits(raw[o + 1]), raw[o + 2], raw[o + 3].coerceIn(0, 8), raw[o + 4].takeIf { it in 0..3 } ?: 0, raw[o + 5].coerceAtLeast(0),
        raw[o + 6].coerceAtLeast(0), raw[o + 7].coerceAtLeast(0), raw[o + 8].coerceAtLeast(0), raw[o + 9] == 1)
}
