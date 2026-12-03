package com.karaokelink.presentation

import android.Manifest
import android.graphics.Bitmap
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import com.karaokelink.R
import com.karaokelink.domain.*
import java.io.File
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** Real Android/Skia renders for visual review: app/build/reports/ui-preview/<lang>-<screen>.png. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class UiPreviewTest {
    @get:Rule val rule = createEmptyComposeRule()

    private fun save(name: String) {
        rule.waitForIdle()
        val bitmap = renderWindow()
        val output = File("build/reports/ui-preview/$name.png")
        requireNotNull(output.parentFile).mkdirs()
        output.outputStream().use { assertTrue(bitmap.compress(Bitmap.CompressFormat.PNG, 100, it)) }
    }

    private fun renderAll(lang: String) {
        val app = RuntimeEnvironment.getApplication()
        shadowOf(app).grantPermissions(Manifest.permission.RECORD_AUDIO, Manifest.permission.POST_NOTIFICATIONS, Manifest.permission.CAMERA)
        shadowOf(app.packageManager).setSystemFeature(android.content.pm.PackageManager.FEATURE_CAMERA_ANY, true)
        RuntimeEnvironment.setQualifiers("$lang-w393dp-h852dp-xhdpi")
        var controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        var activity = controller.get()
        rule.waitForIdle()
        // Both roles must be reachable without scrolling on a typical phone.
        for (label in listOf(R.string.start_main, R.string.start_sender)) rule.onNodeWithText(activity.getString(label)).assertIsDisplayed()
        save("$lang-start")
        rule.clickText(activity.getString(R.string.start_sender))
        save("$lang-sender-source")
        activity.fake.state.value = SessionState(mode = Mode.MIC)
        rule.onNodeWithTag("no-internet-tip").performScrollTo()
        save("$lang-discovery-empty")
        activity.fake.state.value = SessionState(mode = Mode.MIC, hosts = listOf(Host("192.168.1.5", "Galaxy A54", 0), Host("192.168.1.8", "KARAOKE-PC", 0)))
        rule.waitForIdle()
        save("$lang-discovery")
        // "Scan QR code": searching for the scanned main device, then nobody answered.
        activity.nextScan = QrScan.Code("https://saycodedevelop.github.io/FREEMIC/#app&hosts=192.168.1.20,192.168.43.1&port=40100")
        rule.clickTag("qr-scan")
        rule.onNodeWithTag("qr-searching").performScrollTo()
        save("$lang-discovery-qr-searching")
        shadowOf(android.os.Looper.getMainLooper()).idleFor(java.time.Duration.ofSeconds(8))
        rule.onNodeWithTag("qr-error").performScrollTo()
        save("$lang-discovery-qr-not-found")
        // The camera scanner (no camera frames under Robolectric: black preview with the overlay).
        activity.realScanner = true
        rule.clickTag("qr-scan")
        save("$lang-qr-scanner")
        rule.clickTag("qr-scanner-cancel")
        activity.realScanner = false
        activity.fake.background = true
        activity.fake.state.value = SessionState(mode = Mode.MIC, peers = 1, vu = 0.62f, senderName = "Pixel 8")
        rule.waitForIdle()
        save("$lang-mic-live")
        // 0.7.5: "Your voice" = this phone's channel on the main device, then muted from there.
        activity.fake.state.value = SessionState(mode = Mode.MIC, peers = 1, vu = 0.62f, senderName = "Pixel 8",
            ownChannel = ChannelMix(gain = 1.2f, bass = 3f, treble = -2f, reverb = 0.25f))
        rule.onNodeWithTag("mic-controls").performScrollTo()
        save("$lang-mic-channel")
        activity.fake.state.value = activity.fake.state.value.copy(micMuted = true, micMutedByHost = true)
        rule.waitForIdle()
        rule.onNodeWithTag("muted-by-main").performScrollTo()
        save("$lang-mic-muted-by-main")
        // 0.8: the main device disconnected this phone for a while; it reconnects by itself.
        activity.fake.state.value = SessionState(mode = Mode.MIC, peers = 0, senderName = "Pixel 8", rejoinIn = 23)
        rule.waitForIdle()
        save("$lang-mic-rejoin")
        activity.fake.state.value = SessionState(mode = Mode.MIC, peers = 1, vu = 0.62f, senderName = "Pixel 8")
        rule.onNodeWithTag("mic-controls").performScrollTo()
        save("$lang-mic-older-main")
        activity.fake.state.value = SessionState(mode = Mode.MIC, kind = ChannelKind.MUSIC, peers = 1, vu = 0.48f)
        rule.waitForIdle()
        save("$lang-music-live")
        rule.onNodeWithContentDescription(activity.getString(R.string.help)).performClick(); rule.waitForIdle()
        save("$lang-getting-started")
        controller.pause().stop().destroy()

        // Tall canvas so all eight strips are visible in one image.
        RuntimeEnvironment.setQualifiers("$lang-w393dp-h2000dp-xhdpi")
        controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        activity = controller.get()
        activity.fake.background = true
        val named = eightChannels().map { channel -> when (channel.id) {
            101 -> channel.copy(name = "Ann", customName = true, deviceId = "3eb1bd439947", bass = 3f, treble = -2f, reverb = 0.3f,
                feedbackActive = 2)
            102 -> channel.copy(name = "Galaxy Tab S9", stereo = true, vocalRemoval = true, pitch = 2, deviceId = "a1b2c3d4e5f6")
            103 -> channel.copy(name = "Pixel 8", muted = true, mutedBySender = true, synced = true, autoLevel = AutoLevel.MEDIUM)
            104 -> channel.copy(stereo = true, pitch = -3, bufferMode = BufferMode.LOW)
            107 -> channel.copy(name = "Galaxy A15", deviceId = "0f1e2d3c4b5a", banned = true)
            else -> channel
        } }
        activity.fake.state.value = SessionState(mode = Mode.HOST, peers = 8, channels = named,
            latency = LatencyMeasurement(101, LatencyState.DONE, ms = 84.2f, confidence = 0.91f),
            cooldowns = listOf(Cooldown(1, "Redmi Note 13", "c0ffee123456", "192.168.1.40", ChannelKind.MIC, 23)))
        rule.waitForIdle()
        // 0.8: long-press menu (Disconnect ▸ / Ban), its Disconnect choices, the Banned badge and
        // the blocked device below the channels.
        rule.onNodeWithTag("channel-header-101").performTouchInput { longClick() }
        save("$lang-mixer-channel-menu")
        rule.clickTag("menu-disconnect")
        save("$lang-mixer-channel-menu-disconnect")
        rule.clickTag("menu-back")
        rule.clickTag("menu-settings")
        rule.clickText(activity.getString(R.string.done))
        rule.onNodeWithTag("cooldowns").performScrollTo()
        save("$lang-mixer-banned-cooldown")
        rule.onNodeWithTag("channel-101").performScrollTo()
        // 0.8: "Stopping feedback" on a microphone strip, whole in every language.
        rule.assertTextFits("channel-feedback-101", "channel-101")
        save("$lang-mixer-8-channels")
        // Recording by the master volume: running for over an hour, then saved.
        activity.fake.state.value = activity.fake.state.value.copy(recording = Recording(RecordingState.RECORDING, "KaraokeLink-20261201-203000.m4a", 3725))
        rule.waitForIdle()
        save("$lang-mixer-recording")
        activity.fake.state.value = activity.fake.state.value.copy(recording = Recording(RecordingState.ERROR, "KaraokeLink-20261201-203000.m4a", 3725, RecordingError.NO_SPACE))
        rule.waitForIdle()
        save("$lang-mixer-recording-saved")
        activity.fake.state.value = activity.fake.state.value.copy(recording = Recording())
        rule.clickTag("channel-settings-101")
        save("$lang-channel-settings")
        // 0.8: the tabs fit in every language.
        for (tab in listOf("sound", "helpers", "device")) rule.assertTextFits("channel-tab-$tab", "channel-tabs")
        rule.clickTag("channel-tab-helpers")
        rule.onNodeWithTag("channel-pop-filter").performScrollTo()
        save("$lang-channel-settings-pop-filter")
        // 0.8: feedback suppression (with its live status) and auto level under the pop filter.
        rule.onNodeWithTag("channel-feedback-active").performScrollTo()
        rule.assertTextFits("channel-feedback-active", "channel-sheet")
        rule.onNodeWithTag("channel-auto-level-hint").performScrollTo()
        for (mode in AutoLevel.entries) rule.assertTextFits("channel-auto-level-${mode.key}", "channel-auto-level")
        save("$lang-channel-settings-feedback-auto-level")
        activity.fake.state.value = activity.fake.state.value.copy(latency = LatencyMeasurement(101, LatencyState.FAILED, failure = LatencyFailure.QUIET))
        rule.clickTag("channel-tab-device")
        save("$lang-channel-settings-device")
        rule.onNodeWithTag("channel-latency").performScrollTo()
        save("$lang-channel-settings-latency-failed")
        rule.onNodeWithTag("channel-ban").performScrollTo()
        save("$lang-channel-settings-disconnect-ban")
        rule.clickText(activity.getString(R.string.done))
        rule.clickTag("channel-settings-102")
        save("$lang-channel-settings-stereo")
        rule.onNodeWithTag("channel-key").performScrollTo()
        save("$lang-channel-settings-key")
        rule.clickTag("channel-tab-device")
        rule.onNodeWithTag("channel-buffer-hint").performScrollTo()
        save("$lang-channel-settings-buffer")
        rule.clickTag("channel-buffer-stable")
        rule.onNodeWithTag("channel-buffer-hint").performScrollTo()
        save("$lang-channel-settings-buffer-stable")
        rule.clickText(activity.getString(R.string.done))
        activity.fake.remembered = listOf(RememberedDevice("3eb1bd439947", "Ann", bass = 3f, treble = -2f, reverb = 0.3f),
            RememberedDevice("a1b2c3d4e5f6", "Galaxy Tab S9", vocalRemoval = true, pitch = 2, bufferModeMusic = BufferMode.STABLE))
        rule.clickText(activity.getString(R.string.tab_settings))
        save("$lang-mixer-settings")
        rule.clickText(activity.getString(R.string.tab_connect))
        save("$lang-mixer-connect")
        // Built-in Wi-Fi with "Share internet": waiting for the system hotspot, then detected.
        val addresses = activity.addresses
        activity.addresses = addresses.filterNot { it.first == "ap0" }
        activity.refreshNetwork()
        rule.clickTag("share-internet")
        rule.onNodeWithTag("system-hotspot-status").performScrollTo()
        save("$lang-mixer-connect-share-waiting")
        activity.addresses = addresses
        activity.refreshNetwork()
        rule.onNodeWithTag("system-hotspot-qr").performScrollTo()
        save("$lang-mixer-connect-share-on")
        controller.pause().stop().destroy()
        RuntimeEnvironment.setQualifiers("$lang-w800dp-h420dp-land-xhdpi")
        controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        controller.get().fake.background = true
        controller.get().fake.state.value = SessionState(mode = Mode.HOST, peers = 3,
            channels = eightChannels().take(3).map { if (it.id == 101) it.copy(feedbackActive = 1) else it })
        rule.waitForIdle()
        rule.assertTextFits("channel-feedback-101", "channel-101")
        save("$lang-mixer-landscape")
        controller.pause().stop().destroy()

        RuntimeEnvironment.setQualifiers("$lang-w393dp-h852dp-xhdpi")
        controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        rule.waitForIdle()
        rule.clickTag("about")
        rule.onNodeWithTag("about-support").assertIsDisplayed()
        save("$lang-about")
        controller.pause().stop().destroy()
        // Version history: release dates and times in the app language; the language picker order.
        controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        rule.waitForIdle()
        rule.clickTag("changelog")
        rule.onAllNodesWithTag("changelog-date")[0].assertIsDisplayed()
        save("$lang-changelog")
        controller.pause().stop().destroy()
        controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        rule.waitForIdle()
        rule.clickTag("language-picker")
        save("$lang-language")
        controller.pause().stop().destroy()
    }

    @Test fun renderThai() = renderAll("th")
    @Test fun renderEnglish() = renderAll("en")
    @Test fun renderRussian() = renderAll("ru")
    @Test fun renderJapanese() = renderAll("ja")
    @Test fun renderKorean() = renderAll("ko")
    @Test fun renderSpanish() = renderAll("es")
    @Test fun renderBrazilianPortuguese() = renderAll("pt-rBR")
    @Test fun renderFrench() = renderAll("fr")
    @Test fun renderGerman() = renderAll("de")
    @Test fun renderHindi() = renderAll("hi")
    @Test fun renderArabic() = renderAll("ar")
}
