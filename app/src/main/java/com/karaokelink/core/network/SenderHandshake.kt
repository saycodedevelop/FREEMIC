package com.karaokelink.core.network

import com.karaokelink.domain.ChannelKind

/**
 * Sender side of CONNECT/ACCEPT (docs/PROTOCOL.md), including the stereo negotiation for
 * music senders. Main thread only; pure, so it is unit-tested against old and new hosts.
 *
 * A music sender first asks for stereo with `KL1 CONNECT <nonce> MUSIC STEREO` (a 0.6+ host
 * replies `KL1 ACCEPT <nonce> <id> STEREO`). A 0.5.0 host ignores that 5-part message, so after
 * [STEREO_WAIT_MS] the sender switches to a fresh nonce and the 0.5.0 `KL1 CONNECT <nonce> MUSIC`
 * and sends mono. A microphone always sends the 0.4 `KL1 CONNECT <nonce>`.
 *
 * [stereoOnly] (0.8.4 reconnect): the main device already answered STEREO in the session that
 * dropped, so a music sender keeps asking for stereo however long the Wi-Fi takes to come back.
 */
internal class SenderHandshake(
    val kind: ChannelKind,
    private val started: Long,
    private val stereoOnly: Boolean = false,
    private val newNonce: () -> String
) {
    companion object {
        /** Three stereo attempts (CONNECT retries every 500 ms) before falling back to mono. */
        const val STEREO_WAIT_MS = 1500L
    }
    data class Accept(val id: Int, val stereo: Boolean)
    private val stereoNonce: String? = if (kind == ChannelKind.MUSIC) newNonce() else null
    private var monoNonce: String? = if (kind == ChannelKind.MUSIC) null else newNonce()
    /** True once a music sender gave up on stereo and asks the 0.5.0 way. */
    val fellBack: Boolean get() = kind == ChannelKind.MUSIC && monoNonce != null

    /** The CONNECT to send at [time]; a music sender switches to mono after [STEREO_WAIT_MS]. */
    fun message(time: Long): String {
        if (monoNonce == null && !stereoOnly && time - started >= STEREO_WAIT_MS) monoNonce = newNonce()
        val mono = monoNonce
        return if (mono != null) HostSessions.connectMessage(mono, kind)
            else HostSessions.connectMessage(stereoNonce!!, kind, stereo = true)
    }

    /** One of this connection's nonces (for FULL). */
    fun owns(nonce: String) = nonce == stereoNonce || nonce == monoNonce

    /**
     * Parses `KL1 ACCEPT <nonce> <id> [STEREO]`. Stereo only when the stereo request is answered
     * with STEREO; a 4-part answer is always mono. Null when it is not for this connection.
     */
    fun accept(parts: List<String>): Accept? {
        if (parts.size !in 4..5 || parts[0] != "KL1" || parts[1] != "ACCEPT") return null
        val id = parts[3].toIntOrNull()?.takeIf { it > 0 } ?: return null
        return when {
            parts.size == 4 && owns(parts[2]) -> Accept(id, false)
            parts.size == 5 && parts[2] == stereoNonce && parts[4] == "STEREO" -> Accept(id, true)
            else -> null
        }
    }
}
