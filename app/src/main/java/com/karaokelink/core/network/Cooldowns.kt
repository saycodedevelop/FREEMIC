package com.karaokelink.core.network

import com.karaokelink.domain.ChannelKind
import com.karaokelink.domain.Cooldown
import java.net.InetAddress

/**
 * Main device: devices the user disconnected with a block (docs/PROTOCOL.md "KICK and cooldowns").
 * A device is recognised by its device key (from HELLO) and by the IPv4 addresses it used (the only
 * identity before HELLO, and for senders that never send it). In memory only: owned by the
 * repository, so a host restart (output change) keeps it and an app restart clears it. Main thread
 * only; pure, so it is unit tested.
 */
internal class Cooldowns(private val now: () -> Long) {
    private data class Entry(val id: Int, val device: String?, val ips: Set<InetAddress>, val name: String,
                             val kind: ChannelKind, val until: Long)
    private val entries = mutableListOf<Entry>()
    private var nextId = 1

    /** Refuses [device] / [ip] for [seconds] (> 0) from now; replaces an older entry of the same device or address. */
    fun block(device: String?, ip: InetAddress, name: String, kind: ChannelKind, seconds: Int) {
        if (seconds <= 0) return
        expire()
        entries.removeAll { (device != null && it.device == device) || ip in it.ips }
        entries += Entry(nextId++, device, setOf(ip), name, kind, now() + seconds * 1000L)
    }
    private fun seconds(entry: Entry) = ((entry.until - now() + 999) / 1000).toInt().coerceAtLeast(1)
    /** Whole seconds left (rounded up) for a CONNECT from [ip], or null when it is not blocked. */
    fun remaining(ip: InetAddress): Int? { expire(); return entries.find { ip in it.ips }?.let(::seconds) }
    /** Whole seconds left for [device] (a HELLO), or null when it is not blocked. */
    fun remainingForDevice(device: String): Int? { expire(); return entries.find { it.device == device }?.let(::seconds) }
    /** Seconds left for a device that may be known by its key or only by its address. */
    fun remaining(device: String?, ip: InetAddress): Int? =
        device?.let(::remainingForDevice) ?: remaining(ip)
    /** A blocked device came back on another address: refuse that one too. */
    fun addAddress(device: String, ip: InetAddress) {
        val index = entries.indexOfFirst { it.device == device }
        if (index >= 0) entries[index] = entries[index].let { it.copy(ips = it.ips + ip) }
    }
    /** "Allow back now": true when [id] was blocked. */
    fun allow(id: Int): Boolean = entries.removeAll { it.id == id }
    fun expire() { val time = now(); entries.removeAll { it.until <= time } }
    /** Current cooldowns, soonest to end first. */
    fun list(): List<Cooldown> {
        expire()
        return entries.sortedBy { it.until }.map {
            Cooldown(it.id, it.name, it.device ?: "", it.ips.first().hostAddress ?: "", it.kind, seconds(it))
        }
    }
    val isEmpty get() = entries.isEmpty()
}
