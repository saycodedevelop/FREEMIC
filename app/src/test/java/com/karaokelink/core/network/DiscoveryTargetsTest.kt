package com.karaokelink.core.network

import java.net.Inet4Address
import java.net.InetAddress
import org.junit.Assert.*
import org.junit.Test

class DiscoveryTargetsTest {
    private fun ip(value: String) = InetAddress.getByName(value) as Inet4Address
    @Test fun fallbackStaysOnConnectedSubnetAndExcludesSelfNetworkBroadcast() {
        val peers = discoveryPeers(ip("192.168.1.130"), 25).map { it.hostAddress }.toSet()
        assertEquals(125, peers.size)
        assertTrue("192.168.1.129" in peers)
        assertTrue("192.168.1.254" in peers)
        assertFalse("192.168.1.130" in peers)
        assertFalse("192.168.1.128" in peers)
        assertFalse("192.168.1.255" in peers)
        assertFalse("192.168.1.127" in peers)
    }
    @Test fun largeNetworksAreBoundedAndInvalidPrefixesNeverSweep() {
        assertEquals(253, discoveryPeers(ip("10.1.2.3"), 8).size)
        assertTrue(discoveryPeers(ip("10.1.2.3"), 8).all { it.hostAddress!!.startsWith("10.1.2.") })
        for (prefix in listOf(-1, 0, 31, 32, 33)) assertTrue(discoveryPeers(ip("192.168.1.2"), prefix).isEmpty())
        assertTrue(discoveryPeers(ip("127.0.0.1"), 8).isEmpty())
    }
}
