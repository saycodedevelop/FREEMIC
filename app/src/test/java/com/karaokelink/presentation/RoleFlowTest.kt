package com.karaokelink.presentation

import android.Manifest
import android.app.Activity
import android.content.Intent
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import com.karaokelink.R
import com.karaokelink.domain.*
import com.karaokelink.service.MusicCaptureService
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
import org.robolectric.android.controller.ActivityController
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "th-w393dp-h852dp-xhdpi")
class RoleFlowTest {
    @get:Rule val rule = createEmptyComposeRule()
    private lateinit var controller: ActivityController<TestActivity>
    private val activity get() = controller.get()
    private fun s(id: Int, vararg args: Any) = activity.getString(id, *args)

    @Before fun launch() {
        shadowOf(RuntimeEnvironment.getApplication()).grantPermissions(Manifest.permission.RECORD_AUDIO, Manifest.permission.POST_NOTIFICATIONS)
        controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        rule.waitForIdle()
    }
    @After fun close() { MusicCaptureService.grant = null; controller.pause().stop().destroy() }

    @Test fun startScreenOffersBothRolesInThai() {
        assertEquals("เครื่องหลัก", s(R.string.role_main))
        assertEquals("เครื่องส่งเสียง", s(R.string.role_sender))
        rule.onNodeWithText("ใช้เป็นเครื่องหลัก").assertIsDisplayed()
        rule.onNodeWithText("ใช้เป็นเครื่องส่งเสียง").assertIsDisplayed()
        for (tag in listOf("user-manual", "changelog", "about", "language-picker")) rule.onNodeWithTag(tag).assertExists()
    }

    @Test fun mainDeviceStartsHostAndBackAsksBeforeStopping() {
        rule.clickText(s(R.string.start_main))
        assertEquals(Mode.HOST, activity.fake.state.value.mode)
        rule.onNodeWithTag("session-status").assertExists()
        rule.onNodeWithText(s(R.string.main_ready)).assertExists()
        // Back opens the confirmation; "keep running" keeps the main device.
        activity.onBackPressedDispatcher.onBackPressed(); rule.waitForIdle()
        rule.clickText(s(R.string.keep_running))
        assertEquals(Mode.HOST, activity.fake.state.value.mode)
        rule.clickTag("stop-main")
        rule.clickText(s(R.string.stop_and_home))
        assertEquals(Mode.HOME, activity.fake.state.value.mode)
        rule.onNodeWithText(s(R.string.start_main)).assertExists()
    }

    @Test fun senderChoosesMicrophoneThenDiscoversAndConnects() {
        rule.clickText(s(R.string.start_sender))
        rule.onNodeWithText(s(R.string.source_title)).assertExists()
        assertEquals(Mode.HOME, activity.fake.state.value.mode)
        rule.clickText(s(R.string.choose_mic))
        assertEquals(Mode.MIC, activity.fake.state.value.mode)
        rule.onNodeWithText(s(R.string.sending_as, s(R.string.source_mic))).assertExists()
        rule.onNodeWithText(s(R.string.no_mains)).assertExists()
        activity.fake.state.value = activity.fake.state.value.copy(hosts = listOf(Host("192.168.1.5", "Pixel 8", 0)))
        rule.waitForIdle()
        rule.clickText(s(R.string.connect_host, "Pixel 8"))
        assertEquals(listOf("192.168.1.5" to ChannelKind.MIC), activity.fake.connects)
        assertEquals(0, activity.consentRequests)
    }

    @Test fun connectByIpValidatesBeforeConnecting() {
        activity.fake.state.value = SessionState(mode = Mode.MIC); rule.waitForIdle()
        rule.clickText("+ " + s(R.string.connect_ip))
        rule.onNodeWithTag("ip-input").performTextInput("192.168.1")
        rule.clickText(s(R.string.connect_this_ip))
        rule.onNodeWithText(s(R.string.ip_invalid)).assertExists()
        assertTrue(activity.fake.connects.isEmpty())
        rule.onNodeWithTag("ip-input").performTextClearance()
        rule.onNodeWithTag("ip-input").performTextInput("192.168.1.10")
        rule.clickText(s(R.string.connect_this_ip))
        assertEquals(listOf("192.168.1.10" to ChannelKind.MIC), activity.fake.connects)
    }

    @Test fun musicSenderAsksForCaptureConsentAndConnectsAsMusic() {
        rule.clickText(s(R.string.start_sender))
        rule.clickText(s(R.string.choose_music))
        assertEquals(Mode.MIC, activity.fake.state.value.mode)
        rule.onNodeWithText(s(R.string.sending_as, s(R.string.source_music))).assertExists()
        rule.onNodeWithText(s(R.string.capture_consent_hint)).assertExists()
        activity.fake.state.value = activity.fake.state.value.copy(hosts = listOf(Host("192.168.1.5", "PC", 0)))
        rule.waitForIdle()
        rule.clickText(s(R.string.connect_host, "PC"))
        assertEquals(1, activity.consentRequests)
        assertTrue("No connection before consent", activity.fake.connects.isEmpty())
        activity.onCaptureResult(Activity.RESULT_OK, Intent("consent"))
        rule.waitForIdle()
        assertEquals(listOf("192.168.1.5" to ChannelKind.MUSIC), activity.fake.connects)
        assertEquals("consent", MusicCaptureService.grant?.data?.action)
    }

    @Test fun deniedCaptureConsentExplainsAndDoesNotConnect() {
        rule.clickText(s(R.string.start_sender))
        rule.clickText(s(R.string.choose_music))
        activity.fake.state.value = activity.fake.state.value.copy(hosts = listOf(Host("192.168.1.5", "PC", 0)))
        rule.waitForIdle()
        rule.clickText(s(R.string.connect_host, "PC"))
        activity.onCaptureResult(Activity.RESULT_CANCELED, null)
        rule.waitForIdle()
        assertTrue(activity.fake.connects.isEmpty())
        assertNull(MusicCaptureService.grant)
        rule.onNodeWithTag("capture-denied").assertExists()
        rule.onNodeWithText(s(R.string.capture_denied)).assertExists()
    }

    @Test fun backFromSenderReturnsThroughSourceChoiceToStart() {
        rule.clickText(s(R.string.start_sender))
        rule.clickText(s(R.string.choose_mic))
        activity.onBackPressedDispatcher.onBackPressed(); rule.waitForIdle()
        assertEquals(Mode.HOME, activity.fake.state.value.mode)
        rule.onNodeWithText(s(R.string.source_title)).assertExists()
        activity.onBackPressedDispatcher.onBackPressed(); rule.waitForIdle()
        rule.onNodeWithText(s(R.string.start_main)).assertExists()
    }
}

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [28], qualifiers = "en-w393dp-h852dp-xhdpi")
class MusicNeedsAndroid10Test {
    @get:Rule val rule = createEmptyComposeRule()

    @Test fun musicSourceIsDisabledWithExplanationBelowAndroid10() {
        shadowOf(RuntimeEnvironment.getApplication()).grantPermissions(Manifest.permission.RECORD_AUDIO)
        val controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        val activity = controller.get()
        rule.waitForIdle()
        rule.clickText(activity.getString(R.string.start_sender))
        rule.onNodeWithText(activity.getString(R.string.choose_music)).assertIsNotEnabled()
        rule.onNodeWithTag("source-music-note").assertExists()
        rule.onNodeWithText(activity.getString(R.string.music_requires_android10, android.os.Build.VERSION.RELEASE)).assertExists()
        rule.onNodeWithText(activity.getString(R.string.choose_mic)).assertIsEnabled()
        activity.chooseSource(ChannelKind.MUSIC)
        rule.waitForIdle()
        assertEquals(Mode.HOME, activity.fake.state.value.mode)
        controller.pause().stop().destroy()
    }
}
