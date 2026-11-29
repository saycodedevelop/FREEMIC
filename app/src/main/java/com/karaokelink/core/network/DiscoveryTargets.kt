package com.karaokelink.core.network

import java.net.Inet4Address
import java.net.InetAddress

/** Directly connected IPv4 peers only. Cap each fallback sweep at one /24, never the whole LAN. */
internal fun discoveryPeers(address: Inet4Address, prefixLength: Int): Set<InetAddress> {
    if (prefixLength !in 1..30 || address.isLoopbackAddress || address.isLinkLocalAddress) return emptySet()
    val ip = address.address.fold(0L) { value, byte -> (value shl 8) or (byte.toLong() and 255) }
    val prefix = maxOf(prefixLength, 24)
    val mask = (0xffffffffL shl (32 - prefix)) and 0xffffffffL
    val network = ip and mask
    val broadcast = network or (mask xor 0xffffffffL)
    return (network + 1 until broadcast).filter { it != ip }.mapTo(linkedSetOf()) { peer ->
        InetAddress.getByAddress(ByteArray(4) { offset -> (peer shr (24 - 8 * offset)).toByte() })
    }
}
