package com.karaokelink.core.network

/**
 * Signal quality (0.8.4). The main device rates each channel by its dropouts (concealed 5 ms
 * blocks) over the last [LinkMeter.WINDOW_MS]; the sender warns about its own weak Wi-Fi signal
 * ([WifiSignal]). The PC uses the same thresholds (desktop/src-tauri/src/link.rs LinkMeter).
 */
enum class LinkQuality(val key: String) { GOOD("good"), FAIR("fair"), POOR("poor") }

/** Main device: one channel's dropouts in a sliding 10 s window. */
internal class LinkMeter {
    companion object {
        const val WINDOW_MS = 10_000L
        /** 0.5 % of the 2000 blocks in the window: short gaps now and then. */
        const val FAIR_BLOCKS = 10
        /** 3 %: frequent dropouts, clearly audible. */
        const val POOR_BLOCKS = 60
    }
    private val samples = ArrayDeque<Pair<Long, Int>>()
    var quality = LinkQuality.GOOD
        private set
    /** The playout's running count of concealed blocks at [now] (it may start over). */
    fun observe(missing: Int, now: Long): LinkQuality {
        if (samples.isNotEmpty() && missing < samples.last().second) samples.clear()
        samples.addLast(now to missing)
        while (samples.size > 1 && now - samples.first().first > WINDOW_MS) samples.removeFirst()
        val lost = missing - samples.first().second
        quality = when {
            lost >= POOR_BLOCKS -> LinkQuality.POOR
            lost >= FAIR_BLOCKS -> LinkQuality.FAIR
            else -> LinkQuality.GOOD
        }
        return quality
    }
}

/** Sender: the phone's own Wi-Fi signal (RSSI in dBm), weak below [WEAK_DBM] until it is back above
 *  [OK_DBM] (no flicker at the edge); readings that are not a real signal (≤ -100) change nothing. */
internal class WifiSignal {
    companion object {
        const val WEAK_DBM = -75
        const val OK_DBM = -70
    }
    var weak = false
        private set
    fun update(rssi: Int): Boolean {
        if (rssi <= -100 || rssi >= 0) return weak
        weak = if (weak) rssi < OK_DBM else rssi <= WEAK_DBM
        return weak
    }
    fun reset() { weak = false }
}
