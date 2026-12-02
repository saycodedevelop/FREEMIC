package com.karaokelink.presentation

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import com.karaokelink.R
import com.karaokelink.domain.*
import com.karaokelink.presentation.ui.KlTheme
import java.lang.reflect.Proxy
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.android.controller.ActivityController
import org.robolectric.annotation.Config

/** 0.7: key change of music channels and recording of the main device's mix. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "th-w393dp-h852dp-xhdpi")
class KeyAndRecordingTest {
    @get:Rule val rule = createEmptyComposeRule()
    private fun s(id: Int, vararg args: Any) = RuntimeEnvironment.getApplication().getString(id, *args)

    private val mic = Channel(11, ChannelKind.MIC, "192.168.1.21", name = "Galaxy A54", deviceId = "3eb1bd439947")
    private val stereo = Channel(12, ChannelKind.MUSIC, "192.168.1.22", stereo = true)

    private fun mixer(vararg channels: Channel): ActivityController<SharedActivity> {
        SharedActivity.shared = FakeRepository().apply {
            background = true; state.value = SessionState(mode = Mode.HOST, peers = channels.size, channels = channels.toList())
        }
        return Robolectric.buildActivity(SharedActivity::class.java).setup().also { rule.waitForIdle() }
    }
    private val fake get() = SharedActivity.shared
    private fun update(change: (SessionState) -> SessionState) { fake.state.value = change(fake.state.value); rule.waitForIdle() }

    @Test fun labelsAndTimes() {
        assertEquals("0", keyLabel(0))
        assertEquals("+2", keyLabel(2))
        assertEquals("−3", keyLabel(-3))
        assertEquals("00:00", recordingTime(0))
        assertEquals("01:15", recordingTime(75))
        assertEquals("59:59", recordingTime(3599))
        assertEquals("1:00:00", recordingTime(3600))
        assertEquals("1:02:05", recordingTime(3725))
        assertEquals("00:00", recordingTime(-4))
    }

    @Test fun keyControlCallsTheRepositoryClampsAndShowsABadge() {
        val controller = mixer(mic, stereo)
        rule.onNodeWithTag("channel-key-12").assertDoesNotExist()
        rule.clickTag("channel-settings-12")
        rule.onNodeWithText(s(R.string.channel_key_hint)).performScrollTo().assertExists()
        rule.onNodeWithTag("channel-key-value").assertTextEquals("0")
        rule.onNodeWithTag("channel-key-reset").assertDoesNotExist()
        rule.clickTag("channel-key-up")
        rule.clickTag("channel-key-up")
        assertEquals(listOf(12 to 1, 12 to 2), fake.pitches)
        rule.onNodeWithTag("channel-key-value").assertTextEquals("+2")
        rule.onNodeWithTag("channel-key-12").onChild().assertTextEquals(s(R.string.channel_key_badge, "+2"))
        rule.clickTag("channel-key-reset")
        assertEquals(12 to 0, fake.pitches.last())
        rule.onNodeWithTag("channel-key-12").assertDoesNotExist()
        rule.onNodeWithTag("channel-key-reset").assertDoesNotExist()
        rule.clickTag("channel-key-down")
        assertEquals(12 to -1, fake.pitches.last())
        rule.onNodeWithTag("channel-key-value").assertTextEquals("−1")

        // At the limits the button is disabled, so nothing outside -6..6 is ever sent.
        update { it.copy(channels = it.channels.map { c -> if (c.id == 12) c.copy(pitch = 6) else c }) }
        rule.onNodeWithTag("channel-key-up").assertIsNotEnabled()
        rule.onNodeWithTag("channel-key-down").assertIsEnabled()
        update { it.copy(channels = it.channels.map { c -> if (c.id == 12) c.copy(pitch = -6) else c }) }
        rule.onNodeWithTag("channel-key-value").assertTextEquals("−6")
        rule.onNodeWithTag("channel-key-down").assertIsNotEnabled()
        rule.onNodeWithTag("channel-key-12").onChild().assertTextEquals(s(R.string.channel_key_badge, "−6"))
        val sent = fake.pitches.size
        rule.onNodeWithTag("channel-key-down").performClick(); rule.waitForIdle()
        assertEquals(sent, fake.pitches.size)
        assertTrue(fake.pitches.all { it.second in -6..6 })

        // Reset channel (Device tab) restores the original key too.
        rule.clickTag("channel-tab-device")
        rule.clickTag("channel-reset")
        assertEquals(0, fake.state.value.channels.first { it.id == 12 }.pitch)
        controller.pause().stop().destroy()
    }

    @Test fun keyIsHiddenForMicrophones() {
        val controller = mixer(mic, stereo)
        rule.clickTag("channel-settings-11")
        rule.onNodeWithTag("channel-key").assertDoesNotExist()
        rule.clickTag("channel-tab-device")
        rule.onNodeWithTag("channel-latency").assertExists()
        rule.onNodeWithTag("channel-key").assertDoesNotExist()
        rule.onNodeWithText(s(R.string.channel_key_hint)).assertDoesNotExist()
        assertTrue(fake.pitches.isEmpty())
        controller.pause().stop().destroy()
    }

    @Test fun rememberedSummaryIncludesTheKey() {
        val controller = mixer(mic)
        fake.remembered = listOf(RememberedDevice("3eb1bd439947", "Galaxy A54", pitch = -2),
            RememberedDevice("a1b2c3d4e5f6", "Tab", vocalRemoval = true, pitch = 3), RememberedDevice("0f0f0f0f0f0f", "Flat"))
        rule.clickText(s(R.string.tab_settings))
        val plain = s(R.string.remembered_summary, "100%", "0 dB", "0 dB", "0%")
        rule.onNodeWithTag("remembered-summary-3eb1bd439947").performScrollTo()
            .assertTextEquals(plain + " · " + s(R.string.channel_key_badge, "−2"))
        rule.onNodeWithTag("remembered-summary-a1b2c3d4e5f6")
            .assertTextEquals(plain + " · " + s(R.string.vocal_removal) + " · " + s(R.string.channel_key_badge, "+3"))
        rule.onNodeWithTag("remembered-summary-0f0f0f0f0f0f").assertTextEquals(plain)
        controller.pause().stop().destroy()
    }

    @Test fun recordStartShowsElapsedTimeAndStopShowsTheSavedFile() {
        val controller = mixer(mic)
        rule.onNodeWithText(s(R.string.record_hint)).assertExists()
        rule.onNodeWithTag("record-start").assertIsEnabled().assertTextEquals(s(R.string.record_start))
        rule.clickTag("record-start")
        assertEquals(1, fake.recordingStarts)
        rule.onNodeWithTag("record-start").assertDoesNotExist()
        rule.onNodeWithTag("record-elapsed").assertTextEquals(s(R.string.record_active, "00:00"))
        update { it.copy(recording = it.recording.copy(seconds = 75)) }
        rule.onNodeWithTag("record-elapsed").assertTextEquals(s(R.string.record_active, "01:15"))
        update { it.copy(recording = it.recording.copy(seconds = 3725)) }
        rule.onNodeWithTag("record-elapsed").assertTextEquals(s(R.string.record_active, "1:02:05"))
        rule.onNodeWithTag("record-saved").assertDoesNotExist()
        rule.clickTag("record-stop")
        assertEquals(1, fake.recordingStops)
        rule.onNodeWithTag("record-elapsed").assertDoesNotExist()
        rule.onNodeWithTag("record-saved").assertTextEquals(s(R.string.record_saved, "KaraokeLink-20261201-203000.m4a"))
        rule.onNodeWithText(s(R.string.record_hint)).assertDoesNotExist()
        // A new take replaces the message.
        fake.nextRecording = "KaraokeLink-20261201-210000.m4a"
        rule.clickTag("record-start")
        rule.onNodeWithTag("record-saved").assertDoesNotExist()
        rule.clickTag("record-stop")
        rule.onNodeWithTag("record-saved").assertTextEquals(s(R.string.record_saved, "KaraokeLink-20261201-210000.m4a"))
        controller.pause().stop().destroy()
    }

    @Test fun recordingErrorsAreTranslated() {
        val controller = mixer(mic)
        fun show(recording: Recording) = update { it.copy(recording = recording) }
        show(Recording(RecordingState.ERROR, "KaraokeLink-20261201-203000.m4a", 600, RecordingError.NO_SPACE))
        rule.onNodeWithTag("record-error").assertTextEquals(s(R.string.record_error_space))
        // The take was finalized while there was room: the file is still announced.
        rule.onNodeWithTag("record-saved").assertTextEquals(s(R.string.record_saved, "KaraokeLink-20261201-203000.m4a"))
        rule.onNodeWithTag("record-start").assertIsEnabled()
        show(Recording(RecordingState.ERROR, null, 0, RecordingError.STORAGE))
        rule.onNodeWithTag("record-error").assertTextEquals(s(R.string.record_error_storage))
        rule.onNodeWithTag("record-saved").assertDoesNotExist()
        show(Recording(RecordingState.ERROR, null, 0, RecordingError.ENCODER))
        rule.onNodeWithTag("record-error").assertTextEquals(s(R.string.record_error_encoder))
        // Retrying clears the error.
        rule.clickTag("record-start")
        rule.onNodeWithTag("record-error").assertDoesNotExist()
        rule.onNodeWithTag("record-elapsed").assertExists()
        controller.pause().stop().destroy()
    }

    @Test fun recordIsDisabledWhileNotHosting() {
        val controller = mixer(mic)
        rule.onNodeWithTag("record-start").assertIsEnabled()
        // The audio engine failed.
        update { it.copy(engineError = true) }
        rule.onNodeWithTag("record-start").assertIsNotEnabled()
        rule.onNodeWithTag("record-start").performClick(); rule.waitForIdle()
        assertEquals(0, fake.recordingStarts)
        // The main device is not running (no service owns the session).
        fake.background = false
        update { it.copy(engineError = false) }
        rule.onNodeWithTag("record-start").assertIsNotEnabled()
        fake.background = true
        update { it.copy(peers = 2) }
        rule.onNodeWithTag("record-start").assertIsEnabled()
        controller.pause().stop().destroy()
    }
}

/** Android 9 keeps recordings in the app's own folder: the saved message says so. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "en-w393dp-h852dp-xhdpi")
class RecordingFolderTest {
    @get:Rule val rule = createComposeRule()
    private val actions: AppActions = Proxy.newProxyInstance(AppActions::class.java.classLoader, arrayOf(AppActions::class.java)) { proxy, method, args ->
        when (method.name) {
            "equals" -> proxy === args?.get(0)
            "hashCode" -> System.identityHashCode(proxy)
            "toString" -> "actions"
            // Boolean questions (e.g. hostSetupPending) answer no.
            else -> if (method.returnType == Boolean::class.javaPrimitiveType) false else null
        }
    } as AppActions

    @Test fun savedMessageNamesTheAppFolderOnAndroid9() {
        val app = RuntimeEnvironment.getApplication()
        val session = SessionState(mode = Mode.HOST, recording = Recording(RecordingState.IDLE, "KaraokeLink-20261201-203000.m4a", 42))
        rule.setContent { KlTheme { MixerScreen(AppUiState(session, background = true, sharedMusicFolder = false), actions, {}, {}) } }
        rule.onNodeWithTag("record-saved").assertTextEquals(app.getString(R.string.record_saved_app, "KaraokeLink-20261201-203000.m4a"))
        assertTrue(app.getString(R.string.record_saved_app, "x").contains("Android/data/com.karaokelink/files/Music/KaraokeLink"))
    }
}
