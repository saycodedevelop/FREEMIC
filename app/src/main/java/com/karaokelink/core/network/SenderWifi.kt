package com.karaokelink.core.network

import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.os.Handler
import android.os.Looper

/**
 * Sender: the Wi-Fi network every LAN socket (discovery, control, QR probe, native audio) is bound
 * to with [Network.bindSocket] / `android_setsocknetwork`.
 *
 * On a Wi-Fi without Internet (the main device's own hotspot) Android keeps cellular as the
 * default network, so an unbound socket would send LAN traffic to the carrier. Binding sockets,
 * not the whole process, keeps every other app (and KaraokeLink's own update check) on cellular
 * Internet while the audio uses the local Wi-Fi.
 *
 * While [acquire]d, a [ConnectivityManager.requestNetwork] for Wi-Fi without the INTERNET
 * capability keeps that network "needed", so Android does not tear down an unvalidated Wi-Fi in
 * favour of cellular, and reports a Wi-Fi that appears or changes later ([onChanged]).
 * [release] always unregisters the request. Main thread only.
 */
internal class SenderWifi(
    private val connectivity: ConnectivityManager?,
    private val handler: Handler = Handler(Looper.getMainLooper())
) {
    companion object {
        /** What the sender asks for: any direct Wi-Fi, with or without Internet (never a VPN). */
        fun request(): NetworkRequest = NetworkRequest.Builder()
            .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
            .removeCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            .addCapability(NetworkCapabilities.NET_CAPABILITY_NOT_VPN)
            .build()
        fun directWifi(capabilities: NetworkCapabilities?): Boolean =
            capabilities?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true &&
                !capabilities.hasTransport(NetworkCapabilities.TRANSPORT_VPN)
    }

    /** The Wi-Fi network to bind to; null without Wi-Fi. */
    @Volatile var network: Network? = null
        private set
    private var callback: ConnectivityManager.NetworkCallback? = null

    /** Starts watching Wi-Fi; returns the Wi-Fi already connected (bind to it right away). */
    @Suppress("DEPRECATION")
    fun acquire(onChanged: (Network?) -> Unit): Network? {
        release()
        val manager = connectivity ?: return null
        network = runCatching { manager.allNetworks.firstOrNull { directWifi(manager.getNetworkCapabilities(it)) } }.getOrNull()
        val watcher = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(value: Network) {
                if (callback !== this || value == network) return
                network = value; onChanged(value)
            }
            override fun onLost(value: Network) {
                if (callback !== this || value != network) return
                network = null; onChanged(null)
            }
        }
        callback = watcher
        try {
            manager.requestNetwork(request(), watcher, handler)
        } catch (_: SecurityException) {
            // No CHANGE_NETWORK_STATE (should not happen, it is a normal permission): still follow Wi-Fi changes.
            runCatching { manager.registerNetworkCallback(request(), watcher, handler) }.onFailure { callback = null }
        } catch (_: RuntimeException) {
            // TooManyRequestsException (API 30+) or an OEM failure: keep the synchronous choice.
            callback = null
        }
        return network
    }

    fun release() {
        callback?.let { watcher -> runCatching { connectivity?.unregisterNetworkCallback(watcher) } }
        callback = null; network = null
    }
}
