package com.karaokelink.domain

import kotlinx.coroutines.flow.StateFlow

enum class Mode { HOME, MIC, HOST }
data class Host(val ip: String, val name: String, val seenAt: Long)
/** What a sender channel carries (docs/MIXER.md). MIC connects with the 0.4-compatible
 *  `KL1 CONNECT <nonce>`; MUSIC with `KL1 CONNECT <nonce> MUSIC`. */
enum class ChannelKind { MIC, MUSIC }
/** Why a music sender's playback capture ended without the user stopping it. */
enum class CaptureIssue {
    /** The system or the user ended screen/audio sharing (MediaProjection stopped). */
    STOPPED,
    /** Playback capture could not be opened on this phone. */
    FAILED
}
/**
 * Music sender: whether this phone's own speaker is kept quiet while its playback is captured
 * (setting "Silence this phone while sending"; see service/SpeakerSilencer).
 */
enum class SpeakerSilence {
    /** Not managing the volume (setting off, not live, or the phone was already silent). */
    OFF,
    /** Live and waiting for audible music, or checking that capture survives volume 0. */
    CHECKING,
    /** Media volume is 0 and the captured music is still audible. */
    SILENCED,
    /** This phone captures after the volume: muting would silence the stream, so it was restored. */
    CAPTURE_MUTED,
    /** The phone refused the volume change (fixed volume, Do Not Disturb policy). */
    UNAVAILABLE,
    /** The user changed the volume during the session; KaraokeLink no longer touches it. */
    MANUAL
}
/** One connected sender on this main device's mixer (host role only). */
data class Channel(
    /** Session id; the key for [SessionRepository.setChannelGain] / [SessionRepository.setChannelMuted]. */
    val id: Int,
    val kind: ChannelKind,
    /** Sender IPv4. */
    val address: String,
    /** Pre-fader peak 0..1 since the previous refresh (about every 500 ms). */
    val level: Float = 0f,
    /** Current playout reserve in ms. */
    val bufferMs: Int = 0,
    /** Channel fader 0..2, default 1. Reset for every new session. */
    val gain: Float = 1f,
    /** Channel mute, default off; the sender stays connected. */
    val muted: Boolean = false,
    /** Music channel that negotiated stereo (L/R kept on the main device's output). */
    val stereo: Boolean = false
)
data class SessionState(
    val mode: Mode = Mode.HOME,
    val hosts: List<Host> = emptyList(),
    val status: String = "พร้อมใช้งาน",
    val rttMs: Long? = null,
    val vu: Float = 0f,
    val peers: Int = 0,
    val underruns: Int = 0,
    val queuedMs: Int = 0,
    val engineError: Boolean = false,
    /** Microphone muted: still connected and sending silence, so unmuting is instant. */
    val micMuted: Boolean = false,
    /** Host role: one entry per connected sender, in mixer slot order. Empty otherwise. */
    val channels: List<Channel> = emptyList(),
    /** Sender role: what the current or last connection sends. */
    val kind: ChannelKind = ChannelKind.MIC,
    /** Sender role: set when music capture ended on its own; cleared by the next connect. */
    val captureIssue: CaptureIssue? = null,
    /** Sender role: the live music session sends stereo (the main device accepted STEREO). */
    val stereo: Boolean = false,
    /** Music sender: this phone's own speaker while sending. */
    val speaker: SpeakerSilence = SpeakerSilence.OFF
)
data class MicEffects(
    val gain: Float = 1f, val gate: Float = 0f,
    val echoMs: Float = 140f, val feedback: Float = 0.2f,
    val echoMix: Float = 0f, val reverb: Float = 0f,
    val low: Float = 1f, val mid: Float = 1f, val high: Float = 1f
)
interface SessionRepository {
    val state: StateFlow<SessionState>
    val continuesInBackground: Boolean get() = false
    suspend fun select(mode: Mode)
    suspend fun connect(ip: String)
    /** Sender role: connect to a main device as a microphone or a music/instrument channel. */
    suspend fun connect(ip: String, kind: ChannelKind) { connect(ip) }
    fun effects(value: MicEffects)
    fun lowLatency(enabled: Boolean) {}
    /** Mute or unmute the live microphone without ending the session. */
    fun setMicMuted(muted: Boolean) {}
    /** Host role: fader (0..2) of the channel with session [id]; unknown ids are ignored. */
    fun setChannelGain(id: Int, gain: Float) {}
    /** Host role: mute the channel with session [id] without disconnecting it. */
    fun setChannelMuted(id: Int, muted: Boolean) {}
    /** Music sender: the speaker silencer's state, shown on the live screen. */
    fun reportSpeaker(value: SpeakerSilence) {}
    /** Music sender: playback capture ended without the user stopping it; ends the session. */
    suspend fun captureEnded(issue: CaptureIssue) { pause() }
    fun hostMix(gain: Float, delayMs: Int)
    fun inputDevice(id: Int)
    suspend fun outputDevice(id: Int)
    suspend fun pause()
    fun destroy()
    suspend fun close()
}