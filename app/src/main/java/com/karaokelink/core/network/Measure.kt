package com.karaokelink.core.network

/**
 * `KL1 MEASURE <session-id> ON|OFF` (docs/PROTOCOL.md): the main device asks a sender to send
 * its raw microphone (no gain, gate, EQ or effects) while it measures that channel's latency.
 * Host -> sender, to the sender's control address and port; no reply. Older senders ignore it
 * (unknown word) and are still measurable.
 */
object MeasureMessage {
    const val SAFETY_TIMEOUT_MS = 20_000L
    fun of(session: Int, on: Boolean) = "KL1 MEASURE $session ${if (on) "ON" else "OFF"}"
    /** true = ON, false = OFF, null = not a valid MEASURE for [session]. */
    fun parse(parts: List<String>, session: Int): Boolean? {
        if (parts.size != 4 || parts[0] != "KL1" || parts[1] != "MEASURE" || session == 0) return null
        if (parts[2].toIntOrNull() != session) return null
        return when (parts[3]) { "ON" -> true; "OFF" -> false; else -> null }
    }
}

/**
 * Main device: when to send MEASURE for the running measurement. ON at once and every
 * [RESEND_TICKS] ticks (500 ms each) while it runs; OFF on [OFF_TICKS] consecutive ticks once
 * it ended (UDP may drop one). [send] gets (session id, on).
 */
internal class MeasureSignal(private val send: (Int, Boolean) -> Unit) {
    companion object { const val RESEND_TICKS = 4; const val OFF_TICKS = 2 }
    private var session = 0
    private var ticks = 0
    private var offLeft = 0
    private var offSession = 0
    /** A measurement of [id] started. */
    fun start(id: Int) {
        if (session != 0 && session != id) stop()
        session = id; ticks = 0; send(id, true)
    }
    /** The measurement ended (done, failed, cancelled). */
    fun stop() {
        if (session == 0) return
        offSession = session; session = 0; offLeft = OFF_TICKS
    }
    /** Every 500 ms tick; [running] = the native probe is preparing/measuring/analysing. */
    fun tick(running: Boolean) {
        if (session != 0) {
            if (!running) stop()
            else if (++ticks % RESEND_TICKS == 0) send(session, true)
        }
        if (offLeft > 0) { send(offSession, false); offLeft-- }
    }
    fun clear() { session = 0; offLeft = 0; offSession = 0; ticks = 0 }
    val active get() = session != 0
}

/** Sender: MEASURE state with the 20 s safety timeout (a lost OFF never leaves the mic raw). */
internal class SenderMeasure(private val apply: (Boolean) -> Unit) {
    var on = false
        private set
    private var since = 0L
    /** A control message from the chosen host; true when it was a MEASURE for [session]. */
    fun receive(parts: List<String>, session: Int, now: Long): Boolean {
        val value = MeasureMessage.parse(parts, session) ?: return false
        if (value) since = now
        set(value)
        return true
    }
    /** Every tick: ends the bypass 20 s after the last ON. */
    fun tick(now: Long) { if (on && now - since > MeasureMessage.SAFETY_TIMEOUT_MS) set(false) }
    /** Disconnect or reset. */
    fun reset() = set(false)
    private fun set(value: Boolean) { if (value != on) { on = value; apply(value) } }
}
