package com.karaokelink.core.network

/**
 * Signal quality (0.8.4). The main device rates each channel by its dropouts (concealed 5 ms
 * blocks) over the last [LinkMeter.WINDOW_MS], and (0.8.5) names the main cause of a yellow or red
 * light from what else happened in that window; the sender warns about its own weak Wi-Fi signal
 * ([WifiSignal]) and reports its pauses and signal to the main device ([HealthMessage]). The PC
 * uses the same thresholds (desktop/src-tauri/src/link.rs LinkMeter).
 */
enum class LinkQuality(val key: String) { GOOD("good"), FAIR("fair"), POOR("poor") }

/** Main cause of a yellow or red light (0.8.5); null while green or when nothing explains it. */
enum class LinkCause(val key: String) {
    /** Packets were lost on the way and a resend could not bring them back in time. */
    WIFI_LOST("wifi-lost"),
    /** Packets were held up and arrived after their turn (busy Wi-Fi, the phone scanning). */
    WIFI_LATE("wifi-late"),
    /** The phone itself paused sending (battery saver, the app in the background). */
    PHONE("phone"),
    /** The phone's own Wi-Fi signal is weak. */
    WEAK_WIFI("weak-wifi")
}

/** Running counts of one session (each may start over): concealed blocks, packets lost / recovered /
 *  too late, and 5 ms blocks the phone paused (`KL1 HEALTH paused=`). */
data class LinkCounters(val missing: Int = 0, val lost: Int = 0, val recovered: Int = 0, val late: Int = 0, val paused: Int = 0)

/** What happened in the last 10 s, and the phone's Wi-Fi signal (dBm) when it reports one. */
data class LinkStats(val dropouts: Int = 0, val lost: Int = 0, val recovered: Int = 0, val late: Int = 0,
                     val paused: Int = 0, val rssi: Int? = null)

data class LinkReport(val quality: LinkQuality = LinkQuality.GOOD, val cause: LinkCause? = null, val stats: LinkStats = LinkStats())

/** Main device: one channel's link in a sliding 10 s window. */
internal class LinkMeter {
    companion object {
        const val WINDOW_MS = 10_000L
        /** 0.5 % of the 2000 blocks in the window: short gaps now and then. */
        const val FAIR_BLOCKS = 10
        /** 3 %: frequent dropouts, clearly audible. */
        const val POOR_BLOCKS = 60

        /** The main cause: a phone that paused sending (its late burst follows); else its weak Wi-Fi;
         *  else packets lost (not recovered) or held up, whichever is more. */
        fun cause(quality: LinkQuality, stats: LinkStats): LinkCause? {
            if (quality == LinkQuality.GOOD) return null
            val unrecovered = (stats.lost - stats.recovered).coerceAtLeast(0)
            return when {
                stats.paused >= 4 && stats.paused * 2 >= stats.late -> LinkCause.PHONE
                stats.rssi != null && stats.rssi <= WifiSignal.WEAK_DBM -> LinkCause.WEAK_WIFI
                unrecovered == 0 && stats.late == 0 -> null
                unrecovered >= stats.late -> LinkCause.WIFI_LOST
                else -> LinkCause.WIFI_LATE
            }
        }
    }
    private val samples = ArrayDeque<Pair<Long, LinkCounters>>()
    var report = LinkReport()
        private set
    val quality get() = report.quality

    /** The playout's running count of concealed blocks at [now] (no cause information). */
    fun observe(missing: Int, now: Long): LinkQuality = observe(LinkCounters(missing = missing), null, now).quality

    /** The session's running counts at [now], and the phone's Wi-Fi signal if known. */
    fun observe(counts: LinkCounters, rssi: Int?, now: Long): LinkReport {
        val last = samples.lastOrNull()?.second
        if (last != null && (counts.missing < last.missing || counts.lost < last.lost || counts.recovered < last.recovered ||
                counts.late < last.late || counts.paused < last.paused)) samples.clear()
        samples.addLast(now to counts)
        while (samples.size > 1 && now - samples.first().first > WINDOW_MS) samples.removeFirst()
        val first = samples.first().second
        val stats = LinkStats(
            dropouts = (counts.missing - first.missing).coerceAtLeast(0),
            lost = (counts.lost - first.lost).coerceAtLeast(0),
            recovered = (counts.recovered - first.recovered).coerceAtLeast(0),
            late = (counts.late - first.late).coerceAtLeast(0),
            paused = (counts.paused - first.paused).coerceAtLeast(0),
            rssi = rssi)
        val quality = when {
            stats.dropouts >= POOR_BLOCKS -> LinkQuality.POOR
            stats.dropouts >= FAIR_BLOCKS -> LinkQuality.FAIR
            else -> LinkQuality.GOOD
        }
        report = LinkReport(quality, cause(quality, stats), stats)
        return report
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

/**
 * `KL1 HEALTH <session> paused=<blocks> [rssi=<dBm>]` (0.8.5, sender -> main device every
 * [EVERY_MS]): 5 ms blocks missing from pauses in what the phone sent so far, and its Wi-Fi signal
 * (-126..-1; -127 is Android's "no reading"). Older main devices ignore the word; unknown keys are
 * skipped.
 */
object HealthMessage {
    const val EVERY_MS = 2000L
    private val RSSI = -126..-1
    fun of(session: Int, paused: Int, rssi: Int?): String =
        "KL1 HEALTH $session paused=${paused.coerceAtLeast(0)}" + (rssi?.takeIf { it in RSSI }?.let { " rssi=$it" } ?: "")
    /** paused (null when missing or bad) and rssi (null when missing or out of range), from the fields after the session. */
    fun parse(fields: List<String>): Pair<Int?, Int?> {
        var paused: Int? = null
        var rssi: Int? = null
        for (field in fields.take(8)) {
            val value = field.substringAfter('=', "")
            when (field.substringBefore('=', "")) {
                "paused" -> paused = value.toIntOrNull()?.takeIf { it >= 0 }
                "rssi" -> rssi = value.toIntOrNull()?.takeIf { it in RSSI }
            }
        }
        return paused to rssi
    }
}
