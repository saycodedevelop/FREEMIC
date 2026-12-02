package com.karaokelink.core.network

import org.junit.Assert.*
import org.junit.Test

class LinkQualityTest {
    @Test fun dropoutsInTheLast10SecondsRateTheChannel() {
        val meter = LinkMeter()
        assertEquals(LinkQuality.GOOD, meter.observe(0, 0))
        assertEquals(LinkQuality.GOOD, meter.observe(9, 2_000))
        assertEquals(LinkQuality.FAIR, meter.observe(10, 4_000))
        assertEquals(LinkQuality.POOR, meter.observe(70, 6_000))
        // Ten seconds later without new dropouts: good again.
        meter.observe(70, 12_000)
        assertEquals(LinkQuality.POOR, meter.quality) // the window still holds the burst
        assertEquals(LinkQuality.GOOD, meter.observe(70, 17_000))
        // A counter that starts over (a new session) is not a burst.
        assertEquals(LinkQuality.GOOD, meter.observe(2, 17_500))
        assertEquals(LinkQuality.FAIR, meter.observe(15, 18_000))
    }
    /** 0.8.5: the main cause of a yellow or red light, from the same window. */
    @Test fun theCauseIsWhatHappenedMostInTheWindow() {
        fun report(counts: LinkCounters, rssi: Int? = null): LinkReport {
            val meter = LinkMeter()
            meter.observe(LinkCounters(), null, 0)
            return meter.observe(counts, rssi, 5_000)
        }
        val lost = report(LinkCounters(missing = 20, lost = 40, recovered = 25, late = 5), -60)
        assertEquals(LinkQuality.FAIR, lost.quality); assertEquals(LinkCause.WIFI_LOST, lost.cause)
        assertEquals(LinkStats(20, 40, 25, 5, 0, -60), lost.stats)
        val late = LinkCounters(missing = 70, late = 50)
        assertEquals(LinkCause.WIFI_LATE, report(late).cause)
        // A pause in what the phone sent explains the late burst after it.
        assertEquals(LinkCause.PHONE, report(late.copy(paused = 30)).cause)
        // A weak signal on the phone, when the phone did not pause.
        assertEquals(LinkCause.WEAK_WIFI, report(late, -80).cause)
        // Lost packets that a resend recovered do not count; nothing else: no cause.
        assertNull(report(LinkCounters(missing = 12, lost = 30, recovered = 30)).cause)
        // Green: never a cause.
        assertNull(report(LinkCounters(missing = 3), -90).cause)
        // Any counter that starts over (a new sender) starts the window over.
        val meter = LinkMeter()
        meter.observe(LinkCounters(missing = 50, paused = 40), null, 0)
        assertEquals(0, meter.observe(LinkCounters(missing = 60, paused = 2), null, 1_000).stats.dropouts)
    }
    @Test fun weakWifiHasHysteresisAndIgnoresBadReadings() {
        val wifi = WifiSignal()
        assertFalse(wifi.update(-60))
        assertFalse(wifi.update(-74))
        assertTrue(wifi.update(-75))
        assertTrue(wifi.update(-72))  // still weak until it is clearly better
        assertFalse(wifi.update(-70))
        assertTrue(wifi.update(-80))
        assertTrue(wifi.update(-127)) // "no reading" changes nothing
        assertTrue(wifi.update(0))
        wifi.reset()
        assertFalse(wifi.weak)
    }
}
