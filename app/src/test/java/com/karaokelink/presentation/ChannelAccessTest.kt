package com.karaokelink.presentation

import android.Manifest
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import com.karaokelink.R
import com.karaokelink.domain.*
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/** Disconnect (with a block) and Ban on the main device, and the sender's countdown. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "en-w393dp-h852dp-xhdpi")
class ChannelAccessTest {
    @get:Rule val rule = createEmptyComposeRule()
    private val app get() = RuntimeEnvironment.getApplication()
    private fun s(id: Int, vararg args: Any) = app.getString(id, *args)
    private val device = "3eb1bd439947"
    private val channels = listOf(Channel(1, ChannelKind.MIC, "192.168.1.21", name = "Nok", deviceId = device),
        Channel(2, ChannelKind.MUSIC, "192.168.1.22"))

    private fun mixer() = Robolectric.buildActivity(TestActivity::class.java).setup().also {
        rule.waitForIdle()
        rule.clickText(s(R.string.start_main))
        it.get().fake.state.value = it.get().fake.state.value.copy(peers = channels.size, channels = channels)
        rule.waitForIdle()
    }
    private fun longPress(id: Int) {
        rule.onNodeWithTag("channel-header-$id").performScrollTo().performTouchInput { longClick() }
        rule.waitForIdle()
    }

    @Test fun longPressOpensTheMenuAndBlockDisconnectsAndListsTheCooldown() {
        val controller = mixer()
        val fake = controller.get().fake
        // TalkBack offers the long-press as a labelled action.
        val header = rule.onNodeWithTag("channel-header-1").fetchSemanticsNode()
        assertEquals(s(R.string.channel_actions_for, "Nok"), header.config[SemanticsActions.OnLongClick].label)
        longPress(1)
        rule.onNodeWithTag("channel-menu-1").assertExists()
        rule.onNodeWithText(s(R.string.ban_device)).assertIsEnabled()
        rule.onNodeWithTag("menu-disconnect").performClick(); rule.waitForIdle()
        for (seconds in DISCONNECT_CHOICES) rule.onNodeWithTag("menu-disconnect-$seconds").assertExists()
        rule.onNodeWithText(s(R.string.disconnect_now)).assertExists()
        rule.onNodeWithText(s(R.string.disconnect_block, 30)).performClick(); rule.waitForIdle()
        assertEquals(listOf(1 to 30), fake.disconnects)
        rule.onNodeWithTag("channel-menu-1").assertDoesNotExist()
        rule.onNodeWithTag("channel-1").assertDoesNotExist()
        // The slot is free; the cooldown is listed with Allow back now.
        rule.onNodeWithTag("cooldowns").performScrollTo().assertExists()
        rule.onNodeWithText(s(R.string.cooldown_blocked, 30), substring = true).assertExists()
        rule.onNodeWithText("Nok").assertExists()
        rule.clickTag("allow-back-1")
        assertEquals(listOf(1), fake.allowed)
        rule.onNodeWithTag("cooldowns").assertDoesNotExist()
        controller.pause().stop().destroy()
    }

    @Test fun banFromTheMenuShowsTheBadgeAndUnbanFromTheMenu() {
        val controller = mixer()
        val fake = controller.get().fake
        longPress(1)
        rule.onNodeWithTag("menu-ban").performClick(); rule.waitForIdle()
        assertEquals(listOf(device to true), fake.bans)
        rule.onNodeWithTag("channel-banned-1").assert(hasAnyDescendant(hasText(s(R.string.channel_banned))))
        longPress(1)
        rule.onNodeWithTag("menu-unban").performClick(); rule.waitForIdle()
        assertEquals(device to false, fake.bans.last())
        rule.onNodeWithTag("channel-banned-1").assertDoesNotExist()
        // A sender that never identified itself can only be disconnected.
        longPress(2)
        rule.onNodeWithTag("menu-ban").assertIsNotEnabled()
        rule.onNodeWithTag("menu-settings").performClick(); rule.waitForIdle()
        rule.onNodeWithTag("channel-sheet").assertExists()
        controller.pause().stop().destroy()
    }

    @Test fun channelSettingsHaveTheSameActions() {
        val controller = mixer()
        val fake = controller.get().fake
        rule.clickTag("channel-settings-1")
        rule.clickTag("channel-tab-device")
        rule.onNodeWithTag("channel-ban").performScrollTo().performClick(); rule.waitForIdle()
        assertEquals(listOf(device to true), fake.bans)
        rule.onNodeWithTag("channel-unban").performScrollTo().assertExists()
        rule.onNodeWithTag("channel-disconnect-0").performScrollTo().performClick(); rule.waitForIdle()
        assertEquals(listOf(1 to 0), fake.disconnects)
        // Disconnecting closes the sheet; "Now" leaves no cooldown.
        rule.onNodeWithTag("channel-sheet").assertDoesNotExist()
        rule.onNodeWithTag("cooldowns").assertDoesNotExist()
        controller.pause().stop().destroy()
    }

    @Test fun rememberedDevicesMarkBannedDevicesWithUnban() {
        val controller = mixer()
        val fake = controller.get().fake
        fake.remembered = listOf(RememberedDevice(device, "Nok", banned = true), RememberedDevice("aaaaaaaaaaaa", "Som"))
        rule.clickText(s(R.string.tab_settings))
        rule.onNodeWithTag("remembered-banned-$device").performScrollTo().assert(hasAnyDescendant(hasText(s(R.string.channel_banned))))
        rule.onNodeWithTag("remembered-banned-aaaaaaaaaaaa").assertDoesNotExist()
        rule.onNodeWithTag("unban-aaaaaaaaaaaa").assertDoesNotExist()
        rule.clickTag("unban-$device")
        assertEquals(listOf(device to false), fake.bans)
        rule.onNodeWithTag("remembered-banned-$device").assertDoesNotExist()
        controller.pause().stop().destroy()
    }

    /** 0.8.4: a dropped connection is retried by itself; a weak Wi-Fi signal is pointed out. */
    @Test fun theSenderShowsReconnectingAndWeakWifi() {
        shadowOf(app).grantPermissions(Manifest.permission.RECORD_AUDIO, Manifest.permission.POST_NOTIFICATIONS)
        val controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        val fake = controller.get().fake
        fake.background = true
        fake.state.value = SessionState(mode = Mode.MIC, peers = 0, reconnecting = true, weakWifi = true)
        rule.waitForIdle()
        rule.onNodeWithText(s(R.string.reconnecting_title)).assertExists()
        rule.onNodeWithText(s(R.string.reconnecting_detail)).assertExists()
        rule.onNodeWithTag("reconnecting-hint").assertTextEquals(s(R.string.reconnecting_hint))
        rule.onNodeWithTag("weak-wifi").assertTextEquals(s(R.string.weak_wifi))
        rule.onNodeWithTag("disconnect").performScrollTo().assertTextEquals(s(R.string.cancel_connection))
        // Back in with a good signal: both notes are gone.
        fake.state.value = fake.state.value.copy(reconnecting = false, peers = 1, weakWifi = false)
        rule.waitForIdle()
        rule.onNodeWithTag("reconnecting-hint").assertDoesNotExist()
        rule.onNodeWithTag("weak-wifi").assertDoesNotExist()
        rule.onNodeWithText(s(R.string.mic_ready)).assertExists()
        // Live with a weak signal: the warning alone.
        fake.state.value = fake.state.value.copy(weakWifi = true)
        rule.waitForIdle()
        rule.onNodeWithTag("weak-wifi").assertExists()
        controller.pause().stop().destroy()
    }

    @Test fun theSenderCountsDownAndShowsItReconnectsByItself() {
        shadowOf(app).grantPermissions(Manifest.permission.RECORD_AUDIO, Manifest.permission.POST_NOTIFICATIONS)
        val controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        val fake = controller.get().fake
        fake.background = true
        fake.state.value = SessionState(mode = Mode.MIC, peers = 0, rejoinIn = 23)
        rule.waitForIdle()
        rule.onNodeWithText(s(R.string.rejoin_title)).assertExists()
        rule.onNodeWithText(s(R.string.rejoin_countdown, 23)).assertExists()
        rule.onNodeWithTag("rejoin-hint").assertTextEquals(s(R.string.rejoin_hint))
        fake.state.value = fake.state.value.copy(rejoinIn = 22)
        rule.waitForIdle()
        rule.onNodeWithText(s(R.string.rejoin_countdown, 22)).assertExists()
        // Back in: the countdown is gone.
        fake.state.value = fake.state.value.copy(rejoinIn = null, peers = 1)
        rule.waitForIdle()
        rule.onNodeWithTag("rejoin-hint").assertDoesNotExist()
        rule.onNodeWithText(s(R.string.rejoin_countdown, 22)).assertDoesNotExist()
        controller.pause().stop().destroy()
    }
}
