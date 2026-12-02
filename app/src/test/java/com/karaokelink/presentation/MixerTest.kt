package com.karaokelink.presentation

import android.net.wifi.WifiManager
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import com.karaokelink.R
import com.karaokelink.core.network.PlayerHotspotTest
import com.karaokelink.data.SessionRuntime
import com.karaokelink.domain.*
import org.junit.After
import org.junit.Assert.*
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadow.api.Shadow
import org.robolectric.util.ReflectionHelpers

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "th-w393dp-h852dp-xhdpi", shadows = [PlayerHotspotTest.FakeWifi::class,
    PlayerHotspotTest.FakeReservation::class, PlayerHotspotTest.FakeConfiguration::class])
class MixerTest {
    @get:Rule val rule = createEmptyComposeRule()
    private fun s(id: Int, vararg args: Any) = RuntimeEnvironment.getApplication().getString(id, *args)

    @Before fun freshHotspot() {
        // Robolectric creates a new Application per test but does not reset our Kotlin singleton.
        SessionRuntime.stopHotspot()
        ReflectionHelpers.setStaticField(SessionRuntime::class.java, "playerHotspot", null)
        PlayerHotspotTest.FakeWifi.callback = null
        PlayerHotspotTest.FakeWifi.requests = 0
        PlayerHotspotTest.FakeWifi.denied = false
        PlayerHotspotTest.FakeReservation.closed = 0
        shadowOf(RuntimeEnvironment.getApplication()).grantPermissions(android.Manifest.permission.NEARBY_WIFI_DEVICES)
    }
    @After fun releaseHotspot() {
        SessionRuntime.stopHotspot()
        ReflectionHelpers.setStaticField(SessionRuntime::class.java, "playerHotspot", null)
    }

    private fun mixer(channels: List<Channel> = eightChannels()) = Robolectric.buildActivity(TestActivity::class.java).setup().also {
        rule.waitForIdle()
        rule.clickText(s(R.string.start_main))
        it.get().fake.state.value = it.get().fake.state.value.copy(peers = channels.size, channels = channels)
        rule.waitForIdle()
    }

    @Test fun muteAllMicsLeavesMusicAndUnmutesThemAllAgain() {
        val channels = listOf(Channel(1, ChannelKind.MIC, "192.168.1.21"), Channel(2, ChannelKind.MUSIC, "192.168.1.22"),
            Channel(3, ChannelKind.MIC, "192.168.1.23", muted = true))
        val controller = mixer(channels)
        val fake = controller.get().fake
        rule.onNodeWithTag("mute-mics").performScrollTo().assertTextEquals(s(R.string.mute_all_mics))
        rule.clickTag("mute-mics")
        // Only the microphone that was still on; music untouched.
        assertEquals(listOf(1 to true), fake.channelMutes)
        rule.onNodeWithTag("mute-mics").assertTextEquals(s(R.string.unmute_all_mics))
        rule.clickTag("mute-mics")
        assertEquals(listOf(1 to true, 1 to false, 3 to false), fake.channelMutes)
        rule.onNodeWithTag("mute-mics").assertTextEquals(s(R.string.mute_all_mics))
        controller.pause().stop().destroy()
    }
    @Test fun aSenderAtFullScaleShowsTooLoud() {
        val controller = mixer(listOf(Channel(1, ChannelKind.MIC, "192.168.1.21", level = 0.99f), Channel(2, ChannelKind.MIC, "192.168.1.22", level = 0.5f)))
        rule.onNodeWithTag("channel-clipping-1").performScrollTo().assertExists()
        rule.onNodeWithTag("channel-clipping-2").assertDoesNotExist()
        controller.pause().stop().destroy()
    }
    @Test fun getStartedCardGuidesTheFirstUseAndGoesAwayForGood() {
        val controller = Robolectric.buildActivity(TestActivity::class.java).create()
        controller.get().hostSetup = true
        controller.start().resume().visible(); rule.waitForIdle()
        rule.clickText(s(R.string.start_main))
        rule.onNodeWithTag("host-setup").performScrollTo().assertExists()
        for (n in 1..3) rule.onNodeWithTag("host-setup-$n").assertExists()
        // Speaker: to the Settings tab, and back to the card on the Mixer tab.
        rule.clickTag("host-setup-go-1")
        rule.onNodeWithTag("host-setup").assertDoesNotExist()
        rule.clickText(s(R.string.tab_mixer))
        // The first phone connects: done, never again.
        val fake = controller.get().fake
        fake.state.value = fake.state.value.copy(peers = 1, channels = listOf(Channel(1, ChannelKind.MIC, "192.168.1.21")))
        rule.waitForIdle()
        rule.onNodeWithTag("host-setup").assertDoesNotExist()
        assertFalse(controller.get().hostSetupPending())
        controller.pause().stop().destroy()
    }
    @Test fun getStartedCardSkip() {
        val controller = Robolectric.buildActivity(TestActivity::class.java).create()
        controller.get().hostSetup = true
        controller.start().resume().visible(); rule.waitForIdle()
        rule.clickText(s(R.string.start_main))
        rule.clickTag("host-setup-skip")
        rule.onNodeWithTag("host-setup").assertDoesNotExist()
        assertFalse(controller.get().hostSetupPending())
        controller.pause().stop().destroy()
    }
    @Test fun stereoMusicChannelsAreMarked() {
        val channels = listOf(Channel(1, ChannelKind.MIC, "192.168.1.21"),
            Channel(2, ChannelKind.MUSIC, "192.168.1.22", stereo = true), Channel(3, ChannelKind.MUSIC, "192.168.1.23"))
        val controller = mixer(channels)
        rule.onNodeWithTag("channel-stereo-2").performScrollTo().assertExists()
        rule.onNodeWithTag("channel-stereo-1").assertDoesNotExist()
        rule.onNodeWithTag("channel-stereo-3").assertDoesNotExist()
        assertEquals(1, rule.onAllNodesWithText(s(R.string.channel_stereo)).fetchSemanticsNodes().size)
        controller.pause().stop().destroy()
    }

    /** 0.8.4: every strip has a signal light; a poor signal also says what to do. */
    @Test fun signalLightShowsEachChannelsDropouts() {
        val channels = listOf(Channel(1, ChannelKind.MIC, "192.168.1.21"),
            Channel(2, ChannelKind.MIC, "192.168.1.22", signal = com.karaokelink.core.network.LinkQuality.FAIR),
            Channel(3, ChannelKind.MUSIC, "192.168.1.23", signal = com.karaokelink.core.network.LinkQuality.POOR),
            // 0.8.5: a known cause replaces the general advice, also for a yellow light.
            Channel(4, ChannelKind.MUSIC, "192.168.1.24", signal = com.karaokelink.core.network.LinkQuality.FAIR,
                signalCause = com.karaokelink.core.network.LinkCause.WIFI_LATE),
            Channel(5, ChannelKind.MIC, "192.168.1.25", signal = com.karaokelink.core.network.LinkQuality.POOR,
                signalCause = com.karaokelink.core.network.LinkCause.WEAK_WIFI, link = com.karaokelink.core.network.LinkStats(rssi = -81)))
        val controller = mixer(channels)
        rule.onNodeWithTag("channel-signal-1").performScrollTo().assertContentDescriptionEquals(s(R.string.signal_good))
        rule.onNodeWithTag("channel-signal-2").performScrollTo().assertContentDescriptionEquals(s(R.string.signal_fair))
        rule.onNodeWithTag("channel-signal-3").performScrollTo().assertContentDescriptionEquals(s(R.string.signal_poor))
        rule.onNodeWithTag("channel-signal-hint-3").performScrollTo().assertTextEquals(s(R.string.signal_poor_hint))
        rule.onNodeWithTag("channel-signal-hint-4").performScrollTo().assertTextEquals(s(R.string.signal_cause_wifi_late))
        rule.onNodeWithTag("channel-signal-hint-5").performScrollTo().assertTextEquals(s(R.string.signal_cause_weak_wifi, -81))
        rule.onNodeWithTag("channel-signal-hint-1").assertDoesNotExist()
        rule.onNodeWithTag("channel-signal-hint-2").assertDoesNotExist()
        controller.pause().stop().destroy()
    }

    @Test fun feedbackBadgeShowsWhileMicrophoneNotchesAreInUse() {
        val channels = listOf(Channel(1, ChannelKind.MIC, "192.168.1.21", feedbackActive = 3),
            Channel(2, ChannelKind.MIC, "192.168.1.22"),
            Channel(3, ChannelKind.MIC, "192.168.1.23", feedback = false, feedbackActive = 2),
            Channel(4, ChannelKind.MUSIC, "192.168.1.24", feedback = false, feedbackActive = 1, autoLevel = AutoLevel.OFF))
        val controller = mixer(channels)
        val fake = controller.get().fake
        rule.onNodeWithTag("channel-feedback-1").performScrollTo().assertIsDisplayed()
        rule.onNode(hasText(s(R.string.feedback_stopping)) and hasAnyAncestor(hasTestTag("channel-feedback-1")), useUnmergedTree = true)
            .assertExists()
        for (id in 2..4) rule.onNodeWithTag("channel-feedback-$id").assertDoesNotExist()
        assertEquals(1, rule.onAllNodesWithText(s(R.string.feedback_stopping), useUnmergedTree = true).fetchSemanticsNodes().size)
        // It goes away once the notches are released.
        fake.state.value = fake.state.value.copy(channels = fake.state.value.channels.map { it.copy(feedbackActive = 0) })
        rule.waitForIdle()
        rule.onNodeWithTag("channel-feedback-1").assertDoesNotExist()
        controller.pause().stop().destroy()
    }

    @Test fun eightStripsShowKindAddressBufferAndMute() {
        val controller = mixer()
        rule.onNodeWithText(s(R.string.channels_connected, 8, 8)).assertExists()
        for ((index, channel) in eightChannels().withIndex()) {
            rule.onNodeWithTag("channel-${channel.id}").performScrollTo().assertExists()
            rule.onNodeWithText(channel.address, substring = true).assertExists()
            rule.onNodeWithTag("channel-name-${channel.id}", useUnmergedTree = true).assertTextEquals(s(R.string.channel_number, index + 1))
        }
        rule.onNodeWithText(s(R.string.channel_title, 2, s(R.string.source_music)) + " · 192.168.1.22").assertExists()
        rule.onNodeWithText(s(R.string.channel_title, 1, s(R.string.source_mic)) + " · 192.168.1.21").assertExists()
        rule.onNodeWithText(s(R.string.channel_buffer, 11)).assertExists()
        rule.onNodeWithText("150%").assertExists()
        rule.onAllNodesWithText(s(R.string.channel_muted)).assertCountEquals(1)
        rule.onNodeWithTag("channel-empty-1").assertDoesNotExist()
        assertTrue(controller.get().window.attributes.flags and android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON != 0)
        controller.pause().stop().destroy()
    }

    @Test fun emptySlotsWaitForSenders() {
        val controller = mixer(eightChannels().take(2))
        rule.onNodeWithText(s(R.string.channels_title, 2, 8)).assertExists()
        for (n in 3..8) rule.onNodeWithTag("channel-empty-$n").performScrollTo().assertExists()
        rule.onAllNodesWithText(s(R.string.channel_waiting)).assertCountEquals(6)
        controller.pause().stop().destroy()
    }

    @Test fun stripSliderAndMuteCallTheRepository() {
        val controller = mixer()
        val fake = controller.get().fake
        val slider = rule.onNode(SemanticsMatcher.keyIsDefined(SemanticsActions.SetProgress) and hasAnyAncestor(hasTestTag("channel-gain-104")))
        slider.performScrollTo()
        slider.performSemanticsAction(SemanticsActions.SetProgress) { it(1.8f) }
        rule.waitForIdle()
        assertEquals(104, fake.gains.last().first)
        assertEquals(1.8f, fake.gains.last().second, 0.01f)
        rule.onNodeWithText("180%").assertExists()
        rule.clickTag("channel-mute-104")
        assertEquals(104 to true, fake.channelMutes.last())
        rule.onNodeWithTag("channel-mute-104").assertTextContains(s(R.string.channel_unmute))
        rule.clickTag("channel-mute-104")
        assertEquals(104 to false, fake.channelMutes.last())
        assertEquals(Mode.HOST, fake.state.value.mode)
        controller.pause().stop().destroy()
    }

    @Test fun sharedMuteShowsMicOffAndAnOlderPhoneIsMutedHereOnly() {
        val channels = listOf(Channel(1, ChannelKind.MIC, "192.168.1.21", muted = true, mutedBySender = true, synced = true),
            Channel(2, ChannelKind.MIC, "192.168.1.22", muted = true, synced = true),
            Channel(3, ChannelKind.MIC, "192.168.1.23", muted = true),
            Channel(4, ChannelKind.MUSIC, "192.168.1.24", muted = true))
        val controller = mixer(channels)
        val fake = controller.get().fake
        rule.onNode(hasText(s(R.string.channel_mic_off)) and hasAnyAncestor(hasTestTag("channel-mic-off-1")), useUnmergedTree = true).assertExists()
        rule.onNode(hasText(s(R.string.channel_muted)) and hasAnyAncestor(hasTestTag("channel-muted-2")), useUnmergedTree = true).assertExists()
        rule.onNodeWithTag("channel-mic-off-2").assertDoesNotExist()
        rule.onNodeWithTag("channel-muted-here-1").assertDoesNotExist()
        rule.onNodeWithTag("channel-muted-here-2").assertDoesNotExist()
        rule.onNodeWithTag("channel-muted-here-3").performScrollTo().assertTextEquals(s(R.string.channel_muted_here_only))
        rule.onNodeWithTag("channel-muted-here-4").assertDoesNotExist()
        // The same button unmutes the phone's own mute.
        rule.onNodeWithTag("channel-mute-1").performScrollTo().assertTextContains(s(R.string.channel_unmute))
        rule.clickTag("channel-mute-1")
        assertEquals(1 to false, fake.channelMutes.last())
        rule.onNodeWithTag("channel-mic-off-1").assertDoesNotExist()
        controller.pause().stop().destroy()
    }

    @Test fun masterVolumeAndLowLatencyDoNotRestartTheMainDevice() {
        val controller = mixer()
        val fake = controller.get().fake
        val selections = fake.selections
        val master = rule.onNode(SemanticsMatcher.keyIsDefined(SemanticsActions.SetProgress) and hasContentDescription(s(R.string.master_volume)))
        master.performSemanticsAction(SemanticsActions.SetProgress) { it(1.5f) }
        rule.waitForIdle()
        assertEquals(1.5f, fake.mix!!.first, 0.01f)
        rule.clickTag("low-latency")
        assertFalse(fake.fast)
        assertEquals(selections, fake.selections)
        controller.recreate(); rule.waitForIdle()
        rule.onNodeWithTag("low-latency").assertIsOff()
        controller.pause().stop().destroy()
    }

    @Test fun rotationKeepsTabAndMixer() {
        SharedActivity.shared = FakeRepository().apply {
            background = true; state.value = SessionState(mode = Mode.HOST, peers = 8, channels = eightChannels())
        }
        val controller = Robolectric.buildActivity(SharedActivity::class.java).setup()
        rule.waitForIdle()
        rule.clickText(s(R.string.tab_connect))
        rule.onNodeWithTag("hotspot").assertExists()
        val selections = SharedActivity.shared.selections
        controller.recreate(); rule.waitForIdle()
        rule.onNodeWithTag("hotspot").assertExists()
        assertEquals(selections, SharedActivity.shared.selections)
        rule.clickText(s(R.string.tab_mixer))
        rule.onNodeWithTag("channel-101").assertExists()
        controller.pause().stop().destroy()
    }

    @Test fun hotspotShowsQrAndSurvivesActivityDestruction() {
        val controller = mixer()
        val fake = controller.get().fake
        rule.clickText(s(R.string.tab_connect))
        rule.onNodeWithText(s(R.string.hotspot_idle)).assertExists()
        rule.clickTag("hotspot-toggle")
        assertEquals(1, PlayerHotspotTest.FakeWifi.requests)
        requireNotNull(PlayerHotspotTest.FakeWifi.callback).onStarted(Shadow.newInstanceOf(WifiManager.LocalOnlyHotspotReservation::class.java))
        rule.waitForIdle()
        rule.onNodeWithTag("hotspot-qr").performScrollTo().assertExists()
        rule.onNodeWithContentDescription(s(R.string.hotspot_qr_label)).assertExists()
        rule.onNodeWithTag("hotspot-status").assertTextContains("KaraokeLink-Test", substring = true)
        rule.onNodeWithText(s(R.string.hotspot_on)).assertExists()
        val selections = fake.selections
        controller.pause().stop().destroy()
        idle()
        assertEquals("Activity shutdown must not reselect the role", selections, fake.selections)
        assertEquals("Activity shutdown must not close the session-owned hotspot", 0, PlayerHotspotTest.FakeReservation.closed)
        SessionRuntime.stopHotspot()
        assertEquals(1, PlayerHotspotTest.FakeReservation.closed)
    }

    @Test fun shareInternetIsOffByDefaultAndKeepsTheAppHotspot() {
        mixer()
        rule.clickText(s(R.string.tab_connect))
        rule.onNodeWithTag("share-internet").performScrollTo().assertIsOff()
        rule.onNodeWithTag("hotspot-toggle").assertExists()
        rule.onNodeWithTag("open-hotspot-settings").assertDoesNotExist()
        rule.onNodeWithTag("system-hotspot-status").assertDoesNotExist()
        rule.onNodeWithText(s(R.string.hotspot_on)).assertDoesNotExist()
    }

    @Test fun shareInternetStopsTheAppHotspotShowsTheSystemHotspotAndIsRemembered() {
        val controller = mixer()
        rule.clickText(s(R.string.tab_connect))
        rule.clickTag("hotspot-toggle")
        requireNotNull(PlayerHotspotTest.FakeWifi.callback).onStarted(Shadow.newInstanceOf(WifiManager.LocalOnlyHotspotReservation::class.java))
        rule.waitForIdle()
        rule.clickTag("share-internet")
        rule.onNodeWithTag("share-internet").assertIsOn()
        assertEquals("the app hotspot frees the Wi-Fi for the system hotspot", 1, PlayerHotspotTest.FakeReservation.closed)
        rule.onNodeWithTag("hotspot-toggle").assertDoesNotExist()
        // ap0 192.168.43.1 is up and is not the router Wi-Fi (wlan0): the system hotspot.
        rule.onNodeWithTag("system-hotspot-ip").performScrollTo().assertTextEquals("192.168.43.1")
        rule.onNodeWithTag("system-hotspot-qr").assertExists()
        rule.onNodeWithText(s(R.string.system_hotspot_credentials)).assertExists()
        rule.onNodeWithText(s(R.string.hotspot_on)).assertExists()
        rule.clickTag("open-hotspot-settings")
        assertEquals("android.settings.TETHER_SETTINGS", shadowOf(controller.get()).nextStartedActivity.action)
        controller.pause().stop().destroy()
        // Remembered: a new Activity starts with Share internet on.
        val again = Robolectric.buildActivity(TestActivity::class.java).setup()
        rule.waitForIdle()
        rule.clickText(s(R.string.start_main))
        rule.clickText(s(R.string.tab_connect))
        rule.onNodeWithTag("share-internet").performScrollTo().assertIsOn()
        rule.clickTag("share-internet")
        rule.onNodeWithTag("share-internet").assertIsOff()
        rule.onNodeWithTag("hotspot-toggle").assertExists()
        assertEquals("turning Share internet off never starts a hotspot by itself", 1, PlayerHotspotTest.FakeWifi.requests)
        again.pause().stop().destroy()
    }

    @Test fun systemHotspotIsDetectedWhenTheUserTurnsItOnLater() {
        val controller = mixer()
        val activity = controller.get()
        activity.addresses = listOf("rmnet_data0" to "10.71.3.9", "wlan0" to "192.168.1.20")
        activity.refreshNetwork()
        rule.clickText(s(R.string.tab_connect))
        rule.clickTag("share-internet")
        rule.onNodeWithTag("system-hotspot-status").performScrollTo().assertTextEquals(s(R.string.system_hotspot_waiting))
        rule.onNodeWithTag("system-hotspot-qr").assertDoesNotExist()
        // Samsung: the router Wi-Fi is off and the hotspot is swlan0. Found by the periodic check.
        activity.addresses = listOf("rmnet_data0" to "10.71.3.9", "swlan0" to "10.183.52.1")
        activity.stationInterfaces = emptySet()
        shadowOf(android.os.Looper.getMainLooper()).idleFor(java.time.Duration.ofSeconds(3))
        rule.waitForIdle()
        rule.onNodeWithTag("system-hotspot-ip").performScrollTo().assertTextEquals("10.183.52.1")
        rule.onNodeWithTag("system-hotspot-status").assertTextEquals(s(R.string.system_hotspot_on))
        controller.pause().stop().destroy()
    }

    @Test fun screenOffKeepsMainDeviceRunning() {
        val controller = mixer()
        val fake = controller.get().fake
        val selections = fake.selections
        controller.pause().stop()
        assertEquals(0, fake.pauses)
        controller.start().resume().visible()
        assertEquals(selections, fake.selections)
        assertEquals(8, fake.state.value.channels.size)
        controller.pause().stop().destroy()
        assertEquals(0, fake.destructions)
    }
}
