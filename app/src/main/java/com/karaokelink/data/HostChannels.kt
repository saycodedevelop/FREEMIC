package com.karaokelink.data

import com.karaokelink.core.audio.PeerStats
import com.karaokelink.core.network.ChannelSync
import com.karaokelink.core.network.Hello
import com.karaokelink.core.network.HostSessions
import com.karaokelink.core.network.LinkCounters
import com.karaokelink.core.network.LinkMeter
import com.karaokelink.core.network.LinkQuality
import com.karaokelink.core.network.SharedState
import com.karaokelink.core.network.SyncMessage
import com.karaokelink.domain.AutoLevel
import com.karaokelink.domain.BufferMode
import com.karaokelink.domain.Channel
import com.karaokelink.domain.ChannelKind
import com.karaokelink.domain.DuckRole
import com.karaokelink.domain.RememberedDevice

/** The native mixer's per-channel controls by session id (NativeAudio on a device). */
internal interface ChannelMixer {
    fun gain(id: Int, gain: Float)
    fun muted(id: Int, muted: Boolean)
    fun eq(id: Int, bass: Float, treble: Float) {}
    fun reverb(id: Int, send: Float) {}
    fun echo(id: Int, send: Float) {}
    /** Music ducking role ([DuckRole]); a new native session starts at NONE. */
    fun duck(id: Int, role: Int) {}
    fun vocalRemoval(id: Int, enabled: Boolean) {}
    fun pitch(id: Int, semitones: Int) {}
    /** kl::BufferRequest ([BufferMode.request]). */
    fun bufferMode(id: Int, request: Int) {}
    /** Pop & wind filter (mono microphones; a new native session starts with it off). */
    fun popFilter(id: Int, enabled: Boolean) {}
    /** Feedback suppression (mono microphones; a new native session starts with it off). */
    fun feedback(id: Int, enabled: Boolean) {}
    /** Auto level, [AutoLevel.code] (mono microphones; a new native session starts at 0, off). */
    fun autoLevel(id: Int, mode: Int) {}
}

/**
 * Main-thread channel list for the host mixer UI. Holds each live session's controls (the native
 * mixer holds the applied values) and forgets them when the session ends, so a new session starts
 * at the defaults like the native slot reset: gain 1, unmuted, flat EQ, no reverb or echo, vocals kept,
 * original key, auto buffer (stable for music), pop & wind filter and feedback suppression on and
 * auto level light (microphones only), no custom name. When the session's sender identifies itself (HELLO, see
 * [HostSessions.Session.device]) the settings [memory] holds for that device are applied once (the
 * key change only to a music channel); every later change (not the mute) is remembered for it.
 * Mute, fader, bass/treble, reverb and echo are shared with senders that send `KL1 SET`
 * ([ChannelSync]): their requests are applied like changes made here, and [syncMessages] returns
 * the `KL1 STATE` messages for them.
 *
 * A banned device ([setBanned], kept in [memory]; docs/MIXER.md "Disconnect and ban") is held muted in
 * the native mixer (native mute = this device's mute or the ban), its SETs are confirmed but not
 * applied and its STATE says muted, so its phone shows "Muted by the main device".
 */
internal class HostChannels(
    private val mixer: ChannelMixer,
    private val memory: DeviceMemory = DeviceMemory(),
    /** Monotonic milliseconds, for the signal-quality window. */
    private val clock: () -> Long = { System.nanoTime() / 1_000_000 }
) {
    /** Fader/mute only (tests, older callers). */
    constructor(applyGain: (Int, Float) -> Unit, applyMuted: (Int, Boolean) -> Unit) : this(object : ChannelMixer {
        override fun gain(id: Int, gain: Float) = applyGain(id, gain)
        override fun muted(id: Int, muted: Boolean) = applyMuted(id, muted)
    })
    private data class Controls(
        val gain: Float = 1f, val muted: Boolean = false, val bass: Float = 0f, val treble: Float = 0f,
        val reverb: Float = 0f, val echo: Float = 0f, val vocalRemoval: Boolean = false, val device: String? = null,
        val customName: String? = null, val pitch: Int = 0,
        /** Microphone of a device that has a remembered key change as a music sender: kept. */
        val savedPitch: Int = 0,
        val bufferMode: BufferMode = BufferMode.AUTO,
        /** Remembered buffer modes of the device as a microphone / as music (the other kind's is kept). */
        val savedBufferMic: BufferMode = BufferMode.AUTO,
        val savedBufferMusic: BufferMode = BufferMode.AUTO,
        /** Pop & wind filter: the live microphone's setting, or (music) the device's remembered
         *  microphone setting, kept so a music session never overwrites it. */
        val popFilter: Boolean = true,
        /** Feedback suppression and auto level: like [popFilter], microphone settings only. */
        val feedback: Boolean = true,
        val autoLevel: AutoLevel = AutoLevel.LIGHT,
        /** The device is banned (as applied to the native mute). */
        val banned: Boolean = false,
        /** "Lower under voices": the live music channel's setting, or (microphone) the device's
         *  remembered music setting, kept so a microphone session never overwrites it. */
        val duck: Boolean = false,
        /** The MC's microphone (0.8.8): the live microphone's setting, or (music) the device's
         *  remembered microphone setting. */
        val talkover: Boolean = false
    )
    private val controls = mutableMapOf<Int, Controls>()
    /** Shared settings per live session (KL1 STATE / SET). */
    private val syncs = mutableMapOf<Int, ChannelSync>()
    /** Dropouts per live session over the last 10 s (0.8.4 signal light). */
    private val meters = mutableMapOf<Int, LinkMeter>()
    private var sessions = emptyMap<Int, HostSessions.Session>()
    var channels: List<Channel> = emptyList()
        private set
    val remembered: List<RememberedDevice> get() = memory.devices

    /** Rebuilds the list from the live sessions. [stats] null keeps the previous level/buffer. */
    fun update(sessions: List<HostSessions.Session>, stats: List<PeerStats>?): List<Channel> {
        val live = sessions.map { it.id }.toSet()
        controls.keys.retainAll(live)
        syncs.keys.retainAll(live)
        meters.keys.retainAll(live)
        this.sessions = sessions.associateBy { it.id }
        // A new session: the native slot follows the Low latency switch; auto music is stable.
        for (session in sessions) if (session.id !in controls) {
            controls[session.id] = Controls()
            syncs[session.id] = ChannelSync()
            mixer.bufferMode(session.id, BufferMode.AUTO.request(session.kind))
            val mic = session.kind == ChannelKind.MIC
            mixer.popFilter(session.id, mic)
            if (mic) { mixer.feedback(session.id, true); mixer.autoLevel(session.id, AutoLevel.LIGHT.code) }
            mixer.duck(session.id, if (mic) DuckRole.VOICE else DuckRole.MUSIC)
        }
        for (session in sessions) identify(session)
        for (session in sessions) applyBan(session.id)
        val previous = channels.associateBy { it.id }
        val measured = stats?.associateBy { it.id }
        val time = if (measured != null) clock() else 0L
        channels = sessions.map { session ->
            val old = previous[session.id]
            val stat = measured?.get(session.id)
            channel(session, controls[session.id] ?: Controls(),
                feedbackActive = if (measured != null) stat?.feedbackNotches ?: 0 else old?.feedbackActive ?: 0).copy(
                level = if (measured != null) (stat?.level ?: 0f).coerceIn(0f, 1f) else old?.level ?: 0f,
                bufferMs = if (measured != null) stat?.bufferMs ?: 0 else old?.bufferMs ?: 0,
                opus = if (measured != null) stat?.format == 2 || stat?.format == 3 else old?.opus ?: false,
                // 0.9.1: audio arrives, but not encrypted (an older sender app).
                plainAudio = if (measured != null) stat != null && stat.format != 0 && !stat.encrypted else old?.plainAudio ?: false,
                signal = old?.signal ?: LinkQuality.GOOD, signalCause = old?.signalCause, link = old?.link ?: com.karaokelink.core.network.LinkStats()).let { channel ->
                    // Signal light and its cause (0.8.4 / 0.8.5): the last 10 s of this session.
                    if (stat == null) channel
                    else meters.getOrPut(session.id) { LinkMeter() }.observe(
                        LinkCounters(stat.missing, stat.lost, stat.recovered, stat.late, session.paused), session.rssi, time)
                        .let { channel.copy(signal = it.quality, signalCause = it.cause, link = it.stats) }
                }
        }
        return channels
    }
    /** [feedbackActive]: the native notch count; shown only while the microphone's suppressor is on. */
    private fun channel(session: HostSessions.Session, c: Controls, sync: ChannelSync? = syncs[session.id],
                        feedbackActive: Int = 0): Channel {
        val mic = session.kind == ChannelKind.MIC
        return Channel(
            id = session.id, kind = session.kind, address = session.address,
            gain = c.gain, muted = c.muted, mutedBySender = c.muted && sync?.mutedBySender == true,
            synced = sync?.synced == true, stereo = session.stereo,
            name = c.customName ?: session.name ?: "", customName = c.customName != null,
            deviceId = c.device ?: "", bass = c.bass, treble = c.treble, reverb = c.reverb, echo = if (mic) c.echo else 0f,
            vocalRemoval = session.stereo && c.vocalRemoval, pitch = if (session.kind == ChannelKind.MUSIC) c.pitch else 0,
            bufferMode = c.bufferMode, popFilter = mic && c.popFilter, feedback = mic && c.feedback,
            feedbackActive = if (mic && c.feedback) feedbackActive.coerceIn(0, 8) else 0,
            autoLevel = if (mic) c.autoLevel else AutoLevel.OFF, banned = c.banned, duck = !mic && c.duck,
            talkover = mic && c.talkover)
    }
    /** Holds a banned device's channel muted natively (and releases it on unban). True when it changed. */
    private fun applyBan(id: Int): Boolean {
        val c = controls[id] ?: return false
        val banned = c.device?.let(memory::isBanned) == true
        if (banned == c.banned) return false
        controls[id] = c.copy(banned = banned)
        mixer.muted(id, c.muted || banned)
        return true
    }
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
            // Echo is for voices: a music session keeps the remembered value but plays none.
            mixer.echo(session.id, if (session.kind == ChannelKind.MUSIC) 0f else saved.echo)
            mixer.vocalRemoval(session.id, saved.vocalRemoval)
            val music = session.kind == ChannelKind.MUSIC
            if (music) mixer.pitch(session.id, saved.pitch)
            // Remembered per kind: a phone set to Stable for music stays a low-latency microphone.
            val buffer = saved.bufferMode(session.kind)
            mixer.bufferMode(session.id, buffer.request(session.kind))
            if (!music) {
                mixer.popFilter(session.id, saved.popFilter)
                mixer.feedback(session.id, saved.feedback)
                mixer.autoLevel(session.id, saved.autoLevel.code)
                if (saved.talkover) mixer.duck(session.id, DuckRole.TALKOVER)
            } else if (saved.duck) mixer.duck(session.id, DuckRole.LOWERED)
            current.copy(device = device, customName = saved.name, gain = saved.gain, bass = saved.bass,
                treble = saved.treble, reverb = saved.reverb, echo = saved.echo, vocalRemoval = saved.vocalRemoval,
                pitch = if (music) saved.pitch else 0, savedPitch = saved.pitch, bufferMode = buffer,
                savedBufferMic = saved.bufferModeMic, savedBufferMusic = saved.bufferModeMusic, popFilter = saved.popFilter,
                feedback = saved.feedback, autoLevel = saved.autoLevel, duck = saved.duck, talkover = saved.talkover)
        }
    }
    /** Applies [change] to a live session's controls, refreshes the list and remembers the
     *  device's settings (when [remember]). False (nothing changed) for an unknown id. */
    private fun change(id: Int, remember: Boolean = true, change: (Controls) -> Controls): Boolean {
        val session = sessions[id] ?: return false
        if (channels.none { it.id == id }) return false
        val updated = change(controls[id] ?: Controls())
        controls[id] = updated
        channels = channels.map {
            if (it.id == id) channel(session, updated, feedbackActive = it.feedbackActive).copy(level = it.level, bufferMs = it.bufferMs, opus = it.opus, signal = it.signal,
                signalCause = it.signalCause, link = it.link) else it
        }
        val device = updated.device
        val music = session.kind == ChannelKind.MUSIC
        val pitch = if (music) updated.pitch else updated.savedPitch
        if (remember && device != null) memory.remember(RememberedDevice(device, updated.customName, updated.gain,
            updated.bass, updated.treble, updated.reverb, updated.vocalRemoval, pitch,
            bufferModeMic = if (music) updated.savedBufferMic else updated.bufferMode,
            bufferModeMusic = if (music) updated.bufferMode else updated.savedBufferMusic,
            popFilter = updated.popFilter, feedback = updated.feedback, autoLevel = updated.autoLevel, banned = memory.isBanned(device),
            echo = updated.echo, duck = updated.duck, talkover = updated.talkover))
        return true
    }
    /** Returns false (and changes nothing) for an unknown session or a non-finite gain. */
    fun setGain(id: Int, gain: Float): Boolean {
        if (!gain.isFinite() || channels.none { it.id == id }) return false
        val value = gain.coerceIn(0f, 2f)
        mixer.gain(id, value)
        return change(id) { it.copy(gain = value) }
    }
    /** The main device's mute button (a sharing sender follows through [syncMessages]). */
    fun setMuted(id: Int, muted: Boolean): Boolean {
        if (channels.none { it.id == id }) return false
        mixer.muted(id, muted || controls[id]?.banned == true)
        syncs[id]?.hostMuted()
        return change(id, remember = false) { it.copy(muted = muted) }
    }
    /** A sender's `KL1 SET` for its own channel, applied like a change made here (and
     *  remembered for its device). True when the channel list changed. */
    fun request(set: SyncMessage.Set): Boolean {
        val sync = syncs[set.session] ?: return false
        val wasSynced = sync.synced
        // Banned: confirmed (so the phone stops repeating it) but never applied.
        if (controls[set.session]?.banned == true) { sync.acknowledge(set.id); return change(set.session, remember = false) { it } }
        val c = sync.receive(set.id, set.changes) ?: return !wasSynced && change(set.session, remember = false) { it }
        val current = controls[set.session] ?: Controls()
        c.muted?.let { muted -> mixer.muted(set.session, muted || current.banned); change(set.session, remember = false) { it.copy(muted = muted) } }
        c.gain?.let { setGain(set.session, it) }
        if (c.bass != null || c.treble != null) setEq(set.session, c.bass ?: current.bass, c.treble ?: current.treble)
        c.reverb?.let { setReverb(set.session, it) }
        c.echo?.let { setEcho(set.session, it) }
        return change(set.session, remember = false) { it }
    }
    /** The KL1 STATE messages due now (session id, message): on a change, at most every 100 ms,
     *  and a snapshot every 3 s, for senders that take part. */
    fun syncMessages(now: Long): List<Pair<Int, String>> = syncs.mapNotNull { (id, sync) ->
        val c = controls[id] ?: return@mapNotNull null
        sync.outgoing(id, c.shared(), now)?.let { id to it }
    }
    /** A STATE change is held back by the 100 ms limit. */
    fun syncWaiting(): Boolean = syncs.any { (id, sync) ->
        val c = controls[id]; c != null && sync.waiting(c.shared())
    }
    /** What a sender is told: a banned device is muted (its audio is never played). */
    private fun Controls.shared() = SharedState(muted || banned, gain, bass, treble, reverb, echo)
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
    /** Microphones only (echo is for voices); false for music channels and unknown sessions. */
    fun setEcho(id: Int, send: Float): Boolean {
        if (!send.isFinite() || channels.none { it.id == id && it.kind == ChannelKind.MIC }) return false
        val value = send.coerceIn(0f, 1f)
        mixer.echo(id, value)
        return change(id) { it.copy(echo = value) }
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
    /** Buffer mode of a microphone or music channel, remembered for the device as that kind only;
     *  false for an unknown session. */
    fun setBufferMode(id: Int, mode: BufferMode): Boolean {
        val channel = channels.find { it.id == id } ?: return false
        mixer.bufferMode(id, mode.request(channel.kind))
        return change(id) { it.copy(bufferMode = mode) }
    }
    /** Pop & wind filter of a microphone, remembered for its device; false for music channels
     *  and unknown sessions. */
    fun setPopFilter(id: Int, enabled: Boolean): Boolean {
        val channel = channels.find { it.id == id } ?: return false
        if (channel.kind != ChannelKind.MIC) return false
        mixer.popFilter(id, enabled)
        return change(id) { it.copy(popFilter = enabled) }
    }
    /** "Lower under voices" of a music channel, remembered for its device; false for microphones
     *  and unknown sessions. */
    fun setDuck(id: Int, enabled: Boolean): Boolean {
        val channel = channels.find { it.id == id } ?: return false
        if (channel.kind != ChannelKind.MUSIC) return false
        mixer.duck(id, if (enabled) DuckRole.LOWERED else DuckRole.MUSIC)
        return change(id) { it.copy(duck = enabled) }
    }
    /** The MC's microphone (talk-over, 0.8.8), remembered for its device; false for music channels
     *  and unknown sessions. */
    fun setTalkover(id: Int, enabled: Boolean): Boolean {
        val channel = channels.find { it.id == id } ?: return false
        if (channel.kind != ChannelKind.MIC) return false
        mixer.duck(id, if (enabled) DuckRole.TALKOVER else DuckRole.VOICE)
        return change(id) { it.copy(talkover = enabled) }
    }
    /** Feedback suppression of a microphone, remembered for its device; false for music channels
     *  and unknown sessions. */
    fun setFeedback(id: Int, enabled: Boolean): Boolean {
        val channel = channels.find { it.id == id } ?: return false
        if (channel.kind != ChannelKind.MIC) return false
        mixer.feedback(id, enabled)
        return change(id) { it.copy(feedback = enabled) }
    }
    /** Auto level of a microphone, remembered for its device; false for music channels and
     *  unknown sessions. */
    fun setAutoLevel(id: Int, mode: AutoLevel): Boolean {
        val channel = channels.find { it.id == id } ?: return false
        if (channel.kind != ChannelKind.MIC) return false
        mixer.autoLevel(id, mode.code)
        return change(id) { it.copy(autoLevel = mode) }
    }
    /** Custom name (cleaned, max 32 characters); null/blank: the sender's name again. */
    fun setName(id: Int, name: String?): Boolean = change(id) { it.copy(customName = name?.let(Hello::cleanName)) }
    /** Defaults again (the mute is kept) and the device forgotten. */
    fun reset(id: Int): Boolean {
        if (channels.none { it.id == id }) return false
        mixer.gain(id, 1f); mixer.eq(id, 0f, 0f); mixer.reverb(id, 0f); mixer.echo(id, 0f); mixer.vocalRemoval(id, false)
        val kind = channels.find { it.id == id }?.kind
        if (kind == ChannelKind.MUSIC) mixer.pitch(id, 0)
        if (kind != null) mixer.bufferMode(id, BufferMode.AUTO.request(kind))
        if (kind == ChannelKind.MIC) {
            mixer.popFilter(id, true); mixer.feedback(id, true); mixer.autoLevel(id, AutoLevel.LIGHT.code)
        }
        if (kind != null) mixer.duck(id, if (kind == ChannelKind.MUSIC) DuckRole.MUSIC else DuckRole.VOICE)
        val result = change(id, remember = false) { Controls(muted = it.muted, device = it.device, banned = it.banned) }
        // The settings are forgotten, a ban is not.
        controls[id]?.device?.let { device -> val banned = memory.isBanned(device); memory.forget(device); if (banned) memory.setBanned(device, true) }
        return result
    }
    /** Forgets [device]'s settings and lifts its ban. */
    fun forget(device: String): Boolean = memory.forget(device).also { if (it) refreshBans() }
    /** Bans or unbans [device] (remembered; live channels of it follow at once). True when it changed. */
    fun setBanned(device: String, banned: Boolean): Boolean {
        if (!memory.setBanned(device, banned)) return false
        refreshBans()
        return true
    }
    /** Re-applies the bans to the live channels and refreshes the list. */
    private fun refreshBans() {
        for (id in controls.keys.toList()) if (applyBan(id)) change(id, remember = false) { it }
    }
    /** Writes remembered settings changed since the last call. */
    fun flush() = memory.flush()
    fun clear() { controls.clear(); syncs.clear(); meters.clear(); sessions = emptyMap(); channels = emptyList(); memory.flush() }
}
