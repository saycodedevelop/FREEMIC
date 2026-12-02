package com.karaokelink.core.network

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.wifi.WifiManager
import android.os.Build
import android.os.SystemClock
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.*
import java.net.*
import java.util.Collections

/** Discovery 40101, control 40100, native PCM 40102. One owner per APK process. */
class LanTransport(
    context: Context,
    private val controlPort: Int = CONTROL,
    private val discoveryPort: Int = DISCOVERY,
    private val broadcastTargets: () -> Set<InetAddress> = ::lanBroadcasts
) {
    companion object {
        const val CONTROL = 40100; const val DISCOVERY = 40101
        /** IP TOS of control and audio packets: DSCP EF (46), Wi-Fi's voice access category (WMM AC_VO). */
        const val VOICE_TOS = 0xB8
    }
    private val connectivity = context.getSystemService(ConnectivityManager::class.java)
    private val wifiManager = context.applicationContext.getSystemService(WifiManager::class.java)
    /** Sender: native handle of the Wi-Fi the LAN sockets are bound to (0: none), for the audio socket. */
    var networkHandle: Long = 0
        private set
    @Volatile private var microphoneWifi: Network? = null
    private val senderWifi = SenderWifi(connectivity)
    private val confirmedHosts = ConcurrentHashMap<InetAddress, Long>()
    internal var probeTargets: () -> Set<InetAddress> = {
        microphoneWifi?.let { network ->
            connectivity?.getLinkProperties(network)?.linkAddresses.orEmpty().flatMap { link ->
                (link.address as? Inet4Address)?.let { discoveryPeers(it, link.prefixLength) }.orEmpty()
            }.toSet()
        }.orEmpty()
    }
    private val candidates = ConcurrentHashMap<String, Set<InetAddress>>()
    private val nsd = NsdDiscovery(context) { name, addresses ->
        if (addresses.isEmpty()) candidates.remove(name) else candidates[name] = addresses
    }
    private var scope: CoroutineScope? = null
    private var discovery: DatagramSocket? = null
    private var control: DatagramSocket? = null
    var onHost: (String, String) -> Unit = { _, _ -> }
    var onControl: (String, InetAddress, Int) -> Unit = { _, _, _ -> }
    var onError: (String) -> Unit = {}

    fun start(host: Boolean) {
        stop()
        val owner = CoroutineScope(SupervisorJob() + Dispatchers.IO)
        scope = owner
        try {
            // 0.8.4: control (PING/PONG, CONNECT) rides Wi-Fi's voice queue like the audio (DSCP EF).
            control = DatagramSocket(if (host) controlPort else 0).apply {
                soTimeout = 500
                runCatching { trafficClass = VOICE_TOS }
            }
            discovery = DatagramSocket(null).apply {
                reuseAddress = true; broadcast = true
                bind(InetSocketAddress(if (host) discoveryPort else 0)); soTimeout = 500
            }
            // A hotspot without Internet may not be Android's default network. Bind only the
            // sender's LAN sockets to Wi-Fi (see SenderWifi); other traffic keeps cellular Internet.
            // The main device never binds: its wildcard sockets must answer senders on its own
            // hotspot (tethered interfaces are reached through Android's local_network table,
            // which a socket bound to the upstream Wi-Fi would bypass).
            if (!host) bindTo(senderWifi.acquire { network ->
                if (network != null) rebind(network) else { microphoneWifi = null; networkHandle = 0 }
            })
            val controlSocket = control!!
            val discoverySocket = discovery!!
            owner.launch { receive(controlSocket, false, host) }
            owner.launch { receive(discoverySocket, true, host) }
            nsd.start(host)
            if (!host) owner.launch {
                while (isActive) {
                    nsd.refresh()
                    // Keep confirmed fallback hosts fresh before the UI's five-second expiry.
                    val now = SystemClock.elapsedRealtime()
                    confirmedHosts.entries.removeIf { now - it.value > 5000 }
                    for (address in broadcastTargets() + candidates.values.flatten() + confirmedHosts.keys)
                        probe(discoverySocket, address)
                    delay(1500)
                }
            }
            if (!host) owner.launch {
                // Give mDNS/broadcast first chance, then probe a bounded subnet at low rate.
                // Finish the sweep so one responding player cannot hide another PC.
                delay(2000)
                while (isActive) {
                    for (address in probeTargets()) {
                        probe(discoverySocket, address)
                        delay(15)
                    }
                    delay(if (confirmedHosts.isEmpty()) 7000 else 30000)
                }
            }
        } catch (e: Exception) { stop(); throw e }
    }
    private fun bindTo(network: Network?) {
        network ?: return
        val controlSocket = control ?: return
        val discoverySocket = discovery ?: return
        network.bindSocket(controlSocket); network.bindSocket(discoverySocket)
        microphoneWifi = network
        networkHandle = network.networkHandle
    }
    /** A Wi-Fi joined or changed after start (e.g. the main device's hotspot): move the sockets to it. */
    private fun rebind(network: Network) {
        try { bindTo(network) } catch (e: Exception) { onError(e.message ?: "Wi-Fi bind failed") }
    }
    private suspend fun receive(socket: DatagramSocket, isDiscovery: Boolean, host: Boolean) {
        val bytes = ByteArray(512)
        while (currentCoroutineContext().isActive && !socket.isClosed) {
            try {
                val packet = DatagramPacket(bytes, bytes.size)
                socket.receive(packet)
                val message = String(packet.data, 0, packet.length, Charsets.UTF_8)
                if (isDiscovery) {
                    if (host && message == "KL1 DISCOVER") {
                        send(socket, "KL1 HOST ${DeviceName.current()}", packet.address, packet.port)
                    } else if (!host && message.startsWith("KL1 HOST ")) {
                        if (confirmedHosts.size < 64 || confirmedHosts.containsKey(packet.address))
                            confirmedHosts[packet.address] = SystemClock.elapsedRealtime()
                        onHost(packet.address.hostAddress!!, message.removePrefix("KL1 HOST "))
                    }
                } else if (host && message == "KL1 DISCOVER") {
                    send(socket, "KL1 HOST ${DeviceName.current()}", packet.address, packet.port)
                } else onControl(message, packet.address, packet.port)
            } catch (_: SocketTimeoutException) {
            } catch (e: Exception) {
                if (!socket.isClosed) onError(e.message ?: "UDP error")
            }
        }
    }
    private fun probe(socket: DatagramSocket, address: InetAddress) {
        send(socket, "KL1 DISCOVER", address, discoveryPort)
        send(socket, "KL1 DISCOVER", address, controlPort)
    }
    /** Sender (0.8.4): the signal of the Wi-Fi the sockets use, in dBm; null when unknown. */
    @Suppress("DEPRECATION")
    fun wifiRssi(): Int? {
        val network = microphoneWifi ?: return null
        // The connected Wi-Fi (a phone has one: the one bound above), refreshed by Android's RSSI
        // polling; -127 when it has no reading.
        val polled = runCatching { wifiManager?.connectionInfo?.rssi }.getOrNull()
        if (polled != null && polled > -127) return polled
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return null
        val strength = runCatching { connectivity?.getNetworkCapabilities(network)?.signalStrength }.getOrNull()
        return strength?.takeIf { it != NetworkCapabilities.SIGNAL_STRENGTH_UNSPECIFIED }
    }
    /** Local addresses of the open sockets (the main device listens on the wildcard address). */
    internal fun localAddresses(): List<InetAddress> = listOfNotNull(control?.localAddress, discovery?.localAddress)
    /** Sender: asks these addresses (e.g. from a scanned QR code) right away; answers arrive via [onHost]. */
    fun probe(addresses: Collection<InetAddress>) {
        val socket = discovery ?: return
        scope?.launch { for (address in addresses) probe(socket, address) }
    }
    fun command(message: String, ip: InetAddress, port: Int = controlPort) {
        val socket = control ?: return
        scope?.launch { send(socket, message, ip, port) }
    }
    private fun send(socket: DatagramSocket?, message: String, ip: InetAddress, port: Int) {
        try {
            val bytes = message.toByteArray(Charsets.UTF_8)
            socket?.send(DatagramPacket(bytes, bytes.size, ip, port))
        } catch (e: Exception) { if (socket?.isClosed == false) onError(e.message ?: "UDP send failed") }
    }
    fun stop() {
        senderWifi.release()
        nsd.stop(); candidates.clear(); confirmedHosts.clear()
        scope?.cancel(); scope = null
        discovery?.close(); control?.close()
        discovery = null; control = null; networkHandle = 0; microphoneWifi = null
    }
}
private fun lanBroadcasts(): Set<InetAddress> = buildSet {
    add(InetAddress.getByName("255.255.255.255"))
    runCatching {
        for (network in Collections.list(NetworkInterface.getNetworkInterfaces())) {
            if (network.isUp && !network.isLoopback)
                network.interfaceAddresses.mapNotNullTo(this) { it.broadcast }
        }
    }
}
