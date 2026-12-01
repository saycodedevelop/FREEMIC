package com.karaokelink.core.network

import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.common.BitMatrix
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel
import java.net.URLDecoder

/**
 * QR codes an Android sender scans to connect without discovery (docs/MIXER.md, "Scan a QR code
 * to connect"). Both forms are web-mic URLs, so the phone camera app opens something sensible:
 *
 * - Android main device: `https://saycodedevelop.github.io/FREEMIC/#app&hosts=<IPv4,...>&port=40100`
 *   (its LAN addresses and the UDP control port; the web mic shows "open the app" for it).
 * - PC web mic: `…/#hosts=<IPv4,...>&port=<TCP pairing port>&key=<64 hex>`. Only the hosts are
 *   used; senders connect to them on the usual UDP control port 40100.
 */
object ConnectQr {
    const val ORIGIN = "https://saycodedevelop.github.io/FREEMIC/"
    /** Same cap as the web mic's fragment parser. */
    const val MAX_HOSTS = 8
    /** Addresses a main device puts in its own QR (keeps the code small and easy to scan). */
    const val MAX_QR_HOSTS = 4

    enum class Source { APP, WEB_MIC }
    /** A scanned main device: [hosts] in the order to prefer, [controlPort] for KL1 CONNECT. */
    data class Target(val hosts: List<String>, val controlPort: Int, val source: Source)

    /** The QR text an Android main device shows for [hosts] (already filtered with [qrHosts]). */
    fun payload(hosts: List<String>, port: Int = LanTransport.CONTROL): String {
        require(hosts.isNotEmpty() && hosts.all(::unicastIpv4))
        return ORIGIN + "#app&hosts=" + hosts.take(MAX_QR_HOSTS).joinToString(",") + "&port=" + port
    }

    /** QR modules for [text] (error correction M, standard 4-module quiet zone). */
    fun matrix(text: String): BitMatrix = QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 0, 0,
        mapOf(EncodeHintType.ERROR_CORRECTION to ErrorCorrectionLevel.M, EncodeHintType.MARGIN to 4))

    /** Parses a scanned code; null for anything that is not one of the two KaraokeLink forms. */
    fun parse(text: String): Target? {
        val value = text.trim()
        if (!value.startsWith("https://", ignoreCase = true) && !value.startsWith("http://", ignoreCase = true)) return null
        val fragment = value.substringAfter('#', "")
        if (fragment.isEmpty() || value.length > 2048) return null
        val params = fragment.split('&').filter { it.isNotEmpty() }.associate { part ->
            val key = part.substringBefore('=')
            val raw = part.substringAfter('=', "")
            key to (runCatching { URLDecoder.decode(raw, "UTF-8") }.getOrNull() ?: return null)
        }
        val hosts = params["hosts"]?.split(',')?.map { it.trim() }?.filter { it.isNotEmpty() }?.distinct() ?: return null
        if (hosts.isEmpty() || !hosts.all(::unicastIpv4)) return null
        val preferred = hosts.take(MAX_HOSTS)
        return when {
            "app" in params -> {
                val port = params["port"]?.let { it.toIntOrNull() ?: return null } ?: LanTransport.CONTROL
                if (port !in 1..65535) return null
                Target(preferred, port, Source.APP)
            }
            // The fragment port is the PC's TCP web-pairing port; Android senders use UDP 40100.
            !params["key"].isNullOrEmpty() -> Target(preferred, LanTransport.CONTROL, Source.WEB_MIC)
            else -> null
        }
    }

    /** Dotted-decimal IPv4 without leading zeros, and an address a host can have (not 0/8, loopback, multicast or reserved). */
    fun unicastIpv4(value: String): Boolean {
        val parts = value.split('.')
        if (parts.size != 4 || parts.any { it.isEmpty() || it.length > 3 || !it.all { c -> c in '0'..'9' } || (it.length > 1 && it[0] == '0') }) return false
        val octets = parts.map { it.toInt() }
        if (octets.any { it > 255 }) return false
        return octets[0] != 0 && octets[0] != 127 && octets[0] < 224
    }

    /** LAN addresses (private or link-local) a sender can reach on Wi-Fi, a hotspot or Ethernet. */
    fun lanIpv4(value: String): Boolean {
        if (!unicastIpv4(value)) return false
        val (a, b) = value.split('.').map { it.toInt() }
        return a == 10 || (a == 172 && b in 16..31) || (a == 192 && b == 168) || (a == 169 && b == 254)
    }

    private val MOBILE_INTERFACES = listOf("rmnet", "ccmni", "pdp", "clat", "v4-", "dummy", "tun", "ppp", "epdg", "seth", "ims")

    /**
     * The addresses a main device puts in its QR, from (interface name, IPv4) pairs: LAN addresses
     * only, never cellular or VPN interfaces (a carrier's 10.x address is unreachable for senders).
     */
    fun qrHosts(addresses: List<Pair<String, String>>): List<String> = addresses
        .filter { (name, ip) -> lanIpv4(ip) && MOBILE_INTERFACES.none { name.startsWith(it, ignoreCase = true) } }
        .map { it.second }.distinct().take(MAX_QR_HOSTS)
}
