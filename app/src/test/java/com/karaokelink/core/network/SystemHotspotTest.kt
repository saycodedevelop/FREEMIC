package com.karaokelink.core.network

import org.junit.Assert.*
import org.junit.Test

/** Finding the user's system hotspot from (interface, IPv4) pairs, as phones of different makers report them. */
class SystemHotspotTest {
    private val cellular = listOf("rmnet_data0" to "10.71.3.9", "rmnet_data1" to "100.64.2.7", "v4-rmnet_data0" to "192.0.0.4")

    @Test fun noHotspotWhileOnlyTheRouterWifiAndCellularAreUp() {
        assertEquals(emptyList<String>(), SystemHotspot.addresses(cellular + ("wlan0" to "192.168.1.20"), setOf("wlan0")))
        assertEquals(emptyList<String>(), SystemHotspot.addresses(cellular, emptySet()))
    }

    @Test fun pixelAndMediaTekApInterfaceBesideTheRouterWifi() {
        val found = SystemHotspot.addresses(cellular + listOf("wlan0" to "192.168.1.20", "ap0" to "192.168.97.1"), setOf("wlan0"))
        assertEquals(listOf("192.168.97.1"), found)
    }

    @Test fun samsungSwlanAndBridgedApNames() {
        assertEquals(listOf("10.183.52.1"), SystemHotspot.addresses(cellular + ("swlan0" to "10.183.52.1"), emptySet()))
        assertEquals(listOf("192.168.43.1"), SystemHotspot.addresses(listOf("ap_br_wlan2" to "192.168.43.1"), emptySet()))
        assertEquals(listOf("172.20.10.1"), SystemHotspot.addresses(listOf("softap0" to "172.20.10.1"), emptySet()))
    }

    @Test fun wlan0IsTheHotspotWhenTheStationWifiIsOff() {
        // Older and Qualcomm phones run the access point on wlan0 itself (no station Wi-Fi then).
        assertEquals(listOf("192.168.43.1"), SystemHotspot.addresses(cellular + ("wlan0" to "192.168.43.1"), emptySet()))
        // Wi-Fi + hotspot at once: the hotspot is wlan1, the router stays excluded.
        assertEquals(listOf("192.168.43.1"),
            SystemHotspot.addresses(listOf("wlan0" to "192.168.1.20", "wlan1" to "192.168.43.1"), setOf("wlan0")))
    }

    @Test fun neverWifiDirectUsbBluetoothVpnCellularOrLinkLocal() {
        val others = cellular + listOf("p2p-wlan0-0" to "192.168.49.1", "rndis0" to "192.168.42.129", "bt-pan" to "192.168.44.1",
            "tun0" to "10.8.0.2", "ap0" to "169.254.10.1", "wlan2" to "100.80.1.1")
        assertEquals(emptyList<String>(), SystemHotspot.addresses(others, emptySet()))
    }

    @Test fun anAddressTheStationAlsoHasIsTheRouter() {
        // Some OEMs alias the station address onto a second interface name.
        assertEquals(emptyList<String>(),
            SystemHotspot.addresses(listOf("wlan0" to "192.168.1.20", "wlan1" to "192.168.1.20"), setOf("wlan0")))
    }

    @Test fun certainApNamesAndGatewayAddressesComeFirst() {
        val found = SystemHotspot.addresses(listOf("wlan1" to "192.168.43.1", "ap0" to "10.0.0.5", "ap1" to "10.0.1.1",
            "ap0" to "10.0.0.5"), emptySet())
        assertEquals(listOf("10.0.1.1", "10.0.0.5", "192.168.43.1"), found)
        // The connect QR accepts the result as it is.
        assertTrue(ConnectQr.payload(found).contains("hosts=10.0.1.1,10.0.0.5,192.168.43.1&"))
    }

    @Test fun interfaceNamesAreMatchedCaseInsensitively() {
        assertTrue(SystemHotspot.accessPointName("SWLAN0"))
        assertFalse(SystemHotspot.accessPointName("P2P0"))
        assertEquals(emptyList<String>(), SystemHotspot.addresses(listOf("WLAN0" to "192.168.1.20"), setOf("wlan0")))
    }
}
