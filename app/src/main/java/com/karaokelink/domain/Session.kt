package com.karaokelink.domain

import kotlinx.coroutines.flow.StateFlow

enum class Mode { HOME, MIC, HOST }
data class Host(val ip: String, val name: String, val seenAt: Long)
/** What a sender channel carries (docs/MIXER.md). MIC connects with the 0.4-compatible
 *  `KL1 CONNECT <nonce>`; MUSIC with `KL1 CONNECT <nonce> MUSIC`. */
enum class ChannelKind { MIC, MUSIC }
/**
 * Playout buffer of one channel on the main device (docs/MIXER.md "Buffer mode"). [AUTO]: a
 * microphone follows the Low latency switch, a music channel is [STABLE]. [LOW]: 15 ms minimum
 * reserve (fastest, may drop out on weak Wi-Fi). [STABLE]: 80 ms minimum, up to 160 ms after
 * losses, slow decay (no dropouts). [key] is the stored/wire word.
 */
enum class BufferMode(val key: String) {
    AUTO("auto"), LOW("low"), STABLE("stable");
    /** kl::BufferRequest for the native mixer: 0 follow the switch, 1 low latency, 2 stable. */
    fun request(kind: ChannelKind): Int = when (this) {
        AUTO -> if (kind == ChannelKind.MUSIC) 2 else 0
        LOW -> 1
        STABLE -> 2
    }
    companion object {
        /** Unknown or missing words read as [AUTO]. */
        fun parse(key: String?): BufferMode = entries.firstOrNull { it.key == key } ?: AUTO
    }
}
/**
 * Vocal auto level of a microphone channel on the main device (docs/MIXER.md "Auto level"): quiet
 * and loud singers end up closer in level. [MEDIUM] evens out more and lifts quiet singers a
 * little. [code] is the native mode (0 off, 1 light, 2 medium); [key] the stored word.
 */
enum class AutoLevel(val code: Int, val key: String) {
    OFF(0, "off"), LIGHT(1, "light"), MEDIUM(2, "medium");
    companion object {
        /** Unknown or missing words read as [LIGHT] (the default for microphones). */
        fun parse(key: String?): AutoLevel = entries.firstOrNull { it.key == key } ?: LIGHT
    }
}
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
    /** Channel mute, default off; the sender stays connected. With [synced] the phone shows it
     *  and can change it (docs/PROTOCOL.md "STATE / SET"). */
    val muted: Boolean = false,
    /** [muted] because the phone asked for it with its own mute button (shown as "Mic off"). */
    val mutedBySender: Boolean = false,
    /** The sender shows and changes this channel's mute, fader, bass/treble, reverb and echo (0.7.5+
     *  microphones). False for older senders and music: the controls stay on this device only. */
    val synced: Boolean = false,
    /** Music channel that negotiated stereo (L/R kept on the main device's output). */
    val stereo: Boolean = false,
    /** Custom name given on this main device, else the name the sender announced, else "". */
    val name: String = "",
    /** True when [name] is a custom name ([SessionRepository.setChannelName]). */
    val customName: Boolean = false,
    /** Short stable key of the sending device (12 hex, a hash of its random id); "" until it
     *  sent HELLO (0.5 senders never do). Key for [SessionRepository.forgetDevice]. */
    val deviceId: String = "",
    /** Bass / treble shelves in dB, -12..12 (default 0; half-gain points 120 Hz / 6 kHz). */
    val bass: Float = 0f,
    val treble: Float = 0f,
    /** Send into the main device's shared reverb, 0..1 (default 0). */
    val reverb: Float = 0f,
    /** Send into the main device's shared karaoke echo, 0..1 (default 0). */
    val echo: Float = 0f,
    /** "Lower under voices" (music channels only; always false for microphones; 0.8). */
    val duck: Boolean = false,
    /** The MC's microphone (talk-over, 0.8.8): every music channel goes down while it talks;
     *  always false for music. */
    val talkover: Boolean = false,
    /** The channel's audio arrives as Opus right now (0.8.3; see [SessionRepository.setTransport]). */
    val opus: Boolean = false,
    /** 0.9.1: the channel's audio arrives unencrypted (a sender app older than 0.9.1); false until audio arrives. */
    val plainAudio: Boolean = false,
    /** Signal quality (0.8.4): dropouts of this channel in the last 10 s ([com.karaokelink.core.network.LinkMeter]). */
    val signal: com.karaokelink.core.network.LinkQuality = com.karaokelink.core.network.LinkQuality.GOOD,
    /** Main cause of a yellow or red [signal] (0.8.5); null while green or when nothing explains it. */
    val signalCause: com.karaokelink.core.network.LinkCause? = null,
    /** What happened in the last 10 s (0.8.5): dropouts, lost / recovered / late packets, the phone's pauses and signal. */
    val link: com.karaokelink.core.network.LinkStats = com.karaokelink.core.network.LinkStats(),
    /** Vocal removal active (stereo channels only; always false for mono ones). */
    val vocalRemoval: Boolean = false,
    /** Key change in semitones, -6..6 (default 0 = original key). Music channels only (always 0
     *  for microphones); a shifted channel plays 12..35 ms later. */
    val pitch: Int = 0,
    /** Playout buffer mode (default [BufferMode.AUTO]); [bufferMs] shows its effect. */
    val bufferMode: BufferMode = BufferMode.AUTO,
    /** Pop & wind filter (80 Hz high-pass, plosive suppressor, safety soft clip; docs/MIXER.md).
     *  Microphones only, default on; always false for music channels. */
    val popFilter: Boolean = true,
    /** Feedback suppression (howl detector + narrow notches; docs/MIXER.md). Microphones only,
     *  default on; always false for music channels. */
    val feedback: Boolean = true,
    /** Feedback notches in use right now (0..8; 0 for music). They release slowly, so this stays
     *  above 0 for a while after a howl. */
    val feedbackActive: Int = 0,
    /** Vocal auto level. Microphones only, default [AutoLevel.LIGHT]; always [AutoLevel.OFF] for
     *  music channels. */
    val autoLevel: AutoLevel = AutoLevel.LIGHT,
    /** The sending device is banned on this main device (docs/MIXER.md "Disconnect and ban"): its
     *  audio never plays, its requests are ignored and its phone shows it muted by the main device. */
    val banned: Boolean = false
)
/**
 * A device the main device disconnected with a block ([SessionRepository.disconnectChannel]): it is
 * refused until the time runs out (or [SessionRepository.allowBack]). In memory only.
 */
data class Cooldown(
    /** Key for [SessionRepository.allowBack]. */
    val id: Int,
    /** The channel's name when it was disconnected ("" when it had none). */
    val name: String,
    /** [Channel.deviceId] of the device, "" when it never sent HELLO. */
    val deviceId: String,
    /** Sender IPv4 it used. */
    val address: String,
    val kind: ChannelKind,
    /** Whole seconds left (rounded up, at least 1). */
    val secondsLeft: Int
)
/** Round-trip latency measurement of one channel ([SessionRepository.measureLatency]). */
enum class LatencyState {
    /** 5 s countdown: the channel is muted, the user brings the phone to the speaker. */
    PREPARING,
    /** Test sweeps play (~9.5 s) and are analysed; see [LatencyMeasurement.progress]. */
    MEASURING, DONE, FAILED
}
enum class LatencyFailure {
    /** Test sounds not heard over a quiet background: speaker too soft or phone too far. */
    QUIET,
    /** Loud background (music, talking) or detections that disagree. */
    NOISY,
    /** The channel carried digital silence: sender muted, noise gate closed or no audio. */
    SILENT,
    /** The channel disconnected (or was unknown). */
    CHANNEL_GONE,
    /** The audio output stopped calling back. */
    TIMEOUT
}
/**
 * [ms]: output buffer + speaker + air + sender capture + network + playout buffer, i.e. how late a
 * singer hears themselves plus ~2.9 ms per metre between the speaker and the phone (docs/MIXER.md).
 */
data class LatencyMeasurement(
    val channelId: Int,
    val state: LatencyState,
    /** Round trip in ms (when [LatencyState.DONE]). */
    val ms: Float? = null,
    /** 0..1: share of the test sounds that agree, lower when they were only just heard. */
    val confidence: Float = 0f,
    val failure: LatencyFailure? = null,
    /** [LatencyState.PREPARING]: whole seconds until the first test sound (5..0). */
    val countdown: Int = 0,
    /** [LatencyState.MEASURING]: 0..1. */
    val progress: Float = 0f,
    /** Test sounds that agree (done) or were heard (failed), out of 8. */
    val detections: Int = 0
)
/** What the main device remembers for one sender device (never the mute). */
data class RememberedDevice(
    val deviceId: String,
    val name: String?,
    val gain: Float = 1f,
    val bass: Float = 0f,
    val treble: Float = 0f,
    val reverb: Float = 0f,
    val vocalRemoval: Boolean = false,
    /** Key change for when this device sends music (never applied to its microphone). */
    val pitch: Int = 0,
    /** Buffer mode for when this device connects as a microphone. */
    val bufferModeMic: BufferMode = BufferMode.AUTO,
    /** Buffer mode for when this device sends music. */
    val bufferModeMusic: BufferMode = BufferMode.AUTO,
    /** Pop & wind filter for when this device connects as a microphone (default on). */
    val popFilter: Boolean = true,
    /** Feedback suppression for when this device connects as a microphone (default on). */
    val feedback: Boolean = true,
    /** Auto level for when this device connects as a microphone (default [AutoLevel.LIGHT]). */
    val autoLevel: AutoLevel = AutoLevel.LIGHT,
    /** Banned (docs/MIXER.md "Disconnect and ban"): connects, but never heard; kept until unbanned. */
    val banned: Boolean = false,
    /** Karaoke echo send 0..1 (0.8). */
    val echo: Float = 0f,
    /** "Lower under voices" when this device sends music (0.8). */
    val duck: Boolean = false,
    /** The MC's microphone (talk-over) when this device is a microphone (0.8.8). */
    val talkover: Boolean = false
) {
    /** The remembered buffer mode for this device as [kind]. */
    fun bufferMode(kind: ChannelKind) = if (kind == ChannelKind.MUSIC) bufferModeMusic else bufferModeMic
}
/** Recording of the main device's final mix ([SessionRepository.startRecording]). */
enum class RecordingState { IDLE, RECORDING, ERROR }
enum class RecordingError {
    /** The storage is (nearly) full; the take was stopped and saved while there was room. */
    NO_SPACE,
    /** The recording file could not be created (storage unavailable). */
    STORAGE,
    /** The AAC encoder or the MP4 writer failed. */
    ENCODER
}
/**
 * [fileName]: `KaraokeLink-YYYYMMDD-HHMMSS.m4a` of the current or last take, in Music/KaraokeLink
 * (Android 10+, shared Music folder) or the app's own Music folder (Android 9). [seconds]: whole
 * seconds recorded. [error] when [state] is ERROR.
 */
data class Recording(
    val state: RecordingState = RecordingState.IDLE,
    val fileName: String? = null,
    val seconds: Int = 0,
    val error: RecordingError? = null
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
    val speaker: SpeakerSilence = SpeakerSilence.OFF,
    /** Host role: the current or last latency measurement (null until one is started). */
    val latency: LatencyMeasurement? = null,
    /** Sender role: the name this phone announces to main devices (HELLO). */
    val senderName: String = "",
    /** Host role: recording of the final mix (idle until the first take). */
    val recording: Recording = Recording(),
    /** Sender role: the main device is measuring latency (KL1 MEASURE ON): the raw microphone is
     *  sent, without this phone's gain, gate and effects, until it ends (or after 20 s). */
    val measuring: Boolean = false,
    /** Sender role: [micMuted] was set by the main device (KL1 MUTE); the phone's own unmute
     *  button still works and unmutes the channel there too. */
    val micMutedByHost: Boolean = false,
    /** Sender role (microphone): this phone's channel on the main device, as the main device
     *  reports it (with this phone's unconfirmed requests on top); null while the main device
     *  does not share it (older main devices): the controls are then hidden. */
    val ownChannel: ChannelMix? = null,
    /** Host role: devices refused for a while after a disconnect with a block (soonest first). */
    val cooldowns: List<Cooldown> = emptyList(),
    /** Host (0.8): music with "Lower under voices" is turned down right now (a microphone is heard). */
    val ducking: Boolean = false,
    /** Host (0.8.8): every music channel is turned down right now (the MC's microphone is heard). */
    val talkingOver: Boolean = false,
    /** Sender role: the main device disconnected this phone (KL1 KICK or a refused CONNECT); whole
     *  seconds until it reconnects by itself (0: reconnecting now). Null otherwise. */
    val rejoinIn: Int? = null,
    /** Sender role (0.8.4): the live session stopped answering (Wi-Fi dropped?); the phone asks the
     *  same main device again by itself for up to 2 minutes. */
    val reconnecting: Boolean = false,
    /** Sender role (0.8.4): this phone's Wi-Fi signal is weak (move closer to the router or main device). */
    val weakWifi: Boolean = false,
    /** Sender role (0.9.1): the live session's audio is encrypted (true), plain because the main device is
     *  older (false), or not known yet (null). */
    val encrypted: Boolean? = null
)
/** A sender's channel settings on the main device (processed there, not on the phone). */
data class ChannelMix(
    /** Fader 0..2. */
    val gain: Float = 1f,
    /** dB, -12..12. */
    val bass: Float = 0f,
    val treble: Float = 0f,
    /** Reverb send 0..1. */
    val reverb: Float = 0f,
    /** Echo send 0..1; null when the main device has no echo (before 0.8): the slider is hidden. */
    val echo: Float? = null
)
/** The sender's own processing: only the noise gate (0.7.5). Volume, tone and reverb are the
 *  main device's ([ChannelMix]); the old echo/reverb/EQ/gain effects were removed. */
data class MicEffects(val gate: Float = 0f)
interface SessionRepository {
    val state: StateFlow<SessionState>
    val continuesInBackground: Boolean get() = false
    suspend fun select(mode: Mode)
    suspend fun connect(ip: String)
    /** Sender role: connect to a main device as a microphone or a music/instrument channel. */
    suspend fun connect(ip: String, kind: ChannelKind) { connect(ip) }
    /** Sender role: ask these IPv4 addresses (a scanned QR code) whether they are main devices;
     *  the ones that answer appear in [SessionState.hosts]. */
    suspend fun probeHosts(ips: List<String>) {}
    fun effects(value: MicEffects)
    fun lowLatency(enabled: Boolean) {}
    /** Mute or unmute the live microphone without ending the session (and ask the main device to
     *  show it: KL1 SET). */
    fun setMicMuted(muted: Boolean) {}
    /** Sender role: ask the main device to change this phone's channel ([SessionState.ownChannel]);
     *  null values stay as they are. */
    fun setOwnChannel(gain: Float? = null, bass: Float? = null, treble: Float? = null, reverb: Float? = null, echo: Float? = null) {}
    /** Host role: fader (0..2) of the channel with session [id]; unknown ids are ignored. */
    fun setChannelGain(id: Int, gain: Float) {}
    /** Host role: mute the channel with session [id] without disconnecting it. A sender that
     *  shares its mute ([Channel.muteShared]) is muted/unmuted too. */
    fun setChannelMuted(id: Int, muted: Boolean) {}
    /** Host role: bass and treble of channel [id] in dB (clamped to -12..12). Remembered for its device. */
    fun setChannelEq(id: Int, bass: Float, treble: Float) {}
    /** Host role: reverb send of channel [id], 0..1. Remembered for its device. */
    fun setChannelReverb(id: Int, send: Float) {}
    /** Host role: echo send of channel [id], 0..1. Remembered for its device. */
    fun setChannelEcho(id: Int, send: Float) {}
    /** Host role: "Lower under voices" of a music channel; ignored for microphones. Remembered. */
    fun setChannelDuck(id: Int, enabled: Boolean) {}
    /** Host role (0.8.8): the MC's microphone (talk-over); ignored for music. Remembered. */
    fun setChannelTalkover(id: Int, enabled: Boolean) {}
    /** Host role (0.8.3): audio transport (Auto / Lowest latency / Save Wi-Fi) and the Opus quality of music. */
    fun setTransport(mode: com.karaokelink.core.network.TransportMode, quality: com.karaokelink.core.network.MusicQuality) {}
    /** Host role: vocal removal of a stereo channel; ignored for mono channels. Remembered. */
    fun setChannelVocalRemoval(id: Int, enabled: Boolean) {}
    /** Host role: key change of a music channel in semitones (clamped to -6..6, tempo unchanged);
     *  ignored for microphones (except 0). Remembered for its device. */
    fun setChannelPitch(id: Int, semitones: Int) {}
    /** Host role: buffer mode of channel [id] (applied live without a gap). Remembered for its device. */
    fun setChannelBufferMode(id: Int, mode: BufferMode) {}
    /** Host role: pop & wind filter of a microphone channel; ignored for music channels.
     *  Remembered for its device. */
    fun setChannelPopFilter(id: Int, enabled: Boolean) {}
    /** Host role: feedback suppression of a microphone channel; ignored for music channels.
     *  Remembered for its device. */
    fun setChannelFeedback(id: Int, enabled: Boolean) {}
    /** Host role: auto level of a microphone channel; ignored for music channels. Remembered for
     *  its device. */
    fun setChannelAutoLevel(id: Int, mode: AutoLevel) {}
    /** Host role: custom channel name (cleaned, max 32 characters); null/blank restores the
     *  sender's name. Remembered for its device. */
    fun setChannelName(id: Int, name: String?) {}
    /** Host role: channel back to defaults (fader 1, flat, dry, vocals kept, original key, auto
     *  buffer, pop & wind filter and feedback suppression on, auto level light, sender's name; the
     *  mute is left alone) and its device forgotten. */
    fun resetChannel(id: Int) {}
    /** Host role: forget a remembered device (see [Channel.deviceId], [rememberedDevices]). */
    fun forgetDevice(deviceId: String) {}
    /** Host role: remembered devices, most recently used first (max 64). */
    fun rememberedDevices(): List<RememberedDevice> = emptyList()
    /** Host role: remove channel [id] at once (its slot is freed). [seconds] > 0 also refuses its
     *  device for that long ([SessionState.cooldowns]); 0 lets it rejoin at once. */
    fun disconnectChannel(id: Int, seconds: Int) {}
    /** Host role: end the cooldown [cooldownId] early ("Allow back now"). */
    fun allowBack(cooldownId: Int) {}
    /** Host role: ban or unban a device ([Channel.deviceId] / [RememberedDevice.deviceId]); kept
     *  with the remembered devices. */
    fun setDeviceBanned(deviceId: String, banned: Boolean) {}
    /** Host role: measure the round-trip latency of microphone channel [id]: 5 s preparation,
     *  then ~9.5 s of test sounds; see [SessionState.latency]. Ignored while one runs. */
    fun measureLatency(id: Int) {}
    /** Host role: stop the running latency measurement ([SessionState.latency] becomes null). */
    fun cancelLatency() {}
    /** Host role: record what the speaker plays (48 kHz stereo AAC .m4a); see [SessionState.recording].
     *  Ignored while recording. Ends by itself when the host stops. */
    fun startRecording() {}
    /** Host role: end the current take and save the file. */
    fun stopRecording() {}
    /** Sender role: the name announced to main devices; null/blank restores the phone's name. */
    fun setSenderName(name: String?) {}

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

/** A channel's part in music ducking (kl::DuckRole): a microphone is a voice; a music channel with
 *  "Lower under voices" is lowered while a voice is heard. 0.8.8: the MC's microphone is [TALKOVER]
 *  (a voice that lowers every music channel), other music [MUSIC] (lowered only by the MC). A new
 *  native session starts at [NONE]. */
object DuckRole {
    const val NONE = 0
    const val VOICE = 1
    const val LOWERED = 2
    const val TALKOVER = 3
    const val MUSIC = 4
}
