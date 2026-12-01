package com.karaokelink.core.network

/**
 * Main device, setting "Share internet": Android does not let a normal app start an
 * internet-sharing (tethering) hotspot, and has no public API that says whether the user's
 * system hotspot is on. So the main device looks at its own network interfaces instead: a Wi-Fi
 * access point shows up as an extra interface with a private IPv4 that is not the station Wi-Fi
 * (the router connection, which ConnectivityManager reports).
 *
 * OEM names differ: `ap0`/`ap1` (AOSP, Pixel, MediaTek), `ap_br_*` (bridged 2.4+5 GHz AP),
 * `swlan0` (Samsung), `softap0`, `wigig0`, and `wlan0`/`wlan1` (Qualcomm/older phones; `wlan0` is
 * the AP itself when the station Wi-Fi is off). Wi-Fi Direct (`p2p*`), cellular, VPN and USB/
 * Bluetooth tethering interfaces never count.
 */
object SystemHotspot {
    private val AP_PREFIXES = listOf("ap", "swlan", "softap", "wigig", "wlan")
    /** Names that are certainly an access point (ranked before plain `wlanN`). */
    private val CERTAIN_AP = listOf("ap", "swlan", "softap")

    /** True for an interface name a Wi-Fi access point may have on some phone. */
    fun accessPointName(name: String): Boolean {
        val lower = name.lowercase()
        if (lower.startsWith("p2p")) return false
        return AP_PREFIXES.any { lower.startsWith(it) }
    }

    /**
     * The IPv4 addresses of this phone on its own Wi-Fi hotspot, best first; empty when no hotspot
     * is on. [addresses]: (interface name, IPv4) of every interface that is up. [station]: the
     * interface names of connected station Wi-Fi networks (they are a router, not our hotspot).
     */
    fun addresses(addresses: List<Pair<String, String>>, station: Set<String>): List<String> {
        val stationNames = station.map { it.lowercase() }.toSet()
        // An address the station Wi-Fi also has is the router network, whatever the interface name.
        val stationIps = addresses.filter { it.first.lowercase() in stationNames }.map { it.second }.toSet()
        return addresses
            .filter { (name, ip) ->
                accessPointName(name) && name.lowercase() !in stationNames && ip !in stationIps &&
                    ConnectQr.lanIpv4(ip) && !ip.startsWith("169.254.")
            }
            .sortedWith(compareBy(
                { (name, _) -> if (CERTAIN_AP.any { name.lowercase().startsWith(it) }) 0 else 1 },
                // Android's tethering gives the phone the first address of its subnet.
                { (_, ip) -> if (ip.endsWith(".1")) 0 else 1 }))
            .map { it.second }.distinct().take(ConnectQr.MAX_QR_HOSTS)
    }
}
