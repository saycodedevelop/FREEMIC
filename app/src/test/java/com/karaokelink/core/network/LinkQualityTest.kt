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
