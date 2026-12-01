package com.karaokelink.core.network

import com.karaokelink.core.network.ConnectQr.Source
import org.junit.Assert.*
import org.junit.Test

class ConnectQrTest {
    private val key = "ab".repeat(32)

    @Test fun mainDevicePayloadIsShortAndRoundTrips() {
        val text = ConnectQr.payload(listOf("192.168.1.20", "192.168.43.1"))
        assertEquals("https://saycodedevelop.github.io/FREEMIC/#app&hosts=192.168.1.20,192.168.43.1&port=40100", text)
        assertEquals(ConnectQr.Target(listOf("192.168.1.20", "192.168.43.1"), 40100, Source.APP), ConnectQr.parse(text))
        // At most four addresses in the main device's own code.
        val many = ConnectQr.payload((1..6).map { "10.0.0.$it" })
        assertEquals(4, ConnectQr.parse(many)!!.hosts.size)
        assertThrows(IllegalArgumentException::class.java) { ConnectQr.payload(emptyList()) }
        assertThrows(IllegalArgumentException::class.java) { ConnectQr.payload(listOf("example.com")) }
    }

    @Test fun appFormAcceptsVariants() {
        val base = "https://saycodedevelop.github.io/FREEMIC/"
        assertEquals(40100, ConnectQr.parse("$base#app&hosts=10.0.0.2")!!.controlPort)
        assertEquals(41000, ConnectQr.parse("$base#hosts=10.0.0.2&app&port=41000")!!.controlPort)
        assertEquals(listOf("10.0.0.2", "10.0.0.3"), ConnectQr.parse("  $base#app=1&hosts=10.0.0.2%2C10.0.0.3,10.0.0.2  ")!!.hosts)
        // Self-hosted web mic origins and the upper-case scheme some scanners report.
        assertEquals(Source.APP, ConnectQr.parse("HTTPS://karaoke.example/mic/#app&hosts=172.16.5.4&port=40100")!!.source)
        assertEquals(Source.APP, ConnectQr.parse("http://192.168.1.2:8080/#app&hosts=192.168.1.2")!!.source)
    }

    @Test fun pcWebMicQrUsesItsHostsOnTheControlPort() {
        val target = ConnectQr.parse("https://saycodedevelop.github.io/FREEMIC/#hosts=192.168.1.8,10.8.0.2&port=40103&key=$key")!!
        assertEquals(Source.WEB_MIC, target.source)
        assertEquals(listOf("192.168.1.8", "10.8.0.2"), target.hosts)
        // The fragment port is the PC's TCP pairing port, never the KL1 control port.
        assertEquals(LanTransport.CONTROL, target.controlPort)
        val twelve = (1..12).joinToString(",") { "10.0.0.$it" }
        assertEquals(8, ConnectQr.parse("https://x.example/#hosts=$twelve&port=40103&key=$key")!!.hosts.size)
    }

    @Test fun rejectsGarbageAndUnrelatedCodes() {
        val base = "https://saycodedevelop.github.io/FREEMIC/"
        for (text in listOf(
            "", "hello", "192.168.1.20", "WIFI:T:WPA;S:Home;P:secret;;", "https://example.com/", "https://example.com/#top",
            "$base#hosts=192.168.1.8&port=40103", // neither app nor key: not a KaraokeLink code
            "$base#app", "$base#app&hosts=", "$base#app&hosts=,", "$base#app&hosts=example.com",
            "$base#app&hosts=192.168.1.256", "$base#app&hosts=192.168.01.2", "$base#app&hosts=1.2.3", "$base#app&hosts=1.2.3.4.5",
            "$base#app&hosts=192.168.1.2,evil", "$base#app&hosts=0.0.0.0", "$base#app&hosts=127.0.0.1", "$base#app&hosts=224.0.0.1",
            "$base#app&hosts=255.255.255.255", "$base#app&hosts=10.0.0.2&port=abc", "$base#app&hosts=10.0.0.2&port=0",
            "$base#app&hosts=10.0.0.2&port=70000", "$base#app&hosts=%ZZ", "$base#key=&hosts=10.0.0.2",
            "ftp://x/#app&hosts=10.0.0.2", "intent://#app&hosts=10.0.0.2", "$base#app&hosts=" + "1".repeat(3000),
        )) assertNull(text, ConnectQr.parse(text))
    }

    @Test fun ipv4Validation() {
        for (ip in listOf("10.1.2.3", "192.168.0.1", "172.31.255.255", "169.254.1.1", "8.8.8.8", "100.64.0.1", "223.255.255.254"))
            assertTrue(ip, ConnectQr.unicastIpv4(ip))
        for (ip in listOf("", "1.2.3", "1.2.3.4.", ".1.2.3", "01.2.3.4", "1.2.3.04", "1.2.3.256", "1.2.3.-4", "+1.2.3.4", "1.2.3.4 ",
            "0.1.2.3", "127.0.0.1", "224.0.0.251", "255.255.255.255", "1234.2.3.4", "a.b.c.d", "１.2.3.4"))
            assertFalse(ip, ConnectQr.unicastIpv4(ip))
        for (ip in listOf("10.0.0.1", "172.16.0.1", "192.168.43.1", "169.254.7.7")) assertTrue(ip, ConnectQr.lanIpv4(ip))
        for (ip in listOf("8.8.8.8", "172.32.0.1", "172.15.0.1", "100.64.0.1", "192.169.0.1")) assertFalse(ip, ConnectQr.lanIpv4(ip))
    }

    @Test fun mainDeviceListsOnlyLanInterfaces() {
        val addresses = listOf("rmnet_data0" to "10.71.3.9", "wlan0" to "192.168.1.20", "ccmni1" to "10.1.1.1", "ap0" to "192.168.43.1",
            "tun0" to "10.8.0.2", "wlan0" to "192.168.1.20", "eth0" to "8.8.4.4", "v4-rmnet0" to "192.0.0.4", "swlan0" to "172.20.10.1",
            "eth1" to "10.0.0.5", "wlan1" to "192.168.49.1")
        assertEquals(listOf("192.168.1.20", "192.168.43.1", "172.20.10.1", "10.0.0.5"), ConnectQr.qrHosts(addresses))
        assertEquals(emptyList<String>(), ConnectQr.qrHosts(listOf("rmnet0" to "10.0.0.1")))
    }
}
