package com.karaokelink.data

import com.karaokelink.core.audio.PeerStats
import com.karaokelink.core.network.HostSessions
import com.karaokelink.domain.Channel

/**
 * Main-thread channel list for the host mixer UI. Remembers each live session's fader and
 * mute (the native mixer holds the applied values) and forgets them when the session ends,
 * so a new session always starts at gain 1, unmuted, like the native slot reset.
 */
internal class HostChannels(
    private val applyGain: (Int, Float) -> Unit,
    private val applyMuted: (Int, Boolean) -> Unit
) {
    private data class Controls(val gain: Float = 1f, val muted: Boolean = false)
    private val controls = mutableMapOf<Int, Controls>()
    var channels: List<Channel> = emptyList()
        private set

    /** Rebuilds the list from the live sessions. [stats] null keeps the previous level/buffer. */
    fun update(sessions: List<HostSessions.Session>, stats: List<PeerStats>?): List<Channel> {
        val live = sessions.map { it.id }.toSet()
        controls.keys.retainAll(live)
        val previous = channels.associateBy { it.id }
        val measured = stats?.associateBy { it.id }
        channels = sessions.map { session ->
            val control = controls[session.id] ?: Controls()
            val old = previous[session.id]
            val stat = measured?.get(session.id)
            Channel(
                id = session.id, kind = session.kind, address = session.address,
                level = if (measured != null) (stat?.level ?: 0f).coerceIn(0f, 1f) else old?.level ?: 0f,
                bufferMs = if (measured != null) stat?.bufferMs ?: 0 else old?.bufferMs ?: 0,
                gain = control.gain, muted = control.muted, stereo = session.stereo
            )
        }
        return channels
    }
    /** Returns false (and changes nothing) for an unknown session or a non-finite gain. */
    fun setGain(id: Int, gain: Float): Boolean {
        if (!gain.isFinite() || channels.none { it.id == id }) return false
        val value = gain.coerceIn(0f, 2f)
        controls[id] = (controls[id] ?: Controls()).copy(gain = value)
        applyGain(id, value)
        channels = channels.map { if (it.id == id) it.copy(gain = value) else it }
        return true
    }
    fun setMuted(id: Int, muted: Boolean): Boolean {
        if (channels.none { it.id == id }) return false
        controls[id] = (controls[id] ?: Controls()).copy(muted = muted)
        applyMuted(id, muted)
        channels = channels.map { if (it.id == id) it.copy(muted = muted) else it }
        return true
    }
    fun clear() { controls.clear(); channels = emptyList() }
}
