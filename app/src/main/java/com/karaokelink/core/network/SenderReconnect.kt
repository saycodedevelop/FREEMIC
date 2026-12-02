package com.karaokelink.core.network

/**
 * Sender (0.8.4): the live session stopped answering (no PONG for [HostSessions.TIMEOUT_MS], e.g.
 * the Wi-Fi dropped or the phone walked out of range). Instead of giving up, the phone keeps its
 * service, main device and mute, and asks the same main device again (CONNECT every 500 ms with
 * one nonce, so a lost ACCEPT is answered with the same session) for up to [LIMIT_MS]. The main
 * device restores the channel's settings from the HELLO that follows (device memory); the old
 * session gets a BYE in case the main device still holds it. Main thread only; pure, unit tested.
 */
internal class SenderReconnect {
    companion object {
        /** How long the phone keeps trying before it reports "no answer". */
        const val LIMIT_MS = 120_000L
    }
    private var until: Long? = null
    /** The session that dropped (0: none). */
    var stale = 0
        private set
    /** The dropped music session was stereo: ask for stereo again, without the mono fallback. */
    var stereo = false
        private set
    /** Between a dropped session and a new ACCEPT (or giving up). */
    val active get() = until != null

    fun start(now: Long, session: Int, stereo: Boolean) {
        until = now + LIMIT_MS; stale = session; this.stereo = stereo
    }
    /** True once [LIMIT_MS] passed without a new session: give up. */
    fun expired(now: Long) = until?.let { now >= it } ?: false
    /** A new session [id] was accepted: ends reconnecting; returns the old session to say BYE to (0: none). */
    fun accepted(id: Int): Int {
        val old = if (stale != id) stale else 0
        reset()
        return old
    }
    fun reset() { until = null; stale = 0; stereo = false }
}
