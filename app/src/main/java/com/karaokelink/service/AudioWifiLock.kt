package com.karaokelink.service

import android.content.Context
import android.net.wifi.WifiManager
import android.os.Build

/**
 * Wi-Fi locks held while sound flows (sender or main device). HIGH_PERF keeps the radio awake with
 * the screen off; LOW_LATENCY (Android 10+, 0.8.4) also turns off Wi-Fi power save while the app
 * is in front with the screen on, so packets are not held back for the next beacon (fewer bursts
 * and dropouts). Android ignores LOW_LATENCY in the background and falls back to HIGH_PERF.
 */
internal class AudioWifiLock(private val context: Context, private val tag: String) {
    private var highPerf: WifiManager.WifiLock? = null
    private var lowLatency: WifiManager.WifiLock? = null

    @Suppress("DEPRECATION")
    fun acquire() {
        val wifi = context.applicationContext.getSystemService(WifiManager::class.java) ?: return
        if (highPerf == null) highPerf = runCatching {
            wifi.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "KaraokeLink:$tag").apply { setReferenceCounted(false); acquire() }
        }.getOrNull()
        if (lowLatency == null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) lowLatency = runCatching {
            wifi.createWifiLock(WifiManager.WIFI_MODE_FULL_LOW_LATENCY, "KaraokeLink:$tag-low-latency").apply { setReferenceCounted(false); acquire() }
        }.getOrNull()
    }

    fun release() {
        for (lock in listOfNotNull(highPerf, lowLatency)) runCatching { if (lock.isHeld) lock.release() }
        highPerf = null; lowLatency = null
    }
}
