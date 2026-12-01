package com.karaokelink.core.network

import android.net.ConnectivityManager
import android.net.Network
import android.net.LinkProperties
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.os.Handler
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.Implementation
import org.robolectric.annotation.Implements
import org.robolectric.shadows.ShadowNetwork
import org.robolectric.shadows.ShadowNetworkCapabilities

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], shadows = [WifiRoutingTest.FakeConnectivity::class, NsdDiscoveryTest.FakeNsd::class])
class WifiRoutingTest {
    @Implements(ConnectivityManager::class)
    class FakeConnectivity {
        companion object {
            val networks = linkedMapOf<Network, NetworkCapabilities>()
            /** Live requestNetwork / registerNetworkCallback callbacks and their requests. */
            val requests = linkedMapOf<ConnectivityManager.NetworkCallback, NetworkRequest>()
            val listens = linkedMapOf<ConnectivityManager.NetworkCallback, NetworkRequest>()
            var requestFailure: RuntimeException? = null
            fun reset() { networks.clear(); requests.clear(); listens.clear(); requestFailure = null }
        }
        @Implementation fun getAllNetworks(): Array<Network> = networks.keys.toTypedArray()
        @Implementation fun getNetworkCapabilities(network: Network): NetworkCapabilities? = networks[network]
        @Implementation fun getLinkProperties(network: Network): LinkProperties? = null
        @Implementation fun requestNetwork(request: NetworkRequest, callback: ConnectivityManager.NetworkCallback, handler: Handler) {
            requestFailure?.let { throw it }
            requests[callback] = request
        }
        @Implementation fun registerNetworkCallback(request: NetworkRequest, callback: ConnectivityManager.NetworkCallback, handler: Handler) {
            listens[callback] = request
        }
        @Implementation fun unregisterNetworkCallback(callback: ConnectivityManager.NetworkCallback) {
            requests.remove(callback); listens.remove(callback)
        }
    }
    @Before fun setup() { FakeConnectivity.reset() }
    private fun sender() = LanTransport(nsdTestContext(), controlPort = 0, discoveryPort = 0) { emptySet() }
    private fun capabilities(vararg transports: Int): NetworkCapabilities {
        val result = ShadowNetworkCapabilities.newInstance()
        transports.forEach { shadowOf(result).addTransportType(it) }
        shadowOf(result).removeCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
        return result
    }
    @Test fun senderRequestsAnyDirectWifiWithoutNeedingInternetAndReleasesIt() {
        val transport = sender()
        transport.start(false)
        val request = FakeConnectivity.requests.values.single()
        assertTrue(request.hasTransport(NetworkCapabilities.TRANSPORT_WIFI))
        assertFalse("a hotspot without Internet must match", request.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET))
        assertTrue(request.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_VPN))
        transport.start(false) // a restart replaces the request, never leaks one
        assertEquals(1, FakeConnectivity.requests.size)
        transport.stop()
        assertTrue(FakeConnectivity.requests.isEmpty())
    }

    @Test fun wifiJoinedAfterStartMovesTheLanSocketsAndAudioToIt() {
        val transport = sender()
        try {
            transport.start(false)
            assertEquals(0L, transport.networkHandle)
            val callback = FakeConnectivity.requests.keys.single()
            // The user joins the main device's hotspot from the quick settings while the app is open.
            val hotspot = ShadowNetwork.newInstance(21)
            FakeConnectivity.networks[hotspot] = capabilities(NetworkCapabilities.TRANSPORT_WIFI)
            callback.onAvailable(hotspot)
            assertEquals("control + discovery (QR probes use discovery)", 2, shadowOf(hotspot).boundSocketCount())
            assertEquals(hotspot.networkHandle, transport.networkHandle)
            callback.onAvailable(hotspot) // repeated report: no rebinding
            assertEquals(2, shadowOf(hotspot).boundSocketCount())
            val other = ShadowNetwork.newInstance(22)
            callback.onAvailable(other)
            assertEquals(2, shadowOf(other).boundSocketCount()); assertEquals(other.networkHandle, transport.networkHandle)
            callback.onLost(hotspot) // not the bound one
            assertEquals(other.networkHandle, transport.networkHandle)
            callback.onLost(other)
            assertEquals("the native audio socket is not bound to a lost network", 0L, transport.networkHandle)
        } finally { transport.stop() }
    }

    @Test fun lateCallbackAfterStopBindsNothing() {
        val transport = sender()
        transport.start(false)
        val callback = FakeConnectivity.requests.keys.single()
        transport.stop()
        val wifi = ShadowNetwork.newInstance(23)
        callback.onAvailable(wifi)
        assertEquals(0, shadowOf(wifi).boundSocketCount()); assertEquals(0L, transport.networkHandle)
    }

    @Test fun refusedRequestStillFollowsWifiAndKeepsTheCurrentBinding() {
        val wifi = ShadowNetwork.newInstance(24)
        FakeConnectivity.networks[wifi] = capabilities(NetworkCapabilities.TRANSPORT_WIFI)
        FakeConnectivity.requestFailure = SecurityException("CHANGE_NETWORK_STATE")
        var transport = sender()
        try {
            transport.start(false)
            assertEquals(wifi.networkHandle, transport.networkHandle)
            assertEquals(1, FakeConnectivity.listens.size)
        } finally { transport.stop() }
        assertTrue(FakeConnectivity.listens.isEmpty())
        // TooManyRequestsException (API 30+) is a RuntimeException: the start still succeeds.
        FakeConnectivity.requestFailure = IllegalStateException("too many requests")
        transport = sender()
        try {
            transport.start(false)
            assertEquals(wifi.networkHandle, transport.networkHandle)
        } finally { transport.stop() }
    }

    @Test fun playerNeverRequestsWifiAndListensOnEveryInterface() {
        val transport = LanTransport(nsdTestContext(), controlPort = 0, discoveryPort = 0) { emptySet() }
        try {
            transport.start(true)
            assertTrue(FakeConnectivity.requests.isEmpty() && FakeConnectivity.listens.isEmpty())
            assertTrue("wildcard sockets also answer senders on the main device's own hotspot",
                transport.localAddresses().all { it.isAnyLocalAddress })
        } finally { transport.stop() }
    }

    @Test fun microphoneUsesWifiWithoutInternetInsteadOfCellular() {
        val cell = ShadowNetwork.newInstance(11); val wifi = ShadowNetwork.newInstance(12)
        FakeConnectivity.networks[cell] = capabilities(NetworkCapabilities.TRANSPORT_CELLULAR)
        FakeConnectivity.networks[wifi] = capabilities(NetworkCapabilities.TRANSPORT_WIFI)
        val transport = LanTransport(nsdTestContext(), controlPort = 0, discoveryPort = 0) { emptySet() }
        try {
            transport.start(false)
            assertEquals(2, shadowOf(wifi).boundSocketCount())
            assertEquals(0, shadowOf(cell).boundSocketCount())
            assertEquals(wifi.networkHandle, transport.networkHandle)
        } finally { transport.stop() }
        assertEquals(0L, transport.networkHandle)
    }
    @Test fun playerNeverBindsItsListeningSocketsToTheUpstreamWifi() {
        val wifi = ShadowNetwork.newInstance(12)
        FakeConnectivity.networks[wifi] = capabilities(NetworkCapabilities.TRANSPORT_WIFI)
        val transport = LanTransport(nsdTestContext(), controlPort = 0, discoveryPort = 0) { emptySet() }
        try {
            transport.start(true)
            assertEquals(0, shadowOf(wifi).boundSocketCount()); assertEquals(0L, transport.networkHandle)
        } finally { transport.stop() }
    }
    @Test fun vpnWifiIsNotSelectedAsDirectMicrophoneNetwork() {
        val vpn = ShadowNetwork.newInstance(13)
        FakeConnectivity.networks[vpn] = capabilities(NetworkCapabilities.TRANSPORT_WIFI, NetworkCapabilities.TRANSPORT_VPN)
        val transport = LanTransport(nsdTestContext(), controlPort = 0, discoveryPort = 0) { emptySet() }
        try {
            transport.start(false)
            assertEquals(0, shadowOf(vpn).boundSocketCount()); assertEquals(0L, transport.networkHandle)
        } finally { transport.stop() }
    }
}
