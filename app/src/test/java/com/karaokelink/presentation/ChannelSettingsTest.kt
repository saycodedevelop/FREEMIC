package com.karaokelink.presentation

import android.Manifest
import androidx.compose.ui.semantics.ProgressBarRangeInfo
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
import org.robolectric.android.controller.ActivityController
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "th-w393dp-h852dp-xhdpi")
class ChannelSettingsTest {
    @get:Rule val rule = createEmptyComposeRule()
    private fun s(id: Int, vararg args: Any) = RuntimeEnvironment.getApplication().getString(id, *args)

    private val mic = Channel(11, ChannelKind.MIC, "192.168.1.21", name = "Galaxy A54", deviceId = "3eb1bd439947")
    private val stereo = Channel(12, ChannelKind.MUSIC, "192.168.1.22", stereo = true)
    private val mono = Channel(13, ChannelKind.MUSIC, "192.168.1.23")

    /** A running main device (owned by its service, so the Activity never reselects the role). */
    private fun mixer(vararg channels: Channel): ActivityController<SharedActivity> {
        SharedActivity.shared = FakeRepository().apply {
            background = true; state.value = SessionState(mode = Mode.HOST, peers = channels.size, channels = channels.toList())
        }
        return Robolectric.buildActivity(SharedActivity::class.java).setup().also { rule.waitForIdle() }
    }
    private val fake get() = SharedActivity.shared
    private fun slider(tag: String) = rule.onNode(SemanticsMatcher.keyIsDefined(SemanticsActions.SetProgress) and hasAnyAncestor(hasTestTag(tag)))
    private fun tab(name: String) = rule.clickTag("channel-tab-$name")
    private fun drag(tag: String, value: Float) {
        slider(tag).performScrollTo().performSemanticsAction(SemanticsActions.SetProgress) { it(value) }
        rule.waitForIdle()
    }

    @Test fun stripShowsNamesAndOpensTheSheetFromHeaderOrIcon() {
        val controller = mixer(mic, stereo)
        rule.onNodeWithTag("channel-name-11", useUnmergedTree = true).assertTextEquals("Galaxy A54")
        // Without a name the strip falls back to "Channel N"; kind and address stay visible.
        rule.onNodeWithTag("channel-name-12", useUnmergedTree = true).assertTextEquals(s(R.string.channel_number, 2))
        rule.onNodeWithText(s(R.string.channel_title, 2, s(R.string.source_music)) + " · 192.168.1.22").assertExists()
        rule.onNodeWithTag("channel-stereo-12").assertExists()
        rule.clickTag("channel-settings-11")
        rule.onNodeWithTag("channel-sheet").assertExists()
        rule.onNodeWithText(s(R.string.channel_settings)).assertExists()
        rule.clickText(s(R.string.done))
        rule.onNodeWithTag("channel-sheet").assertDoesNotExist()
        rule.clickTag("channel-header-12")
        rule.onNodeWithTag("channel-sheet").assertExists()
        // Sound opens first; vocal removal is under Helpers.
        rule.onNodeWithTag("channel-tab-sound").assertIsSelected()
        rule.onNodeWithTag("channel-bass").assertExists()
        tab("helpers")
        rule.onNodeWithTag("channel-vocal-removal").assertExists()
        controller.pause().stop().destroy()
    }

    @Test fun toneAndReverbSlidersCallTheRepository() {
        val controller = mixer(mic)
        rule.clickTag("channel-settings-11")
        drag("channel-bass", 6f)
        assertEquals(Triple(11, 6f, 0f), fake.eqs.last())
        rule.onNodeWithText("+6 dB").assertExists()
        drag("channel-treble", -3f)
        assertEquals(Triple(11, 6f, -3f), fake.eqs.last())
        rule.onNodeWithText("-3 dB").assertExists()
        drag("channel-reverb", 0.4f)
        assertEquals(11, fake.reverbs.last().first)
        assertEquals(0.4f, fake.reverbs.last().second, 0.001f)
        assertEquals(0.4f, fake.state.value.channels.single().reverb, 0.001f)
        rule.onNodeWithText("40%").assertExists()
        drag("channel-echo", 0.3f)
        assertEquals(11, fake.echoes.last().first)
        assertEquals(0.3f, fake.echoes.last().second, 0.001f)
        assertEquals(0.3f, fake.state.value.channels.single().echo, 0.001f)
        rule.onNodeWithText("30%").assertExists()
        controller.pause().stop().destroy()
    }

    @Test fun presetsSetToneReverbAndEchoInOneTapAndMySoundIsKept() {
        val controller = mixer(mic, stereo)
        rule.clickTag("channel-settings-11")
        rule.onNodeWithTag("channel-preset-natural").assertIsSelected()
        rule.onNodeWithTag("channel-preset-mine").assertDoesNotExist()
        rule.clickTag("channel-preset-karaoke")
        assertEquals(Triple(11, 2f, 3f), fake.eqs.last())
        assertEquals(11 to 0.25f, fake.reverbs.last())
        assertEquals(11 to 0.35f, fake.echoes.last())
        rule.onNodeWithTag("channel-preset-karaoke").assertIsSelected()
        rule.onNodeWithTag("channel-preset-natural").assertIsNotSelected()
        // Tweak and keep it as My sound: a new chip, selected; saved on this phone.
        drag("channel-reverb", 0.4f)
        rule.onNodeWithTag("channel-preset-karaoke").assertIsNotSelected()
        rule.clickTag("channel-preset-save")
        rule.onNodeWithTag("channel-preset-mine").assertIsSelected()
        rule.onNodeWithTag("channel-preset-save").assertIsNotEnabled()
        rule.onNodeWithTag("channel-preset-hint").assertTextEquals(s(R.string.preset_saved))
        assertEquals(SoundPreset(2f, 3f, 0.4f, 0.35f), MyPresetStore.load(RuntimeEnvironment.getApplication()))
        // Music channels have no presets.
        rule.clickText(s(R.string.done))
        rule.clickTag("channel-settings-12")
        rule.onNodeWithTag("channel-presets").assertDoesNotExist()
        // Echo is for voices: none on music.
        rule.onNodeWithTag("channel-reverb").assertExists()
        rule.onNodeWithTag("channel-echo").assertDoesNotExist()
        controller.pause().stop().destroy()
    }
    @Test fun lowerUnderVoicesIsAMusicSwitchAndTheStripShowsWhenItIsLowered() {
        val controller = mixer(mic, stereo)
        rule.clickTag("channel-settings-12")
        tab("helpers")
        rule.onNodeWithTag("channel-duck").assertIsOff()
        rule.onNodeWithText(s(R.string.duck_hint)).assertExists()
        rule.clickTag("channel-duck")
        assertEquals(12 to true, fake.ducks.last())
        rule.onNodeWithTag("channel-duck").assertIsOn()
        rule.clickText(s(R.string.done))
        // The main device ducks: the music strip says so (not while the switch is off).
        rule.onNodeWithTag("channel-ducked-12").assertDoesNotExist()
        fake.state.value = fake.state.value.copy(ducking = true); rule.waitForIdle()
        rule.onNodeWithTag("channel-ducked-12").performScrollTo().assertExists()
        rule.onNodeWithTag("channel-ducked-11").assertDoesNotExist()
        // Microphones have no such switch.
        rule.clickTag("channel-settings-11")
        tab("helpers")
        rule.onNodeWithTag("channel-duck").assertDoesNotExist()
        controller.pause().stop().destroy()
    }
    /** 0.8.8: the MC's microphone is a microphone switch; every music strip shows Lowered while the MC talks. */
    @Test fun talkoverIsAMicrophoneSwitchAndEveryMusicStripIsLoweredWhileTheMcTalks() {
        val controller = mixer(mic, stereo)
        rule.clickTag("channel-settings-11")
        tab("helpers")
        rule.onNodeWithTag("channel-talkover").assertIsOff()
        rule.onNodeWithText(s(R.string.talkover_hint)).assertExists()
        rule.clickTag("channel-talkover")
        assertEquals(11 to true, fake.talkovers.last())
        rule.onNodeWithTag("channel-talkover").assertIsOn()
        rule.clickText(s(R.string.done))
        rule.onNodeWithTag("channel-talkover-11").performScrollTo().assertExists()
        // The MC talks: the music strip is lowered even without "Lower under voices".
        rule.onNodeWithTag("channel-ducked-12").assertDoesNotExist()
        fake.state.value = fake.state.value.copy(talkingOver = true); rule.waitForIdle()
        rule.onNodeWithTag("channel-ducked-12").performScrollTo().assertExists()
        rule.onNodeWithTag("channel-ducked-11").assertDoesNotExist()
        // Music has no such switch.
        rule.clickTag("channel-settings-12")
        tab("helpers")
        rule.onNodeWithTag("channel-talkover").assertDoesNotExist()
        controller.pause().stop().destroy()
    }
    @Test fun vocalRemovalOnlyForStereoAndLatencyOnlyForMicrophones() {
        val controller = mixer(mic, stereo, mono)
        rule.clickTag("channel-settings-13")
        // Mono music: Helpers holds "Lower under voices" only.
        tab("helpers")
        rule.onNodeWithTag("channel-duck").assertExists()
        rule.onNodeWithTag("channel-vocal-removal").assertDoesNotExist()
        tab("device")
        rule.onNodeWithTag("channel-buffer").assertExists()
        rule.onNodeWithTag("channel-latency").assertDoesNotExist()
        rule.clickText(s(R.string.done))
        rule.clickTag("channel-settings-12")
        tab("device")
        rule.onNodeWithTag("channel-latency").assertDoesNotExist()
        tab("helpers")
        rule.onNodeWithText(s(R.string.vocal_removal_hint)).assertExists()
        rule.clickTag("channel-vocal-removal")
        assertEquals(12 to true, fake.vocalRemovals.last())
        rule.onNodeWithTag("channel-vocals-12").assertExists()
        rule.onNodeWithTag("channel-vocal-removal").assertIsOn()
        rule.clickTag("channel-vocal-removal")
        assertEquals(12 to false, fake.vocalRemovals.last())
        rule.clickText(s(R.string.done))
        rule.clickTag("channel-settings-11")
        tab("helpers")
        rule.onNodeWithTag("channel-vocal-removal").assertDoesNotExist()
        tab("device")
        rule.onNodeWithTag("channel-latency").assertExists()
        controller.pause().stop().destroy()
    }

    @Test fun latencyPreparesCountsDownMeasuresAndShowsEveryFailureHint() {
        val controller = mixer(mic, Channel(14, ChannelKind.MIC, "192.168.1.24"))
        rule.clickTag("channel-settings-11")
        tab("device")
        rule.onNodeWithText(s(R.string.latency_measure_hint)).assertExists()
        rule.clickTag("channel-latency")
        assertEquals(listOf(11), fake.latencyRequests)
        // Preparation: where to hold the phone, a countdown and Cancel instead of Measure.
        rule.onNodeWithTag("latency-preparing").assertExists()
        rule.onNodeWithText(s(R.string.latency_prepare_title)).assertExists()
        rule.onNodeWithTag("latency-countdown").assertTextEquals(s(R.string.latency_prepare_countdown, 5))
        rule.onNodeWithTag("channel-latency").assertDoesNotExist()
        rule.onNodeWithTag("channel-latency-11").onChild().assertTextEquals(s(R.string.latency_badge_measuring))

        fun show(measurement: LatencyMeasurement) { fake.state.value = fake.state.value.copy(latency = measurement); rule.waitForIdle() }
        show(LatencyMeasurement(11, LatencyState.PREPARING, countdown = 2))
        rule.onNodeWithTag("latency-countdown").assertTextEquals(s(R.string.latency_prepare_countdown, 2))
        show(LatencyMeasurement(11, LatencyState.MEASURING, progress = 0.4f))
        rule.onNodeWithText(s(R.string.latency_measuring)).assertExists()
        rule.onNodeWithTag("latency-progress").assertRangeInfoEquals(ProgressBarRangeInfo(0.4f, 0f..1f))
        rule.onNodeWithTag("channel-latency-11").onChild().assertTextEquals(s(R.string.latency_badge_measuring))
        // Cancel stops it and brings the Measure button back.
        rule.clickTag("latency-cancel")
        assertEquals(1, fake.latencyCancels)
        rule.onNodeWithTag("latency-measuring").assertDoesNotExist()
        rule.onNodeWithTag("channel-latency").assertIsEnabled().assertTextEquals(s(R.string.latency_start))
        rule.onNodeWithTag("channel-latency-11").assertDoesNotExist()

        show(LatencyMeasurement(11, LatencyState.DONE, ms = 84.4f, confidence = 0.9f, detections = 7))
        rule.onNodeWithText(s(R.string.latency_result, 84)).assertExists()
        rule.onNodeWithText(s(R.string.latency_result_detail)).assertExists()
        rule.onNodeWithTag("latency-confidence").assertTextEquals(s(R.string.latency_confidence, 90, 7))
        rule.onNodeWithTag("channel-latency").assertIsEnabled().assertTextEquals(s(R.string.latency_again))
        rule.onNodeWithTag("channel-latency-11").onChild().assertTextEquals(s(R.string.latency_badge, 84))
        for ((failure, text) in listOf(LatencyFailure.QUIET to R.string.latency_quiet, LatencyFailure.NOISY to R.string.latency_noisy,
                LatencyFailure.SILENT to R.string.latency_silent, LatencyFailure.TIMEOUT to R.string.latency_timeout,
                LatencyFailure.CHANNEL_GONE to R.string.latency_channel_gone)) {
            show(LatencyMeasurement(11, LatencyState.FAILED, failure = failure))
            rule.onNodeWithTag("latency-failed").assertTextEquals(s(text))
        }
        // Five distinct hints.
        assertEquals(5, setOf(R.string.latency_quiet, R.string.latency_noisy, R.string.latency_silent, R.string.latency_timeout, R.string.latency_channel_gone).map { s(it) }.toSet().size)
        rule.onNodeWithTag("channel-latency-11").onChild().assertTextEquals(s(R.string.latency_badge_failed))

        // Another channel measuring (or preparing): this one waits, its own last result is no longer shown.
        show(LatencyMeasurement(14, LatencyState.PREPARING, countdown = 4))
        rule.onNodeWithText(s(R.string.latency_busy)).assertExists()
        rule.onNodeWithTag("channel-latency").assertIsNotEnabled()
        rule.onNodeWithTag("latency-cancel").assertDoesNotExist()
        show(LatencyMeasurement(14, LatencyState.MEASURING))
        rule.onNodeWithTag("channel-latency").assertIsNotEnabled()
        rule.onNodeWithTag("channel-latency-11").assertDoesNotExist()
        rule.onNodeWithTag("channel-latency-14").assertExists()

        // The channel leaves while its sheet is open.
        show(LatencyMeasurement(11, LatencyState.FAILED, failure = LatencyFailure.CHANNEL_GONE))
        fake.state.value = fake.state.value.copy(channels = fake.state.value.channels.drop(1), peers = 1)
        rule.waitForIdle()
        rule.onNodeWithTag("channel-sheet-gone").assertExists()
        rule.onNodeWithText(s(R.string.latency_channel_gone)).assertExists()
        rule.onNodeWithTag("channel-latency").assertDoesNotExist()
        controller.pause().stop().destroy()
    }

    @Test fun renameRestoreAndReset() {
        val controller = mixer(mic)
        rule.clickTag("channel-settings-11")
        tab("device")
        rule.onNodeWithTag("channel-name-default").assertDoesNotExist()
        rule.onNodeWithTag("channel-name-save").assertIsNotEnabled()
        rule.onNodeWithTag("channel-name-input").performTextReplacement("  นักร้องนำ  ")
        rule.clickTag("channel-name-save")
        assertEquals(11 to "นักร้องนำ", fake.names.last())
        rule.onNodeWithTag("channel-name-11", useUnmergedTree = true).assertTextEquals("นักร้องนำ")
        // Max 32 characters while typing.
        rule.onNodeWithTag("channel-name-input").performTextReplacement("x".repeat(40))
        rule.onNodeWithTag("channel-name-input").assertTextContains("x".repeat(32))
        rule.onNodeWithTag("channel-name-input").assert(hasText("x".repeat(33), substring = true).not())
        rule.onNodeWithText(s(R.string.name_count, 32, 32)).assertExists()
        rule.clickTag("channel-name-default")
        assertEquals(11 to null, fake.names.last())
        rule.onNodeWithTag("channel-name-11", useUnmergedTree = true).assertTextEquals(s(R.string.channel_number, 1))

        tab("sound")
        drag("channel-bass", 4f)
        tab("device")
        rule.clickTag("channel-reset")
        assertEquals(listOf(11), fake.resets)
        assertEquals(0f, fake.state.value.channels.single().bass)
        controller.pause().stop().destroy()
    }

    @Test fun forgetOnlyWithDeviceIdAndAfterConfirmation() {
        val controller = mixer(mic, stereo)
        rule.clickTag("channel-settings-12")
        tab("device")
        rule.onNodeWithTag("channel-forget").assertDoesNotExist()
        rule.clickText(s(R.string.done))
        rule.clickTag("channel-settings-11")
        tab("device")
        rule.clickTag("channel-forget")
        rule.onNodeWithText(s(R.string.forget_device_title)).assertExists()
        rule.clickText(s(R.string.cancel))
        assertTrue(fake.forgotten.isEmpty())
        rule.clickTag("channel-forget")
        rule.onNodeWithText(s(R.string.forget_device_message, "Galaxy A54")).assertExists()
        rule.clickText(s(R.string.forget))
        assertEquals(listOf("3eb1bd439947"), fake.forgotten)
        rule.onNodeWithText(s(R.string.forget_device_title)).assertDoesNotExist()
        rule.onNodeWithTag("channel-sheet").assertExists()
        controller.pause().stop().destroy()
    }

    @Test fun bufferModeIsASegmentedChoiceWithAHintPerOption() {
        val controller = mixer(mic, stereo)
        rule.clickTag("channel-settings-11")
        tab("device")
        rule.onNodeWithTag("channel-buffer").performScrollTo().assertExists()
        rule.onNodeWithText(s(R.string.buffer_title)).assertExists()
        // Auto is selected for a new channel; each choice shows its own one-line hint.
        rule.onNodeWithTag("channel-buffer-auto").assertIsSelected()
        rule.onNodeWithTag("channel-buffer-low").assertIsNotSelected()
        rule.onNodeWithTag("channel-buffer-hint").assertTextEquals(s(R.string.buffer_auto_hint))
        rule.clickTag("channel-buffer-low")
        assertEquals(11 to BufferMode.LOW, fake.bufferModes.last())
        rule.onNodeWithTag("channel-buffer-low").assertIsSelected()
        rule.onNodeWithTag("channel-buffer-hint").assertTextEquals(s(R.string.buffer_low_hint))
        rule.clickTag("channel-buffer-stable")
        assertEquals(11 to BufferMode.STABLE, fake.bufferModes.last())
        rule.onNodeWithTag("channel-buffer-hint").assertTextEquals(s(R.string.buffer_stable_hint))
        rule.onNodeWithTag("channel-buffer-stable").assertTextEquals(s(R.string.buffer_stable))
        // Reset goes back to auto.
        rule.clickTag("channel-reset")
        rule.onNodeWithTag("channel-buffer-auto").performScrollTo().assertIsSelected()
        // Music channels have the same control.
        rule.clickText(s(R.string.done))
        rule.clickTag("channel-settings-12")
        tab("device")
        rule.onNodeWithTag("channel-buffer-stable").performScrollTo().performClick()
        rule.waitForIdle()
        assertEquals(12 to BufferMode.STABLE, fake.bufferModes.last())
        controller.pause().stop().destroy()
    }

    @Test fun popFilterSwitchOnlyForMicrophonesOnByDefault() {
        val controller = mixer(mic, stereo)
        rule.clickTag("channel-settings-11")
        tab("helpers")
        rule.onNodeWithTag("channel-pop-filter").performScrollTo().assertIsOn()
        rule.onNodeWithText(s(R.string.pop_filter)).assertExists()
        rule.onNodeWithText(s(R.string.pop_filter_hint)).assertExists()
        rule.clickTag("channel-pop-filter")
        assertEquals(11 to false, fake.popFilters.last())
        rule.onNodeWithTag("channel-pop-filter").assertIsOff()
        rule.clickTag("channel-pop-filter")
        assertEquals(11 to true, fake.popFilters.last())
        rule.onNodeWithTag("channel-pop-filter").assertIsOn()
        // Reset turns it back on.
        rule.clickTag("channel-pop-filter")
        tab("device")
        rule.clickTag("channel-reset")
        tab("helpers")
        rule.onNodeWithTag("channel-pop-filter").performScrollTo().assertIsOn()
        // Music channels have no pop filter.
        rule.clickText(s(R.string.done))
        rule.clickTag("channel-settings-12")
        tab("helpers")
        rule.onNodeWithTag("channel-pop-filter").assertDoesNotExist()
        assertEquals(3, fake.popFilters.size)
        controller.pause().stop().destroy()
    }

    @Test fun feedbackAndAutoLevelOnlyForMicrophonesWithLiveStatus() {
        val controller = mixer(mic.copy(feedbackActive = 2), stereo)
        // The strip shows the live status while notches are in use.
        rule.onNodeWithTag("channel-feedback-11").performScrollTo().assertExists()
        rule.onNode(hasText(s(R.string.feedback_stopping)) and hasAnyAncestor(hasTestTag("channel-feedback-11")), useUnmergedTree = true).assertExists()
        rule.onNodeWithTag("channel-feedback-12").assertDoesNotExist()
        rule.clickTag("channel-settings-11")
        // The Helpers tab is marked while a howl is being notched.
        rule.onNode(hasTestTag("channel-tab-helpers") and hasText(s(R.string.channel_tab_helpers) + " •")).assertExists()
        tab("helpers")
        rule.onNodeWithTag("channel-feedback").performScrollTo().assertIsOn()
        rule.onNodeWithText(s(R.string.feedback_suppression)).assertExists()
        rule.onNodeWithText(s(R.string.feedback_suppression_hint)).assertExists()
        rule.onNodeWithTag("channel-feedback-active").assertExists()
        rule.clickTag("channel-feedback")
        assertEquals(11 to false, fake.feedbacks.last())
        rule.onNodeWithTag("channel-feedback").assertIsOff()
        rule.onNodeWithTag("channel-feedback-active").assertDoesNotExist()
        // Auto level: Light by default, one hint for every mode.
        rule.onNodeWithTag("channel-auto-level-hint").performScrollTo()
        rule.onNodeWithText(s(R.string.auto_level)).assertExists()
        rule.onNodeWithText(s(R.string.auto_level_hint)).assertExists()
        rule.onNodeWithTag("channel-auto-level-light").assertIsSelected()
        rule.clickTag("channel-auto-level-medium")
        assertEquals(11 to AutoLevel.MEDIUM, fake.autoLevels.last())
        rule.onNodeWithTag("channel-auto-level-medium").assertIsSelected()
        rule.clickTag("channel-auto-level-off")
        assertEquals(11 to AutoLevel.OFF, fake.autoLevels.last())
        rule.onNodeWithTag("channel-auto-level-light").assertIsNotSelected()
        // Reset: suppression on and Light again.
        tab("device")
        rule.clickTag("channel-reset")
        tab("helpers")
        rule.onNodeWithTag("channel-feedback").performScrollTo().assertIsOn()
        rule.onNodeWithTag("channel-auto-level-light").performScrollTo().assertIsSelected()
        // Music channels have neither.
        rule.clickText(s(R.string.done))
        rule.clickTag("channel-settings-12")
        tab("helpers")
        rule.onNodeWithTag("channel-feedback").assertDoesNotExist()
        rule.onNodeWithTag("channel-auto-level").assertDoesNotExist()
        assertEquals(1, fake.feedbacks.size)
        assertEquals(2, fake.autoLevels.size)
        controller.pause().stop().destroy()
    }

    @Test fun rememberedDevicesListForgetsAfterConfirmation() {
        val controller = mixer(mic)
        fake.remembered = listOf(RememberedDevice("3eb1bd439947", "Galaxy A54", gain = 1.2f, bass = 3f, reverb = 0.25f),
            RememberedDevice("a1b2c3d4e5f6", null, vocalRemoval = true, bufferModeMic = BufferMode.STABLE, bufferModeMusic = BufferMode.LOW,
                popFilter = false))
        rule.clickText(s(R.string.tab_settings))
        rule.onNodeWithTag("remembered-devices").performScrollTo().assertExists()
        rule.onNodeWithText("Galaxy A54").assertExists()
        // Auto is the default and not mentioned; other modes are.
        rule.onNodeWithText(s(R.string.remembered_summary, "120%", "+3 dB", "0 dB", "25%")).assertExists()
        rule.onNodeWithTag("remembered-summary-a1b2c3d4e5f6").assertTextEquals(
            s(R.string.remembered_summary, "100%", "0 dB", "0 dB", "0%") + " · " + s(R.string.vocal_removal) +
                " · " + s(R.string.buffer_badge, s(R.string.buffer_stable) + " (" + s(R.string.source_mic) + ")") +
                " · " + s(R.string.buffer_badge, s(R.string.buffer_low) + " (" + s(R.string.source_music) + ")") +
                " · " + s(R.string.pop_filter_off))
        rule.onNodeWithText(s(R.string.device_unnamed, "a1b2c3")).assertExists()
        rule.clickTag("forget-a1b2c3d4e5f6")
        rule.onNode(hasText(s(R.string.forget)) and hasClickAction() and hasAnyAncestor(isDialog())).performClick()
        rule.waitForIdle()
        assertEquals(listOf("a1b2c3d4e5f6"), fake.forgotten)
        rule.onNodeWithTag("remembered-a1b2c3d4e5f6").assertDoesNotExist()
        rule.onNodeWithTag("remembered-3eb1bd439947").assertExists()
        controller.pause().stop().destroy()
    }

    @Test fun recreationKeepsTheOpenSheet() {
        val controller = mixer(mic, stereo)
        rule.clickTag("channel-settings-12")
        tab("helpers")
        val selections = fake.selections
        controller.recreate(); rule.waitForIdle()
        rule.onNodeWithTag("channel-sheet").assertExists()
        // The chosen tab survives too.
        rule.onNodeWithTag("channel-vocal-removal").assertExists()
        assertEquals(selections, fake.selections)
        controller.pause().stop().destroy()
    }
}

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "th-w393dp-h852dp-xhdpi")
class SenderNameTest {
    @get:Rule val rule = createEmptyComposeRule()
    private fun s(id: Int, vararg args: Any) = RuntimeEnvironment.getApplication().getString(id, *args)

    @Test fun senderNameIsShownAndEditableOnSetupAndLiveScreens() {
        shadowOf(RuntimeEnvironment.getApplication()).grantPermissions(Manifest.permission.RECORD_AUDIO, Manifest.permission.POST_NOTIFICATIONS)
        SharedActivity.shared = FakeRepository().apply { state.value = SessionState(mode = Mode.MIC, senderName = "Pixel 8") }
        val controller = Robolectric.buildActivity(SharedActivity::class.java).setup()
        val fake = SharedActivity.shared
        fake.state.value = fake.state.value.copy(senderName = "Pixel 8")
        rule.waitForIdle()
        rule.onNodeWithText(s(R.string.sender_name_title)).performScrollTo().assertExists()
        rule.onNodeWithTag("sender-name-value").assertTextEquals("Pixel 8")
        rule.clickTag("sender-name-edit")
        rule.onNodeWithTag("sender-name-input").performTextReplacement("แอน")
        rule.clickTag("sender-name-save")
        assertEquals("แอน", fake.senderNames.last())
        rule.onNodeWithTag("sender-name-value").assertTextEquals("แอน")
        rule.onNodeWithTag("sender-name-input").assertDoesNotExist()

        fake.background = true
        fake.state.value = fake.state.value.copy(peers = 1)
        rule.waitForIdle()
        rule.onNodeWithTag("microphone-session").assertExists()
        rule.onNodeWithTag("sender-name-value").performScrollTo().assertTextEquals("แอน")
        rule.clickTag("sender-name-edit")
        rule.clickTag("sender-name-default")
        assertNull(fake.senderNames.last())
        rule.onNodeWithTag("sender-name-value").assertTextEquals("Pixel 8")
        controller.pause().stop().destroy()
    }
}
