package com.karaokelink.presentation

import android.Manifest
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import com.karaokelink.R
import com.karaokelink.domain.*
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

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "th-w393dp-h852dp-xhdpi")
class SenderTest {
    @get:Rule val rule = createEmptyComposeRule()
    private val app get() = RuntimeEnvironment.getApplication()
    private fun s(id: Int, vararg args: Any) = app.getString(id, *args)
    private fun meterLevel() = rule.onNodeWithTag("level-meter").fetchSemanticsNode()
        .config[SemanticsProperties.ProgressBarRangeInfo].current

    @Before fun permissions() {
        shadowOf(app).grantPermissions(Manifest.permission.RECORD_AUDIO, Manifest.permission.POST_NOTIFICATIONS)
    }

    @Test fun muteTogglesWithoutLeavingTheMicrophoneScreen() {
        val controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        val fake = controller.get().fake
        fake.background = true
        fake.state.value = SessionState(mode = Mode.MIC, peers = 1, vu = 0.5f)
        rule.waitForIdle()
        val selections = fake.selections
        assertTrue(meterLevel() > 0f)
        rule.onNodeWithTag("discovery").assertDoesNotExist()
        rule.clickText("ปิดเสียงไมค์")
        assertTrue(fake.state.value.micMuted)
        assertEquals(Mode.MIC, fake.state.value.mode)
        assertEquals(1, fake.state.value.peers)
        assertEquals(selections, fake.selections)
        rule.onNodeWithTag("microphone-session").assertExists()
        rule.onNodeWithText("ปิดเสียงไมค์อยู่").assertExists()
        rule.onNodeWithTag("level-label").assertTextEquals("ระดับเสียงไมค์ขาเข้า • ปิดเสียงอยู่")
        assertEquals(0f, meterLevel())
        rule.onNodeWithTag("disconnect").assertExists()
        rule.clickText("เปิดเสียงไมค์")
        assertFalse(fake.state.value.micMuted)
        rule.onNodeWithTag("level-label").assertTextEquals("ระดับเสียงไมค์ขาเข้า")
        assertTrue(meterLevel() > 0f)
        assertEquals(2, fake.mutes)
        controller.pause().stop().destroy()
    }

    @Test fun muteFromTheMainDeviceIsShownAndThePhoneCanUnmute() {
        val controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        val fake = controller.get().fake
        fake.background = true
        fake.state.value = SessionState(mode = Mode.MIC, peers = 1, vu = 0.5f, micMuted = true, micMutedByHost = true)
        rule.waitForIdle()
        rule.onNodeWithTag("muted-by-main").assertTextEquals(
            RuntimeEnvironment.getApplication().getString(com.karaokelink.R.string.mic_muted_by_main))
        rule.onNodeWithTag("level-label").assertTextEquals("ระดับเสียงไมค์ขาเข้า • ปิดเสียงอยู่")
        rule.clickText("เปิดเสียงไมค์")
        assertFalse(fake.state.value.micMuted)
        rule.onNodeWithTag("muted-by-main").assertDoesNotExist()
        // Muted on the phone itself: no "by the main device".
        fake.state.value = fake.state.value.copy(micMuted = true, micMutedByHost = false)
        rule.waitForIdle()
        rule.onNodeWithTag("muted-by-main").assertDoesNotExist()
        controller.pause().stop().destroy()
    }

    @Test fun yourVoiceShowsTheChannelOnTheMainDeviceOrAHint() {
        val app = RuntimeEnvironment.getApplication()
        val controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        val fake = controller.get().fake
        fake.background = true
        // An older main device: no sliders, just where to adjust.
        fake.state.value = SessionState(mode = Mode.MIC, peers = 1, vu = 0.5f)
        rule.waitForIdle()
        rule.onNodeWithTag("mic-controls").performScrollTo()
        rule.onNodeWithText(app.getString(com.karaokelink.R.string.adjust_on_main)).assertExists()
        rule.onNodeWithTag("own-gain").assertDoesNotExist()
        // A 0.7 main device shares the channel but has no echo: no echo slider.
        fake.state.value = fake.state.value.copy(ownChannel = ChannelMix(gain = 1.5f, bass = 3f, treble = -2f, reverb = 0.25f))
        rule.waitForIdle()
        rule.onNodeWithTag("own-echo").assertDoesNotExist()
        rule.onNodeWithTag("own-presets").assertDoesNotExist() // presets need the echo
        // A 0.8 main device: the echo too.
        fake.state.value = fake.state.value.copy(ownChannel = ChannelMix(gain = 1.5f, bass = 3f, treble = -2f, reverb = 0.25f, echo = 0.1f))
        rule.waitForIdle()
        rule.onNodeWithTag("own-echo").performScrollTo().assertExists()
        rule.onNodeWithText("10%").assertExists()
        val echo = rule.onNode(SemanticsMatcher.keyIsDefined(SemanticsActions.SetProgress) and hasAnyAncestor(hasTestTag("own-echo")))
        echo.performSemanticsAction(SemanticsActions.SetProgress) { it(0.45f) }
        rule.waitForIdle()
        assertEquals(0.45f, fake.ownEchoes.last(), 0.01f)
        // 0.8.1: presets on the phone, one request with the four values; the matching chip is selected.
        rule.onNodeWithTag("own-preset-natural").performScrollTo().assertIsNotSelected()
        rule.clickTag("own-preset-karaoke")
        assertEquals(listOf(null, 2f, 3f, 0.25f, 0.35f), fake.ownRequests.last())
        rule.onNodeWithTag("own-preset-karaoke").assertIsSelected()
        rule.onNodeWithText(app.getString(com.karaokelink.R.string.own_channel_hint)).assertExists()
        rule.onNodeWithText("150%").assertExists()
        rule.onNodeWithText("25%").assertExists()
        val slider = rule.onNode(SemanticsMatcher.keyIsDefined(SemanticsActions.SetProgress) and hasAnyAncestor(hasTestTag("own-reverb")))
        slider.performScrollTo()
        slider.performSemanticsAction(SemanticsActions.SetProgress) { it(0.6f) }
        rule.waitForIdle()
        assertEquals(listOf(null, null, null, 0.6f), fake.ownChannel.last().map { it?.let { v -> Math.round(v * 100) / 100f } })
        // The main device moved the volume: the slider follows.
        fake.state.value = fake.state.value.copy(ownChannel = fake.state.value.ownChannel!!.copy(gain = 0.5f))
        rule.waitForIdle()
        rule.onNodeWithText("50%").assertExists()
        controller.pause().stop().destroy()
    }

    @Test fun latencyMeasurementOnTheMainDeviceShowsAHoldStillHint() {
        val controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        val fake = controller.get().fake
        fake.background = true
        fake.state.value = SessionState(mode = Mode.MIC, peers = 1, vu = 0.5f)
        rule.waitForIdle()
        rule.onNodeWithTag("latency-sender-hint").assertDoesNotExist()
        fake.state.value = fake.state.value.copy(measuring = true)
        rule.waitForIdle()
        rule.onNodeWithTag("latency-sender-hint").assertTextEquals(
            RuntimeEnvironment.getApplication().getString(com.karaokelink.R.string.latency_sender_hint))
        fake.state.value = fake.state.value.copy(measuring = false)
        rule.waitForIdle()
        rule.onNodeWithTag("latency-sender-hint").assertDoesNotExist()
        controller.pause().stop().destroy()
    }

    @Test fun mutedStateAndOpenSheetSurviveRecreation() {
        SharedActivity.shared = FakeRepository().apply { background = true; state.value = SessionState(mode = Mode.MIC, peers = 1) }
        val controller = Robolectric.buildActivity(SharedActivity::class.java).setup()
        rule.waitForIdle()
        rule.clickText("ปิดเสียงไมค์")
        rule.clickTag("mic-settings")
        rule.onNodeWithTag("settings-sheet").assertExists()
        controller.recreate()
        rule.waitForIdle()
        rule.onNodeWithText("เปิดเสียงไมค์").assertExists()
        rule.onNodeWithTag("settings-sheet").assertExists()
        assertTrue(SharedActivity.shared.state.value.micMuted)
        assertEquals(1, SharedActivity.shared.state.value.peers)
        controller.pause().stop().destroy()
    }

    @Test fun disconnectReturnsToDiscovery() {
        val controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        val fake = controller.get().fake
        fake.background = true
        fake.state.value = SessionState(mode = Mode.MIC, peers = 1)
        rule.waitForIdle()
        rule.clickTag("disconnect")
        assertFalse(fake.background)
        assertEquals(0, fake.state.value.peers)
        rule.onNodeWithTag("discovery").assertExists()
        rule.onNodeWithTag("microphone-session").assertDoesNotExist()
        controller.pause().stop().destroy()
    }

    @Test fun searchingWithoutMainDevicesExplainsTheNoInternetPrompt() {
        val controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        controller.get().fake.state.value = SessionState(mode = Mode.MIC)
        rule.waitForIdle()
        rule.onNodeWithTag("no-internet-tip").performScrollTo().assertTextEquals(s(R.string.no_internet_tip))
        controller.get().fake.state.value = SessionState(mode = Mode.MIC, hosts = listOf(Host("192.168.43.1", "Galaxy A54", 0)))
        rule.waitForIdle()
        rule.onNodeWithTag("no-internet-tip").assertDoesNotExist()
        controller.pause().stop().destroy()
    }

    @Test fun changeMainDeviceShowsDiscoveryWhileLive() {
        val controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        val fake = controller.get().fake
        fake.background = true
        fake.state.value = SessionState(mode = Mode.MIC, peers = 1)
        rule.waitForIdle()
        rule.clickText(s(R.string.change_main))
        rule.onNodeWithTag("discovery").assertExists()
        rule.clickText(s(R.string.hide_mains))
        rule.onNodeWithTag("discovery").assertDoesNotExist()
        controller.pause().stop().destroy()
    }

    @Test fun liveMusicShowsMusicControlsAndSilenceHint() {
        val controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        val fake = controller.get().fake
        fake.background = true
        fake.state.value = SessionState(mode = Mode.MIC, kind = ChannelKind.MUSIC, peers = 1, vu = 0.4f)
        rule.waitForIdle()
        rule.onNodeWithTag("music-session").assertExists()
        rule.onNodeWithText(s(R.string.music_ready)).assertExists()
        rule.onNodeWithText(s(R.string.music_hint)).assertExists()
        rule.onNodeWithTag("mic-settings").assertDoesNotExist()
        rule.onNodeWithTag("music-silent").assertDoesNotExist()
        rule.clickText(s(R.string.mute_music))
        assertTrue(fake.state.value.micMuted)
        rule.onNodeWithText(s(R.string.music_muted)).assertExists()
        rule.onNodeWithTag("level-label").assertTextEquals(s(R.string.music_level_muted))
        rule.clickText(s(R.string.unmute_music))
        // Live but silent for a while: an app probably blocks capture.
        fake.state.value = fake.state.value.copy(vu = 0f)
        rule.mainClock.advanceTimeBy(SILENCE_HINT_MS + 500)
        rule.waitForIdle()
        rule.onNodeWithTag("music-silent").assertExists()
        fake.state.value = fake.state.value.copy(vu = 0.3f)
        rule.waitForIdle()
        rule.onNodeWithTag("music-silent").assertDoesNotExist()
        controller.pause().stop().destroy()
    }

    @Test fun musicLiveScreenOffersSilencingThePhoneAndShowsTheResult() {
        val settings = com.karaokelink.service.SpeakerPreferences(app)
        settings.preferences.edit().clear().commit()
        val controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        val fake = controller.get().fake
        fake.background = true
        fake.state.value = SessionState(mode = Mode.MIC, kind = ChannelKind.MUSIC, peers = 1, vu = 0.4f,
            stereo = true, speaker = SpeakerSilence.CHECKING)
        rule.waitForIdle()
        rule.onNodeWithTag("music-stereo").assertExists()
        rule.onNodeWithTag("silence-phone").performScrollTo().assertIsOn()
        rule.onNodeWithText(s(R.string.speaker_toggle)).assertExists()
        rule.onNodeWithTag("speaker-checking").assertTextEquals(s(R.string.speaker_checking))
        for ((state, text) in listOf(SpeakerSilence.SILENCED to R.string.speaker_silenced,
                SpeakerSilence.CAPTURE_MUTED to R.string.speaker_capture_muted,
                SpeakerSilence.UNAVAILABLE to R.string.speaker_unavailable, SpeakerSilence.MANUAL to R.string.speaker_manual)) {
            fake.state.value = fake.state.value.copy(speaker = state)
            rule.waitForIdle()
            rule.onNodeWithTag("speaker-" + state.name.lowercase()).assertTextEquals(s(text))
        }
        // Switching it off persists, hides the result and lets the service restore the volume.
        rule.clickTag("silence-phone")
        rule.onNodeWithTag("silence-phone").assertIsOff()
        rule.onNodeWithTag("speaker-manual").assertDoesNotExist()
        assertFalse(settings.enabled)
        // Switching it on again means: check this phone again.
        settings.verdict = com.karaokelink.service.SpeakerSilencer.Verdict.CAPTURE_MUTED
        rule.clickTag("silence-phone")
        rule.onNodeWithTag("silence-phone").assertIsOn()
        assertTrue(settings.enabled)
        assertEquals(com.karaokelink.service.SpeakerSilencer.Verdict.UNKNOWN, settings.verdict)
        // The choice survives recreation.
        rule.clickTag("silence-phone")
        controller.recreate()
        controller.get().fake.background = true
        controller.get().fake.state.value = SessionState(mode = Mode.MIC, kind = ChannelKind.MUSIC, peers = 1, vu = 0.4f)
        rule.waitForIdle()
        rule.onNodeWithTag("silence-phone").performScrollTo().assertIsOff()
        // Microphones and mono sessions show neither the toggle nor the stereo badge.
        controller.get().fake.state.value = SessionState(mode = Mode.MIC, peers = 1)
        rule.waitForIdle()
        rule.onNodeWithTag("silence-phone").assertDoesNotExist()
        rule.onNodeWithTag("music-stereo").assertDoesNotExist()
        controller.pause().stop().destroy()
        settings.preferences.edit().clear().commit()
    }

    @Test fun musicToAnOldMainDeviceAsksToUpdateIt() {
        val controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        val fake = controller.get().fake
        fake.state.value = SessionState(mode = Mode.MIC, kind = ChannelKind.MUSIC, status = "Host ไม่ตอบกลับ กรุณาเชื่อมต่อใหม่")
        rule.waitForIdle()
        rule.onNodeWithText(s(R.string.music_update_main)).assertExists()
        fake.state.value = SessionState(mode = Mode.MIC, kind = ChannelKind.MUSIC, captureIssue = CaptureIssue.STOPPED)
        rule.waitForIdle()
        rule.onNodeWithText(s(R.string.capture_stopped)).assertExists()
        controller.pause().stop().destroy()
    }

    @Test fun screenOffAndDestructionKeepAnActiveSenderAlive() {
        val controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        val fake = controller.get().fake
        fake.background = true
        fake.state.value = SessionState(mode = Mode.MIC, peers = 1)
        rule.waitForIdle()
        val selections = fake.selections
        assertEquals(0, controller.get().window.attributes.flags and android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        controller.pause().stop()
        assertEquals(0, fake.pauses)
        controller.start().resume().visible()
        assertEquals(selections, fake.selections)
        controller.pause().stop().destroy()
        assertEquals(0, fake.destructions)
        assertEquals(1, fake.state.value.peers)
    }
}
