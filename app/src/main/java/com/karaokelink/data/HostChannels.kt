package com.karaokelink.data

import com.karaokelink.core.audio.PeerStats
import com.karaokelink.core.network.Hello
import com.karaokelink.core.network.HostSessions
import com.karaokelink.domain.Channel
import com.karaokelink.domain.ChannelKind
import com.karaokelink.domain.RememberedDevice

/** The native mixer's per-channel controls by session id (NativeAudio on a device). */
internal interface ChannelMixer {
    fun gain(id: Int, gain: Float)
    fun muted(id: Int, muted: Boolean)
    fun eq(id: Int, bass: Float, treble: Float) {}
    fun reverb(id: Int, send: Float) {}
    fun vocalRemoval(id: Int, enabled: Boolean) {}
    fun pitch(id: Int, semitones: Int) {}
}

/**
 * Main-thread channel list for the host mixer UI. Holds each live session's controls (the native
 * mixer holds the applied values) and forgets them when the session ends, so a new session starts
 * at the defaults like the native slot reset: gain 1, unmuted, flat EQ, no reverb, vocals kept,
 * original key, no custom name. When the session's sender identifies itself (HELLO, see
 * [HostSessions.Session.device]) the settings [memory] holds for that device are applied once (the
 * key change only to a music channel); every later change (not the mute) is remembered for it.
 */
internal class HostChannels(
    private val mixer: ChannelMixer,
    private val memory: DeviceMemory = DeviceMemory()
) {
    /** Fader/mute only (tests, older callers). */
    constructor(applyGain: (Int, Float) -> Unit, applyMuted: (Int, Boolean) -> Unit) : this(object : ChannelMixer {
        override fun gain(id: Int, gain: Float) = applyGain(id, gain)
        override fun muted(id: Int, muted: Boolean) = applyMuted(id, muted)
    })
    private data class Controls(
        val gain: Float = 1f, val muted: Boolean = false, val bass: Float = 0f, val treble: Float = 0f,
        val reverb: Float = 0f, val vocalRemoval: Boolean = false, val device: String? = null,
        val customName: String? = null, val pitch: Int = 0,
        /** Microphone of a device that has a remembered key change as a music sender: kept. */
        val savedPitch: Int = 0
    )
    private val controls = mutableMapOf<Int, Controls>()
    private var sessions = emptyMap<Int, HostSessions.Session>()
    var channels: List<Channel> = emptyList()
        private set
    val remembered: List<RememberedDevice> get() = memory.devices

    /** Rebuilds the list from the live sessions. [stats] null keeps the previous level/buffer. */
    fun update(sessions: List<HostSessions.Session>, stats: List<PeerStats>?): List<Channel> {
        val live = sessions.map { it.id }.toSet()
        controls.keys.retainAll(live)
        this.sessions = sessions.associateBy { it.id }
        for (session in sessions) identify(session)
        val previous = channels.associateBy { it.id }
        val measured = stats?.associateBy { it.id }
        channels = sessions.map { session ->
            val old = previous[session.id]
            val stat = measured?.get(session.id)
            channel(session, controls[session.id] ?: Controls()).copy(
                level = if (measured != null) (stat?.level ?: 0f).coerceIn(0f, 1f) else old?.level ?: 0f,
                bufferMs = if (measured != null) stat?.bufferMs ?: 0 else old?.bufferMs ?: 0)
        }
        return channels
    }
    private fun channel(session: HostSessions.Session, c: Controls) = Channel(
        id = session.id, kind = session.kind, address = session.address,
        gain = c.gain, muted = c.muted, stereo = session.stereo,
        name = c.customName ?: session.name ?: "", customName = c.customName != null,
        deviceId = c.device ?: "", bass = c.bass, treble = c.treble, reverb = c.reverb,
        vocalRemoval = session.stereo && c.vocalRemoval, pitch = if (session.kind == ChannelKind.MUSIC) c.pitch else 0)
    /** First HELLO of a session: remember its device and apply that device's settings. */
    private fun identify(session: HostSessions.Session) {
        val device = session.device ?: return
        val current = controls[session.id] ?: Controls()
        if (current.device != null) return
        val saved = memory.get(device)
        controls[session.id] = if (saved == null) current.copy(device = device) else {
            memory.touch(device)
            mixer.gain(session.id, saved.gain)
            mixer.eq(session.id, saved.bass, saved.treble)
            mixer.reverb(session.id, saved.reverb)
            mixer.vocalRemoval(session.id, saved.vocalRemoval)
            val music = session.kind == ChannelKind.MUSIC
            if (music) mixer.pitch(session.id, saved.pitch)
            current.copy(device = device, customName = saved.name, gain = saved.gain, bass = saved.bass,
                treble = saved.treble, reverb = saved.reverb, vocalRemoval = saved.vocalRemoval,
                pitch = if (music) saved.pitch else 0, savedPitch = saved.pitch)
        }
    }
    /** Applies [change] to a live session's controls, refreshes the list and remembers the
     *  device's settings (when [remember]). False (nothing changed) for an unknown id. */
    private fun change(id: Int, remember: Boolean = true, change: (Controls) -> Controls): Boolean {
        val session = sessions[id] ?: return false
        if (channels.none { it.id == id }) return false
        val updated = change(controls[id] ?: Controls())
        controls[id] = updated
        channels = channels.map { if (it.id == id) channel(session, updated).copy(level = it.level, bufferMs = it.bufferMs) else it }
        val device = updated.device
        val pitch = if (session.kind == ChannelKind.MUSIC) updated.pitch else updated.savedPitch
        if (remember && device != null) memory.remember(RememberedDevice(device, updated.customName, updated.gain,
            updated.bass, updated.treble, updated.reverb, updated.vocalRemoval, pitch))
        return true
    }
    /** Returns false (and changes nothing) for an unknown session or a non-finite gain. */
    fun setGain(id: Int, gain: Float): Boolean {
        if (!gain.isFinite() || channels.none { it.id == id }) return false
        val value = gain.coerceIn(0f, 2f)
        mixer.gain(id, value)
        return change(id) { it.copy(gain = value) }
    }
    fun setMuted(id: Int, muted: Boolean): Boolean {
        if (channels.none { it.id == id }) return false
        mixer.muted(id, muted)
        return change(id, remember = false) { it.copy(muted = muted) }
    }
    fun setEq(id: Int, bass: Float, treble: Float): Boolean {
        if (!bass.isFinite() || !treble.isFinite() || channels.none { it.id == id }) return false
        val b = bass.coerceIn(-12f, 12f); val t = treble.coerceIn(-12f, 12f)
        mixer.eq(id, b, t)
        return change(id) { it.copy(bass = b, treble = t) }
    }
    fun setReverb(id: Int, send: Float): Boolean {
        if (!send.isFinite() || channels.none { it.id == id }) return false
        val value = send.coerceIn(0f, 1f)
        mixer.reverb(id, value)
        return change(id) { it.copy(reverb = value) }
    }
    /** Stereo channels only (false for mono ones, unless disabling). */
    fun setVocalRemoval(id: Int, enabled: Boolean): Boolean {
        val channel = channels.find { it.id == id } ?: return false
        if (enabled && !channel.stereo) return false
        mixer.vocalRemoval(id, enabled)
        return change(id) { it.copy(vocalRemoval = enabled) }
    }
    /** Key change of a music channel, clamped to -6..6. False for microphones (unless 0) and
     *  unknown sessions. */
    fun setPitch(id: Int, semitones: Int): Boolean {
        val channel = channels.find { it.id == id } ?: return false
        val value = semitones.coerceIn(-6, 6)
        if (channel.kind != ChannelKind.MUSIC) return value == 0
        mixer.pitch(id, value)
        return change(id) { it.copy(pitch = value) }
    }
    /** Custom name (cleaned, max 32 characters); null/blank: the sender's name again. */
    fun setName(id: Int, name: String?): Boolean = change(id) { it.copy(customName = name?.let(Hello::cleanName)) }
    /** Defaults again (the mute is kept) and the device forgotten. */
    fun reset(id: Int): Boolean {
        if (channels.none { it.id == id }) return false
        mixer.gain(id, 1f); mixer.eq(id, 0f, 0f); mixer.reverb(id, 0f); mixer.vocalRemoval(id, false)
        if (channels.find { it.id == id }?.kind == ChannelKind.MUSIC) mixer.pitch(id, 0)
        val result = change(id, remember = false) { Controls(muted = it.muted, device = it.device) }
        controls[id]?.device?.let(memory::forget)
        return result
    }
    fun forget(device: String): Boolean = memory.forget(device)
    /** Writes remembered settings changed since the last call. */
    fun flush() = memory.flush()
    fun clear() { controls.clear(); sessions = emptyMap(); channels = emptyList(); memory.flush() }
}
