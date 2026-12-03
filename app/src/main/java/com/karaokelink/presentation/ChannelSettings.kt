package com.karaokelink.presentation

import android.os.SystemClock
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.karaokelink.R
import com.karaokelink.core.network.Hello
import com.karaokelink.domain.*
import com.karaokelink.presentation.ui.*
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.Locale
import kotlin.math.roundToInt

/** Slider changes reach the repository at most this often while dragging (the last value always does). */
internal const val SLIDER_THROTTLE_MS = 50L

/** "+3 dB", "-2 dB", "0 dB": digits 0-9 in every app language (Locale.ROOT, Arabic too). */
internal fun decibels(value: Float): String {
    val db = value.roundToInt()
    return if (db == 0) "0 dB" else String.format(Locale.ROOT, "%+d dB", db)
}

/** Key change limits in semitones (docs/MIXER.md "Pitch shift"). */
internal const val MAX_KEY = 6

/** Key change as shown: "0", "+2", "−3" (true minus sign). */
internal fun keyLabel(semitones: Int): String = when {
    semitones > 0 -> "+$semitones"
    semitones < 0 -> "−${-semitones}"
    else -> "0"
}

/** Name shown for a channel: its custom or sender name, else "Channel N". */
@Composable
internal fun channelName(channel: Channel, number: Int) = channel.name.ifBlank { stringResource(R.string.channel_number, number) }

/** At most [Hello.MAX_NAME_CHARS] code points while typing (the repository cleans the rest). */
internal fun limitName(value: String): String =
    if (value.codePointCount(0, value.length) <= Hello.MAX_NAME_CHARS) value
    else value.substring(0, value.offsetByCodePoints(0, Hello.MAX_NAME_CHARS))

/**
 * Slider bound to repository state: shows the dragged value while the finger is down and sends
 * it throttled, then the final value on release; afterwards it shows the repository's value again.
 */
@Composable
internal fun LiveSlider(
    label: String,
    value: Float,
    send: (Float) -> Unit,
    range: ClosedFloatingPointRange<Float>,
    format: (Float) -> String,
    modifier: Modifier = Modifier,
    showLabel: Boolean = true,
    steps: Int = 0
) {
    var dragged by remember { mutableStateOf<Float?>(null) }
    var lastSent by remember { mutableLongStateOf(0L) }
    var pending by remember { mutableStateOf<Job?>(null) }
    val scope = rememberCoroutineScope()
    val latestSend by rememberUpdatedState(send)
    KlSlider(label, dragged ?: value, onChange = { next ->
        dragged = next
        pending?.cancel()
        val wait = SLIDER_THROTTLE_MS - (SystemClock.uptimeMillis() - lastSent)
        if (wait <= 0) { lastSent = SystemClock.uptimeMillis(); latestSend(next) }
        else pending = scope.launch { delay(wait); lastSent = SystemClock.uptimeMillis(); latestSend(next) }
    }, range = range, format = format, modifier = modifier, showLabel = showLabel, steps = steps, onChangeFinished = {
        pending?.cancel()
        dragged?.let { latestSend(it) }
        dragged = null
    })
}

/** Text field with a character counter, Save and an optional "restore the default name". */
@Composable
internal fun NameEditor(current: String, placeholder: String, onSave: (String) -> Unit, restoreLabel: String, onRestore: (() -> Unit)?,
                        tag: String, modifier: Modifier = Modifier) {
    var draft by rememberSaveable(current) { mutableStateOf(current) }
    val save = { if (draft.trim() != current) onSave(draft.trim()) }
    Column(modifier) {
        KlTextField(draft, { draft = limitName(it) }, placeholder, Modifier.testTag("$tag-input"), onDone = save, keyboardType = KeyboardType.Text)
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 6.dp)) {
            Text(stringResource(R.string.name_count, draft.codePointCount(0, draft.length), Hello.MAX_NAME_CHARS),
                style = MaterialTheme.typography.labelSmall, color = Kl.subtle, modifier = Modifier.weight(1f))
            if (onRestore != null) KlButton(restoreLabel, onRestore, Modifier.testTag("$tag-default"), ButtonVariant.GHOST)
            KlButton(stringResource(R.string.save), save, Modifier.padding(start = 6.dp).testTag("$tag-save"),
                ButtonVariant.SECONDARY, enabled = draft.trim() != current)
        }
    }
}

/** Short state for the channel strip, null when [measurement] is about another channel. */
@Composable
internal fun latencyBadge(measurement: LatencyMeasurement?, id: Int): Pair<String, Color>? {
    if (measurement == null || measurement.channelId != id) return null
    return when (measurement.state) {
        LatencyState.PREPARING, LatencyState.MEASURING -> stringResource(R.string.latency_badge_measuring) to Kl.warning
        LatencyState.DONE -> stringResource(R.string.latency_badge, (measurement.ms ?: 0f).roundToInt()) to Kl.live
        LatencyState.FAILED -> stringResource(R.string.latency_badge_failed) to Kl.danger
    }
}

/** A preparation or measurement is running (on any channel). */
internal fun latencyRunning(measurement: LatencyMeasurement?) =
    measurement?.state == LatencyState.PREPARING || measurement?.state == LatencyState.MEASURING

/** Failure text with its hint (what to change before trying again). */
internal fun latencyFailureText(failure: LatencyFailure?) = when (failure) {
    LatencyFailure.QUIET, null -> R.string.latency_quiet
    LatencyFailure.NOISY -> R.string.latency_noisy
    LatencyFailure.SILENT -> R.string.latency_silent
    LatencyFailure.CHANNEL_GONE -> R.string.latency_channel_gone
    LatencyFailure.TIMEOUT -> R.string.latency_timeout
}

@Composable
private fun Hint(text: String, modifier: Modifier = Modifier) {
    Text(text, style = MaterialTheme.typography.bodySmall, color = Kl.muted, modifier = modifier)
}

/** Tabs of the channel sheet. Helpers holds the microphone processing, or for music "Lower under
 *  voices" (and vocal removal on a stereo channel). */
internal enum class ChannelTab(val key: String, val label: Int) {
    SOUND("sound", R.string.channel_tab_sound), HELPERS("helpers", R.string.channel_tab_helpers), DEVICE("device", R.string.channel_tab_device)
}
@Suppress("UNUSED_PARAMETER")
internal fun channelTabs(channel: Channel): List<ChannelTab> = ChannelTab.entries

/** Main device: one channel's settings under Sound (tone, reverb, key), Helpers (vocal removal, pop filter, feedback
 *  suppression, auto level) and Device (name, buffer, latency, disconnect/ban, reset, forget). */
@Composable
internal fun ChannelSettingsSheet(id: Int, number: Int, channel: Channel?, latency: LatencyMeasurement?, actions: AppActions, onDismiss: () -> Unit) {
    var confirmForget by rememberSaveable(id) { mutableStateOf(false) }
    val title = channel?.let { channelName(it, number) } ?: stringResource(R.string.channel_number, number)
    val subtitle = channel?.let { stringResource(R.string.channel_title, number, stringResource(sourceName(it.kind))) + " · " + bidi(it.address) }
    KlSheet(stringResource(R.string.channel_settings), "$title${subtitle?.let { "\n$it" } ?: ""}", onDismiss, Modifier.testTag("channel-sheet")) {
        val mine = latency?.takeIf { it.channelId == id }
        if (channel == null) {
            Text(stringResource(R.string.channel_disconnected), style = MaterialTheme.typography.bodyMedium, color = Kl.foreground,
                modifier = Modifier.testTag("channel-sheet-gone"))
            if (mine != null) LatencyStatus(mine)
            return@KlSheet
        }
        val tabs = channelTabs(channel)
        var chosen by rememberSaveable(id) { mutableStateOf(ChannelTab.SOUND) }
        val tab = if (chosen in tabs) chosen else ChannelTab.SOUND
        val howling = channel.kind == ChannelKind.MIC && channel.feedback && channel.feedbackActive > 0
        KlTabs(tabs.map { stringResource(it.label) + if (it == ChannelTab.HELPERS && howling) " •" else "" }, tabs.indexOf(tab), { chosen = tabs[it] },
            Modifier.padding(bottom = 16.dp).testTag("channel-tabs"), tabs.map { "channel-tab-${it.key}" })
        when (tab) {
            ChannelTab.SOUND -> {
                if (channel.kind == ChannelKind.MIC) PresetControls(channel, actions)
                SectionTitle(stringResource(R.string.channel_sound), detail = stringResource(R.string.channel_eq_hint))
                LiveSlider(stringResource(R.string.bass), channel.bass, { actions.setChannelEq(id, it, channel.treble) }, -12f..12f, ::decibels,
                    Modifier.testTag("channel-bass"), steps = 23)
                LiveSlider(stringResource(R.string.treble), channel.treble, { actions.setChannelEq(id, channel.bass, it) }, -12f..12f, ::decibels,
                    Modifier.testTag("channel-treble"), steps = 23)
                LiveSlider(stringResource(R.string.channel_reverb), channel.reverb, { actions.setChannelReverb(id, it) }, 0f..1f, ::percent,
                    Modifier.testTag("channel-reverb"))
                // Echo is for voices: music and instruments have none.
                if (channel.kind == ChannelKind.MIC) LiveSlider(stringResource(R.string.channel_echo), channel.echo,
                    { actions.setChannelEcho(id, it) }, 0f..1f, ::percent, Modifier.testTag("channel-echo"))
                Hint(stringResource(R.string.channel_reverb_hint))
                if (channel.kind == ChannelKind.MUSIC) KeyControl(channel.pitch) { actions.setChannelPitch(id, it.coerceIn(-MAX_KEY, MAX_KEY)) }
            }
            ChannelTab.HELPERS -> {
                // Music: turned down while someone sings or talks into a microphone (docs/MIXER.md "Music ducking").
                if (channel.kind == ChannelKind.MUSIC) KlSwitchRow(stringResource(R.string.duck), channel.duck, { actions.setChannelDuck(id, it) },
                    Modifier.testTag("channel-duck"), stringResource(R.string.duck_hint))
                if (channel.stereo) KlSwitchRow(stringResource(R.string.vocal_removal), channel.vocalRemoval, { actions.setChannelVocalRemoval(id, it) },
                    Modifier.testTag("channel-vocal-removal"), stringResource(R.string.vocal_removal_hint))
                // Microphones: 80 Hz high-pass + plosive suppressor + safety soft clip (docs/MIXER.md).
                if (channel.kind == ChannelKind.MIC) {
                    // The MC's microphone (0.8.8): every music channel goes down while it talks.
                    KlSwitchRow(stringResource(R.string.talkover), channel.talkover, { actions.setChannelTalkover(id, it) },
                        Modifier.testTag("channel-talkover"), stringResource(R.string.talkover_hint))
                    KlSwitchRow(stringResource(R.string.pop_filter), channel.popFilter, { actions.setChannelPopFilter(id, it) },
                        Modifier.padding(top = 4.dp).testTag("channel-pop-filter"), stringResource(R.string.pop_filter_hint))
                    // Howl detector + narrow notches on the howling frequency only (docs/MIXER.md).
                    KlSwitchRow(stringResource(R.string.feedback_suppression), channel.feedback, { actions.setChannelFeedback(id, it) },
                        Modifier.padding(top = 4.dp).testTag("channel-feedback"), stringResource(R.string.feedback_suppression_hint))
                    if (howling) KlBadge(stringResource(R.string.feedback_stopping),
                        Modifier.padding(top = 2.dp).testTag("channel-feedback-active").semantics { liveRegion = LiveRegionMode.Polite },
                        color = Kl.warning, filled = true)
                    AutoLevelControl(channel.autoLevel) { actions.setChannelAutoLevel(id, it) }
                }
            }
            ChannelTab.DEVICE -> {
                SectionTitle(stringResource(R.string.channel_name), detail = stringResource(R.string.channel_name_hint, Hello.MAX_NAME_CHARS))
                NameEditor(channel.name, stringResource(R.string.channel_number, number), { actions.setChannelName(id, it) },
                    stringResource(R.string.channel_name_default), if (channel.customName) { { actions.setChannelName(id, null) } } else null, "channel-name")

                BufferControl(channel.bufferMode) { actions.setChannelBufferMode(id, it) }

                if (channel.kind == ChannelKind.MIC) {
                    SectionTitle(stringResource(R.string.latency_title), Modifier.padding(top = 20.dp), stringResource(R.string.latency_measure_hint))
                    val busy = latencyRunning(latency)
                    if (mine != null) LatencyStatus(mine)
                    else if (busy) Hint(stringResource(R.string.latency_busy), Modifier.padding(bottom = 8.dp))
                    if (mine != null && latencyRunning(mine))
                        KlButton(stringResource(R.string.cancel), actions::cancelLatency, Modifier.fillMaxWidth().testTag("latency-cancel"), ButtonVariant.OUTLINE)
                    else KlButton(stringResource(if (mine?.state == LatencyState.DONE || mine?.state == LatencyState.FAILED) R.string.latency_again else R.string.latency_start),
                        { actions.measureLatency(id) }, Modifier.fillMaxWidth().testTag("channel-latency"), ButtonVariant.OUTLINE, enabled = !busy)
                }

                // Disconnect (with an optional block) and Ban, like the strip's long-press menu.
                ChannelAccessControls(channel, actions, onDismiss)

                SectionTitle(stringResource(R.string.channel_reset), Modifier.padding(top = 20.dp), stringResource(R.string.channel_reset_hint))
                KlButton(stringResource(R.string.channel_reset), { actions.resetChannel(id) }, Modifier.fillMaxWidth().testTag("channel-reset"), ButtonVariant.OUTLINE)
                if (channel.deviceId.isNotEmpty()) {
                    Hint(stringResource(R.string.forget_device_hint), Modifier.padding(top = 12.dp, bottom = 6.dp))
                    KlButton(stringResource(R.string.forget_device), { confirmForget = true }, Modifier.fillMaxWidth().testTag("channel-forget"),
                        ButtonVariant.OUTLINE, contentColor = Kl.danger)
                }
            }
        }
    }
    if (confirmForget && channel != null && channel.deviceId.isNotEmpty()) ForgetDialog(channelName(channel, number),
        onConfirm = { confirmForget = false; actions.forgetDevice(channel.deviceId) }, onDismiss = { confirmForget = false })
}

/** Music channels: key change in whole semitones with − / + and a reset to the original key. */
@Composable
private fun KeyControl(pitch: Int, set: (Int) -> Unit) {
    SectionTitle(stringResource(R.string.channel_key), Modifier.padding(top = 20.dp), stringResource(R.string.channel_key_hint))
    val down = stringResource(R.string.channel_key_down)
    val up = stringResource(R.string.channel_key_up)
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.testTag("channel-key")) {
        KeyStep("−", down, pitch > -MAX_KEY, "channel-key-down") { set(pitch - 1) }
        Text(bidi(keyLabel(pitch)), style = MaterialTheme.typography.titleLarge, color = Kl.foreground, textAlign = TextAlign.Center,
            modifier = Modifier.widthIn(min = 64.dp).testTag("channel-key-value").semantics { liveRegion = LiveRegionMode.Polite })
        KeyStep("+", up, pitch < MAX_KEY, "channel-key-up") { set(pitch + 1) }
        Spacer(Modifier.weight(1f))
        if (pitch != 0) KlButton(stringResource(R.string.channel_key_reset), { set(0) }, Modifier.testTag("channel-key-reset"), ButtonVariant.GHOST)
    }
}

/** Label of an auto level mode. */
@Composable
internal fun autoLevelName(mode: AutoLevel) = stringResource(when (mode) {
    AutoLevel.OFF -> R.string.auto_level_off
    AutoLevel.LIGHT -> R.string.auto_level_light
    AutoLevel.MEDIUM -> R.string.auto_level_medium
})

/** Microphones: vocal auto level Off / Light / Medium with one hint for all three. */
@Composable
private fun AutoLevelControl(mode: AutoLevel, set: (AutoLevel) -> Unit) {
    SectionTitle(stringResource(R.string.auto_level), Modifier.padding(top = 20.dp))
    val modes = AutoLevel.entries
    KlSegmented(modes.map { autoLevelName(it) }, modes.indexOf(mode), { set(modes[it]) },
        Modifier.testTag("channel-auto-level"), modes.map { "channel-auto-level-${it.key}" })
    Hint(stringResource(R.string.auto_level_hint), Modifier.padding(top = 6.dp).testTag("channel-auto-level-hint"))
}

/** Label of a buffer mode (the strip's ≈ms badge shows its effect). */
@Composable
internal fun bufferModeName(mode: BufferMode) = stringResource(when (mode) {
    BufferMode.AUTO -> R.string.buffer_auto
    BufferMode.LOW -> R.string.buffer_low
    BufferMode.STABLE -> R.string.buffer_stable
})

/** Every channel: Auto / Low latency / Stable playout buffer with a one-line hint for the choice. */
@Composable
private fun BufferControl(mode: BufferMode, set: (BufferMode) -> Unit) {
    SectionTitle(stringResource(R.string.buffer_title), Modifier.padding(top = 20.dp), stringResource(R.string.buffer_detail))
    val modes = BufferMode.entries
    KlSegmented(modes.map { bufferModeName(it) }, modes.indexOf(mode), { set(modes[it]) },
        Modifier.testTag("channel-buffer"), modes.map { "channel-buffer-${it.key}" })
    Hint(stringResource(when (mode) {
        BufferMode.AUTO -> R.string.buffer_auto_hint
        BufferMode.LOW -> R.string.buffer_low_hint
        BufferMode.STABLE -> R.string.buffer_stable_hint
    }), Modifier.padding(top = 6.dp).testTag("channel-buffer-hint").semantics { liveRegion = LiveRegionMode.Polite })
}

/** Outlined − / + button with a large sign (labelLarge would make it tiny). */
@Composable
private fun KeyStep(sign: String, description: String, enabled: Boolean, tag: String, onClick: () -> Unit) {
    OutlinedButton(onClick, Modifier.size(56.dp, 48.dp).semantics { contentDescription = description }.testTag(tag), enabled = enabled,
        shape = RoundedCornerShape(Kl.radiusSmall), border = BorderStroke(1.dp, Kl.border), contentPadding = PaddingValues(0.dp),
        colors = ButtonDefaults.outlinedButtonColors(contentColor = Kl.foreground, disabledContentColor = Kl.subtle)) {
        Text(sign, style = MaterialTheme.typography.titleLarge)
    }
}

/** Preparation (countdown), progress, result or failure of this channel's measurement. */
@Composable
private fun LatencyStatus(measurement: LatencyMeasurement) {
    val tag = Modifier.testTag("latency-" + measurement.state.name.lowercase())
    when (measurement.state) {
        LatencyState.PREPARING -> Column(tag.padding(bottom = 8.dp)) {
            Text(stringResource(R.string.latency_prepare_title), style = MaterialTheme.typography.titleMedium, color = Kl.warning)
            Text(stringResource(R.string.latency_prepare_countdown, measurement.countdown), style = MaterialTheme.typography.bodyMedium,
                color = Kl.foreground, modifier = Modifier.padding(top = 2.dp).testTag("latency-countdown").semantics { liveRegion = LiveRegionMode.Polite })
        }
        LatencyState.MEASURING -> Column(tag.padding(bottom = 8.dp)) {
            Text(stringResource(R.string.latency_measuring), style = MaterialTheme.typography.bodyMedium, color = Kl.warning,
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite })
            LinearProgressIndicator(progress = { measurement.progress.coerceIn(0f, 1f) },
                Modifier.fillMaxWidth().padding(top = 8.dp).testTag("latency-progress"),
                color = Kl.foreground, trackColor = Kl.secondary, drawStopIndicator = {})
        }
        LatencyState.DONE -> {
            Text(stringResource(R.string.latency_result, (measurement.ms ?: 0f).roundToInt()), style = MaterialTheme.typography.bodyMedium,
                color = Kl.live, modifier = tag.padding(bottom = 4.dp).semantics { liveRegion = LiveRegionMode.Polite })
            Hint(stringResource(R.string.latency_result_detail), Modifier.padding(bottom = 4.dp))
            Hint(stringResource(R.string.latency_confidence, (measurement.confidence * 100).roundToInt(), measurement.detections),
                Modifier.padding(bottom = 8.dp).testTag("latency-confidence"))
        }
        LatencyState.FAILED -> Text(stringResource(latencyFailureText(measurement.failure)), style = MaterialTheme.typography.bodyMedium,
            color = Kl.danger, modifier = tag.padding(bottom = 8.dp).semantics { liveRegion = LiveRegionMode.Polite })
    }
}

@Composable
internal fun ForgetDialog(name: String, onConfirm: () -> Unit, onDismiss: () -> Unit) {
    KlDialog(stringResource(R.string.forget_device_title), stringResource(R.string.forget_device_message, name),
        stringResource(R.string.forget), onConfirm, onDismiss, dismiss = stringResource(R.string.cancel), destructive = true)
}

/** Settings tab: devices whose settings the main device restores, with Forget. */
@Composable
internal fun RememberedDevicesCard(channels: List<Channel>, actions: AppActions) {
    var refresh by remember { mutableIntStateOf(0) }
    val key = channels.map { listOf(it.deviceId, it.name, it.gain, it.bass, it.treble, it.reverb, it.echo, it.vocalRemoval, it.pitch, it.bufferMode, it.popFilter,
        it.feedback, it.autoLevel, it.banned, it.duck, it.talkover) }
    val devices = remember(key, refresh) { actions.rememberedDevices() }
    var forgetting by rememberSaveable { mutableStateOf<String?>(null) }
    KlCard(Modifier.testTag("remembered-devices")) {
        SectionTitle(stringResource(R.string.remembered_title), detail = stringResource(R.string.remembered_hint))
        if (devices.isEmpty()) Hint(stringResource(R.string.remembered_empty))
        devices.forEach { device ->
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 6.dp).testTag("remembered-${device.deviceId}")) {
                Column(Modifier.weight(1f)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(deviceName(device), style = MaterialTheme.typography.titleSmall, color = Kl.foreground, modifier = Modifier.weight(1f, fill = false))
                        if (device.banned) KlBadge(stringResource(R.string.channel_banned), Modifier.padding(start = 6.dp).testTag("remembered-banned-${device.deviceId}"),
                            color = Kl.danger, filled = true)
                    }
                    Hint(stringResource(R.string.remembered_summary, bidi(percent(device.gain)), bidi(decibels(device.bass)), bidi(decibels(device.treble)), bidi(percent(device.reverb))) +
                        (if (device.echo > 0f) " · " + stringResource(R.string.channel_echo) + " " + bidi(percent(device.echo)) else "") +
                        (if (device.vocalRemoval) " · " + stringResource(R.string.vocal_removal) else "") +
                        (if (device.pitch != 0) " · " + stringResource(R.string.channel_key_badge, bidi(keyLabel(device.pitch))) else "") +
                        rememberedBuffer(device.bufferModeMic, ChannelKind.MIC) + rememberedBuffer(device.bufferModeMusic, ChannelKind.MUSIC) +
                        (if (!device.popFilter) " · " + stringResource(R.string.pop_filter_off) else "") +
                        (if (device.duck) " · " + stringResource(R.string.duck) else "") +
                        (if (device.talkover) " · " + stringResource(R.string.talkover_card) else ""),
                        Modifier.testTag("remembered-summary-${device.deviceId}"))
                }
                if (device.banned) KlButton(stringResource(R.string.unban_device), { actions.setDeviceBanned(device.deviceId, false); refresh++ },
                    Modifier.testTag("unban-${device.deviceId}"), ButtonVariant.GHOST)
                KlButton(stringResource(R.string.forget), { forgetting = device.deviceId }, Modifier.testTag("forget-${device.deviceId}"),
                    ButtonVariant.GHOST, contentColor = Kl.danger)
            }
        }
    }
    val target = forgetting?.let { id -> devices.firstOrNull { it.deviceId == id } }
    if (target != null) ForgetDialog(deviceName(target), onConfirm = {
        forgetting = null; actions.forgetDevice(target.deviceId); refresh++
    }, onDismiss = { forgetting = null })
}

/** " · Buffer: Stable (Music & instruments)" for a non-auto remembered mode, else "". */
@Composable
private fun rememberedBuffer(mode: BufferMode, kind: ChannelKind) = if (mode == BufferMode.AUTO) "" else
    " · " + stringResource(R.string.buffer_badge, bufferModeName(mode) + " (" + stringResource(sourceName(kind)) + ")")

@Composable
private fun deviceName(device: RememberedDevice) = device.name?.takeIf { it.isNotBlank() } ?: stringResource(R.string.device_unnamed, bidi(device.deviceId.take(6)))

/** Sender: the name this phone shows on the main device's mixer, editable. */
@Composable
internal fun SenderNameCard(name: String, actions: AppActions) {
    var editing by rememberSaveable { mutableStateOf(false) }
    KlCard(Modifier.testTag("sender-name"), padding = 12.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.sender_name_title), style = MaterialTheme.typography.labelMedium, color = Kl.muted)
                Text(name, style = MaterialTheme.typography.titleSmall, color = Kl.foreground, modifier = Modifier.testTag("sender-name-value"))
            }
            KlButton(stringResource(if (editing) R.string.cancel else R.string.sender_name_edit), { editing = !editing },
                Modifier.testTag("sender-name-edit"), ButtonVariant.GHOST)
        }
        if (editing) {
            Hint(stringResource(R.string.sender_name_hint, Hello.MAX_NAME_CHARS), Modifier.padding(vertical = 6.dp))
            NameEditor(name, name, { actions.setSenderName(it); editing = false }, stringResource(R.string.sender_name_default),
                { actions.setSenderName(null); editing = false }, "sender-name")
        }
    }
}
