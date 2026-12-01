package com.karaokelink.core.network

/**
 * Sender (0.8+): the main device disconnected this phone (docs/PROTOCOL.md "KICK and cooldowns").
 * `KL1 KICK <session> <seconds>` ends a live session; `KL1 FULL <nonce> BLOCKED <seconds>` refuses
 * a CONNECT during a cooldown. The phone counts down, probes with one CONNECT every [PROBE_MS]
 * (an "Allow back now" on the main device accepts it early) and reconnects by itself at 0.
 * Main thread only; pure, so it is unit tested.
 */
internal class SenderRejoin {
    enum class Step {
        /** Nothing to do this tick. */
        WAIT,
        /** Send one CONNECT (fresh nonce) to see whether the main device lets this phone back. */
        PROBE,
        /** The countdown ended: connect again normally. */
        REJOIN
    }
    companion object {
        const val PROBE_MS = 2000L
        private fun seconds(text: String) =
            text.takeIf { it.length in 1..4 && it.all(Char::isDigit) }?.toIntOrNull()?.takeIf { it in 0..HostSessions.MAX_BLOCK_SECONDS }

        /** `KL1 KICK <session> <seconds>` for this phone's live [session]: the seconds, else null. */
        fun parseKick(parts: List<String>, session: Int): Int? {
            if (parts.size != 4 || parts[0] != "KL1" || parts[1] != "KICK" || session == 0) return null
            if (parts[2].toIntOrNull() != session) return null
            return seconds(parts[3])
        }
        /** `KL1 FULL <nonce> BLOCKED <seconds>` for one of this phone's pending nonces: the seconds,
         *  else null (a plain 3-part FULL means all slots are taken). */
        fun parseBlocked(parts: List<String>, owns: (String) -> Boolean): Int? {
            if (parts.size != 5 || parts[0] != "KL1" || parts[1] != "FULL" || parts[3] != "BLOCKED" || !owns(parts[2])) return null
            return seconds(parts[4])
        }
    }
    private var until: Long? = null
    private var lastProbe = 0L
    /** Counting down (between a KICK / refused CONNECT and the reconnect). */
    val waiting get() = until != null

    /** Starts (or refreshes) the countdown: [seconds] from [now]. */
    fun start(now: Long, seconds: Int) {
        until = now + seconds * 1000L
        lastProbe = now
    }
    /** Whole seconds left, rounded up (0 once it ended or when not waiting). */
    fun secondsLeft(now: Long): Int = until?.let { ((it - now + 999) / 1000).toInt().coerceAtLeast(0) } ?: 0
    /** What to do on this tick. [Step.REJOIN] ends the countdown. */
    fun tick(now: Long): Step {
        val end = until ?: return Step.WAIT
        if (now >= end) { until = null; return Step.REJOIN }
        if (now - lastProbe >= PROBE_MS) { lastProbe = now; return Step.PROBE }
        return Step.WAIT
    }
    fun reset() { until = null }
}
