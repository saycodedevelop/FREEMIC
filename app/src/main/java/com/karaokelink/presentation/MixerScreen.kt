package com.karaokelink.presentation

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.border
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.*
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import kotlinx.coroutines.delay
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.karaokelink.R
import com.karaokelink.core.network.ConnectQr
import com.karaokelink.core.network.HostSessions
import com.karaokelink.core.network.LinkCause
import com.karaokelink.core.network.LinkQuality
import com.karaokelink.core.network.WifiSignal
import com.karaokelink.domain.Channel
import com.karaokelink.domain.ChannelKind
import com.karaokelink.domain.LatencyMeasurement
import com.karaokelink.domain.Mode
import com.karaokelink.domain.RecordingError
import com.karaokelink.domain.RecordingState
import com.karaokelink.presentation.ui.*
import java.util.Locale
import kotlin.math.roundToInt

/** Main device: a pure mixer with one strip per channel slot, connection help and settings. */
@Composable
internal fun MixerScreen(ui: AppUiState, actions: AppActions, onStop: () -> Unit, onBluetooth: () -> Unit) {
    val context = LocalContext.current
    val copy = SessionPresenter.describe(context, ui.session, ui.background)
    var tab by rememberSaveable { mutableIntStateOf(0) }
    /** Session id of the channel whose settings sheet is open (survives recreation). */
    var settingsFor by rememberSaveable { mutableStateOf<Int?>(null) }
    var settingsNumber by rememberSaveable { mutableIntStateOf(1) }
    Page {
        MixerStatus(ui, copy)
        KlTabs(listOf(stringResource(R.string.tab_mixer), stringResource(R.string.tab_connect), stringResource(R.string.tab_settings)), tab, { tab = it })
        when (tab) {
            0 -> {
                HostSetupCard(ui, actions) { tab = it }
                MixerTab(ui, actions) { id, number -> settingsFor = id; settingsNumber = number }
            }
            1 -> ConnectTab(ui, actions)
            else -> SettingsTab(ui, actions, onBluetooth)
        }
        KlButton(stringResource(R.string.stop_main), onStop, Modifier.fillMaxWidth().padding(top = 4.dp).testTag("stop-main"),
            ButtonVariant.OUTLINE, contentColor = Kl.danger)
        Text(stringResource(R.string.main_background_hint), style = MaterialTheme.typography.bodySmall, color = Kl.muted)
    }
    settingsFor?.let { id ->
        val channels = ui.session.channels
        val index = channels.indexOfFirst { it.id == id }
        // A channel that disconnected while its sheet was open keeps the number it had.
        ChannelSettingsSheet(id, if (index >= 0) index + 1 else settingsNumber, channels.getOrNull(index), ui.session.latency, actions) { settingsFor = null }
    }
}

@Composable
private fun MixerStatus(ui: AppUiState, copy: SessionPresentation) {
    val tone = when (copy.tone) { StatusTone.READY -> Kl.live; StatusTone.WAITING -> Kl.warning; StatusTone.ERROR -> Kl.danger }
    KlCard(Modifier.testTag("session-status")) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            StatusDot(tone)
            Text(copy.title, style = MaterialTheme.typography.titleMedium, color = Kl.foreground,
                modifier = Modifier.padding(start = 8.dp).weight(1f).semantics { liveRegion = LiveRegionMode.Polite })
            if (ui.hotspot.ssid != null || (ui.shareInternet && ui.systemHotspot.isNotEmpty()))
                KlBadge(stringResource(R.string.hotspot_on), color = Kl.live, filled = true)
        }
        Text(copy.detail, style = MaterialTheme.typography.bodySmall, color = Kl.muted, modifier = Modifier.padding(top = 4.dp))
        Text(stringResource(R.string.this_device, bidi(ui.deviceName), bidi(ui.localIps)), style = MaterialTheme.typography.bodySmall,
            color = Kl.foreground, modifier = Modifier.padding(top = 8.dp).testTag("main-ip"))
    }
}

@Composable
private fun MixerTab(ui: AppUiState, actions: AppActions, onSettings: (id: Int, number: Int) -> Unit) {
    KlCard(Modifier.testTag("master")) {
        KlSlider(stringResource(R.string.master_volume), ui.masterVolume, actions::setMasterVolume, 0f..2f, ::percent)
        RecordingControls(ui, actions)
        KlSwitchRow(stringResource(R.string.low_latency), ui.lowLatency, actions::setLowLatency, Modifier.testTag("low-latency"),
            detail = stringResource(R.string.low_latency_hint))
        MuteAllMics(ui.session.channels, actions)
    }
    val channels = ui.session.channels
    SectionTitle(stringResource(R.string.channels_title, channels.size, HostSessions.MAX_MICROPHONES), Modifier.padding(top = 4.dp))
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val columns = if (maxWidth >= 600.dp) 2 else 1
        val slots: List<Channel?> = channels.take(HostSessions.MAX_MICROPHONES) + List((HostSessions.MAX_MICROPHONES - channels.size).coerceAtLeast(0)) { null }
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            slots.withIndex().chunked(columns).forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    row.forEach { (index, channel) ->
                        Box(Modifier.weight(1f)) {
                            if (channel == null) EmptyStrip(index + 1)
                            else ChannelStrip(index + 1, channel, ui.session.latency, ui.session.ducking, ui.session.talkingOver, actions) { onSettings(channel.id, index + 1) }
                        }
                    }
                    repeat(columns - row.size) { Spacer(Modifier.weight(1f)) }
                }
            }
        }
    }
    CooldownList(ui.session.cooldowns, actions)
}

/** Main device (0.8.3): audio transport (Auto / Lowest latency / Save Wi-Fi) and music quality (Opus). */
@Composable
private fun TransportCard(ui: AppUiState, actions: AppActions) {
    val modes = com.karaokelink.core.network.TransportMode.entries
    val qualities = com.karaokelink.core.network.MusicQuality.entries
    KlCard(Modifier.testTag("transport")) {
        SectionTitle(stringResource(R.string.transport_title))
        KlSegmented(modes.map { stringResource(transportName(it)) }, modes.indexOf(ui.transportMode), { actions.setTransport(modes[it], ui.musicQuality) },
            Modifier.testTag("transport-mode"), modes.map { "transport-${it.key}" })
        Text(stringResource(when (ui.transportMode) {
            com.karaokelink.core.network.TransportMode.AUTO -> R.string.transport_auto_hint
            com.karaokelink.core.network.TransportMode.LOW -> R.string.transport_low_hint
            com.karaokelink.core.network.TransportMode.SAVE -> R.string.transport_save_hint
        }), style = MaterialTheme.typography.bodySmall, color = Kl.muted, modifier = Modifier.padding(top = 6.dp).testTag("transport-hint"))
        SectionTitle(stringResource(R.string.quality_title), Modifier.padding(top = 16.dp))
        KlSegmented(qualities.map { stringResource(if (it == com.karaokelink.core.network.MusicQuality.HIGH) R.string.quality_high else R.string.quality_standard) },
            qualities.indexOf(ui.musicQuality), { actions.setTransport(ui.transportMode, qualities[it]) },
            Modifier.testTag("music-quality"), qualities.map { "quality-${it.key}" })
        Text(stringResource(R.string.quality_hint), style = MaterialTheme.typography.bodySmall, color = Kl.muted, modifier = Modifier.padding(top = 6.dp))
    }
}
private fun transportName(mode: com.karaokelink.core.network.TransportMode) = when (mode) {
    com.karaokelink.core.network.TransportMode.AUTO -> R.string.transport_auto
    com.karaokelink.core.network.TransportMode.LOW -> R.string.transport_low
    com.karaokelink.core.network.TransportMode.SAVE -> R.string.transport_save
}

/**
 * Main device, first use (0.8.1): the three things to do before singing, each with a button to the
 * tab where it is done. Gone for good once the first phone connects, or on Skip.
 */
@Composable
private fun HostSetupCard(ui: AppUiState, actions: AppActions, openTab: (Int) -> Unit) {
    var pending by rememberSaveable { mutableStateOf(actions.hostSetupPending()) }
    val connected = ui.session.channels.isNotEmpty()
    LaunchedEffect(pending, connected) { if (pending && connected) { actions.hostSetupDone(); pending = false } }
    if (!pending || connected) return
    KlCard(Modifier.testTag("host-setup")) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            SectionTitle(stringResource(R.string.setup_title), Modifier.weight(1f))
            KlButton(stringResource(R.string.setup_skip), { actions.hostSetupDone(); pending = false }, Modifier.testTag("host-setup-skip"), ButtonVariant.GHOST)
        }
        listOf(
            Triple(R.string.setup_speaker_title, R.string.setup_speaker_help, 2),
            Triple(R.string.setup_wifi_title, R.string.setup_wifi_help, 1),
            Triple(R.string.setup_connect_title, R.string.setup_connect_help, 1),
        ).forEachIndexed { index, (title, help, target) ->
            Column(Modifier.padding(top = 10.dp).testTag("host-setup-${index + 1}")) {
                Text("${index + 1}. " + stringResource(title), style = MaterialTheme.typography.titleSmall, color = Kl.foreground)
                Text(stringResource(help), style = MaterialTheme.typography.bodySmall, color = Kl.muted, modifier = Modifier.padding(top = 2.dp))
                KlButton(stringResource(if (target == 2) R.string.tab_settings else R.string.tab_connect), { openTab(target) },
                    Modifier.padding(top = 4.dp).testTag("host-setup-go-${index + 1}"), ButtonVariant.OUTLINE)
            }
        }
    }
}

/** A sender's input at (nearly) full scale; the strip shows "Too loud" until 2 s after the last one. */
internal const val CLIP_LEVEL = 0.97f
private const val CLIP_HOLD_MS = 2000L

/** Mutes every microphone at once (a break, an announcement); music keeps playing. When all are
 *  muted the same button unmutes them all. */
@Composable
private fun MuteAllMics(channels: List<Channel>, actions: AppActions) {
    val mics = channels.filter { it.kind == ChannelKind.MIC }
    val all = mics.isNotEmpty() && mics.all { it.muted }
    KlButton(stringResource(if (all) R.string.unmute_all_mics else R.string.mute_all_mics),
        { mics.filter { it.muted == all }.forEach { actions.setChannelMuted(it.id, !all) } },
        Modifier.fillMaxWidth().padding(top = 8.dp).testTag("mute-mics"), if (all) ButtonVariant.SECONDARY else ButtonVariant.OUTLINE,
        enabled = mics.isNotEmpty(), contentColor = if (all) Kl.warning else null)
    Text(stringResource(R.string.mute_all_mics_hint), style = MaterialTheme.typography.bodySmall, color = Kl.muted,
        modifier = Modifier.padding(top = 4.dp))
}

@OptIn(ExperimentalLayoutApi::class, ExperimentalFoundationApi::class)
@Composable
private fun ChannelStrip(number: Int, channel: Channel, latency: LatencyMeasurement?, ducking: Boolean, talkingOver: Boolean, actions: AppActions,
                         onSettings: () -> Unit) {
    val music = channel.kind == ChannelKind.MUSIC
    val kindName = stringResource(sourceName(channel.kind))
    val name = channelName(channel, number)
    val settingsLabel = stringResource(R.string.channel_settings_for, name)
    val actionsLabel = stringResource(R.string.channel_actions_for, name)
    var menu by remember { mutableStateOf(false) }
    KlCard(Modifier.testTag("channel-${channel.id}"), padding = 12.dp) {
        // Tap: channel settings. Long-press (TalkBack: its custom action): Disconnect / Ban menu.
        Box {
        Row(verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.combinedClickable(onClickLabel = settingsLabel, role = Role.Button, onLongClickLabel = actionsLabel,
                onLongClick = { menu = true }, onClick = onSettings).testTag("channel-header-${channel.id}")) {
            IconTile(when { music -> R.drawable.ic_music; channel.muted -> R.drawable.ic_mic_off; else -> R.drawable.ic_mic },
                size = 36.dp, tint = if (channel.muted) Kl.warning else Kl.foreground)
            Column(Modifier.weight(1f).padding(start = 10.dp)) {
                Text(name, style = MaterialTheme.typography.titleSmall, color = Kl.foreground, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.testTag("channel-name-${channel.id}"))
                Text(stringResource(R.string.channel_title, number, kindName) + " · " + bidi(channel.address), style = MaterialTheme.typography.bodySmall,
                    color = Kl.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            KlIconButton(R.drawable.ic_settings, settingsLabel, onSettings, Modifier.testTag("channel-settings-${channel.id}"))
        }
        ChannelMenu(menu, channel, actions, onSettings) { menu = false }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp), modifier = Modifier.padding(top = 6.dp)) {
            SignalBadge(channel)
            if (channel.banned) KlBadge(stringResource(R.string.channel_banned), Modifier.testTag("channel-banned-${channel.id}"),
                color = Kl.danger, filled = true)
            // One shared mute: "Mic off" when the phone muted itself, "Muted" when this device did.
            if (channel.muted) KlBadge(stringResource(if (channel.mutedBySender) R.string.channel_mic_off else R.string.channel_muted),
                Modifier.testTag(if (channel.mutedBySender) "channel-mic-off-${channel.id}" else "channel-muted-${channel.id}"),
                color = Kl.warning, filled = true)
            // Feedback suppression has notches in use (they release slowly, so this stays a while).
            if (!music && channel.feedback && channel.feedbackActive > 0) KlBadge(stringResource(R.string.feedback_stopping),
                Modifier.testTag("channel-feedback-${channel.id}"), color = Kl.warning, filled = true)
            // "Lower under voices": turned down while a microphone is heard; any music while the MC talks (0.8.8).
            if (music && ((channel.duck && ducking) || talkingOver) && !channel.muted && !channel.banned) KlBadge(stringResource(R.string.duck_active),
                Modifier.testTag("channel-ducked-${channel.id}"), filled = true)
            if (!music && channel.talkover) KlBadge(stringResource(R.string.talkover_card), Modifier.testTag("channel-talkover-${channel.id}"))
            if (channel.stereo) KlBadge(stringResource(R.string.channel_stereo), Modifier.testTag("channel-stereo-${channel.id}"))
            // The channel's audio arrives compressed (Opus, 0.8.3).
            if (channel.opus) KlBadge(stringResource(R.string.codec_opus), Modifier.testTag("channel-opus-${channel.id}"))
            // 0.9.1: this channel's audio crosses the Wi-Fi unencrypted (its sender app is older).
            if (channel.plainAudio) KlBadge(stringResource(R.string.not_encrypted), Modifier.testTag("channel-plain-${channel.id}"), color = Kl.warning)
            if (channel.vocalRemoval) KlBadge(stringResource(R.string.vocal_removal), Modifier.testTag("channel-vocals-${channel.id}"))
            if (channel.pitch != 0) KlBadge(stringResource(R.string.channel_key_badge, bidi(keyLabel(channel.pitch))), Modifier.testTag("channel-key-${channel.id}"))
            KlBadge(stringResource(R.string.channel_buffer, channel.bufferMs))
            latencyBadge(latency, channel.id)?.let { (text, color) ->
                KlBadge(text, Modifier.testTag("channel-latency-${channel.id}"), color = color, filled = true)
            }
        }
        // Yellow or red light: its main cause and what to do (0.8.5), else the general advice when red.
        signalHint(channel)?.let { (text, color) ->
            Text(text, style = MaterialTheme.typography.bodySmall, color = color,
                modifier = Modifier.padding(top = 4.dp).testTag("channel-signal-hint-${channel.id}"))
        }
        // An older sender cannot be muted from here: only this device's speaker is silent.
        if (channel.muted && !channel.synced && !music) Text(stringResource(R.string.channel_muted_here_only),
            style = MaterialTheme.typography.bodySmall, color = Kl.muted,
            modifier = Modifier.padding(top = 4.dp).testTag("channel-muted-here-${channel.id}"))
        val silent = channel.muted || channel.banned
        // The sender's input reaches full scale (it clips before it gets here): red for 2 s after the last clip.
        val loud = !silent && channel.level >= CLIP_LEVEL
        var clipping by remember(channel.id) { mutableStateOf(false) }
        LaunchedEffect(loud) { if (loud) clipping = true else { delay(CLIP_HOLD_MS); clipping = false } }
        if (clipping) KlBadge(stringResource(R.string.too_loud), Modifier.padding(top = 6.dp).testTag("channel-clipping-${channel.id}"),
            color = Kl.danger, filled = true)
        LevelMeter(if (silent) 0f else channel.level, Modifier.padding(top = 10.dp),
            color = if (silent) Kl.subtle else if (clipping) Kl.danger else Kl.live, description = stringResource(R.string.channel_level, number))
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 4.dp)) {
            KlIcon(R.drawable.ic_volume, tint = Kl.muted, size = 18.dp)
            Box(Modifier.weight(1f).padding(horizontal = 8.dp).testTag("channel-gain-${channel.id}")) {
                LiveSlider(stringResource(R.string.channel_gain_label, number), channel.gain, { actions.setChannelGain(channel.id, it) },
                    0f..2f, ::percent, showLabel = false)
            }
            Text(bidi(percent(channel.gain)), style = MaterialTheme.typography.labelMedium, color = Kl.foreground,
                modifier = Modifier.widthIn(min = 44.dp))
            KlButton(stringResource(if (channel.muted) R.string.channel_unmute else R.string.channel_mute),
                { actions.setChannelMuted(channel.id, !channel.muted) },
                Modifier.widthIn(min = 96.dp).testTag("channel-mute-${channel.id}"),
                if (channel.muted) ButtonVariant.PRIMARY else ButtonVariant.SECONDARY)
        }
    }
}

/** What a yellow or red light means for this channel (0.8.5): its main cause, or the general
 *  advice for a red light without one; null while green. */
@Composable
private fun signalHint(channel: Channel): Pair<String, androidx.compose.ui.graphics.Color>? {
    if (channel.signal == LinkQuality.GOOD) return null
    val color = if (channel.signal == LinkQuality.POOR) Kl.danger else Kl.warning
    val text = when (channel.signalCause) {
        LinkCause.WIFI_LOST -> stringResource(R.string.signal_cause_wifi_lost)
        LinkCause.WIFI_LATE -> stringResource(R.string.signal_cause_wifi_late)
        LinkCause.PHONE -> stringResource(R.string.signal_cause_phone)
        LinkCause.WEAK_WIFI -> stringResource(R.string.signal_cause_weak_wifi, channel.link.rssi ?: WifiSignal.WEAK_DBM)
        null -> if (channel.signal == LinkQuality.POOR) stringResource(R.string.signal_poor_hint) else return null
    }
    return text to color
}

/** Signal light (0.8.4): green, yellow or red from the channel's dropouts in the last 10 s. */
@Composable
private fun SignalBadge(channel: Channel) {
    val (text, color) = when (channel.signal) {
        LinkQuality.GOOD -> R.string.signal_good to Kl.live
        LinkQuality.FAIR -> R.string.signal_fair to Kl.warning
        LinkQuality.POOR -> R.string.signal_poor to Kl.danger
    }
    val label = stringResource(text)
    val shape = RoundedCornerShape(50)
    Row(Modifier.clip(shape).border(1.dp, Kl.border, shape).padding(horizontal = 8.dp, vertical = 2.dp)
        .testTag("channel-signal-${channel.id}").semantics(mergeDescendants = true) { contentDescription = label },
        verticalAlignment = Alignment.CenterVertically) {
        StatusDot(color, Modifier.size(7.dp))
        Text(label, color = if (channel.signal == LinkQuality.GOOD) Kl.muted else color, style = MaterialTheme.typography.labelSmall,
            maxLines = 1, softWrap = false, modifier = Modifier.padding(start = 5.dp))
    }
}

/** Elapsed recording time: "mm:ss", "h:mm:ss" from one hour. */
internal fun recordingTime(seconds: Int): String {
    val s = seconds.coerceAtLeast(0)
    return if (s >= 3600) String.format(Locale.ROOT, "%d:%02d:%02d", s / 3600, s / 60 % 60, s % 60)
    else String.format(Locale.ROOT, "%02d:%02d", s / 60, s % 60)
}

/** Record button by the master volume: Record, then a red dot, the elapsed time and Stop; the saved file or an error after a take. */
@Composable
private fun RecordingControls(ui: AppUiState, actions: AppActions) {
    val recording = ui.session.recording
    val hosting = ui.session.mode == Mode.HOST && ui.background && !ui.session.engineError
    Column(Modifier.padding(top = 4.dp, bottom = 8.dp).testTag("recording")) {
        if (recording.state == RecordingState.RECORDING) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                StatusDot(Kl.danger, Modifier.size(10.dp))
                Text(stringResource(R.string.record_active, bidi(recordingTime(recording.seconds))), style = MaterialTheme.typography.titleSmall,
                    color = Kl.foreground, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(horizontal = 8.dp).weight(1f).testTag("record-elapsed"))
                KlButton(stringResource(R.string.record_stop), actions::stopRecording, Modifier.testTag("record-stop"),
                    ButtonVariant.SECONDARY, icon = R.drawable.ic_stop)
            }
        } else {
            KlButton(stringResource(R.string.record_start), actions::startRecording, Modifier.fillMaxWidth().testTag("record-start"),
                ButtonVariant.OUTLINE, enabled = hosting, icon = R.drawable.ic_record)
        }
        val saved = recording.fileName?.takeIf { recording.state != RecordingState.RECORDING }
        val error = recording.error?.takeIf { recording.state == RecordingState.ERROR }
        if (error != null) Text(stringResource(when (error) {
            RecordingError.NO_SPACE -> R.string.record_error_space
            RecordingError.STORAGE -> R.string.record_error_storage
            RecordingError.ENCODER -> R.string.record_error_encoder
        }), style = MaterialTheme.typography.bodySmall, color = Kl.danger,
            modifier = Modifier.padding(top = 6.dp).testTag("record-error").semantics { liveRegion = LiveRegionMode.Polite })
        if (saved != null) Text(stringResource(if (ui.sharedMusicFolder) R.string.record_saved else R.string.record_saved_app, saved),
            style = MaterialTheme.typography.bodySmall, color = Kl.live,
            modifier = Modifier.padding(top = 6.dp).testTag("record-saved").semantics { liveRegion = LiveRegionMode.Polite })
        else if (error == null && recording.state != RecordingState.RECORDING) Text(stringResource(R.string.record_hint),
            style = MaterialTheme.typography.bodySmall, color = Kl.muted, modifier = Modifier.padding(top = 6.dp))
    }
}

@Composable
private fun EmptyStrip(number: Int) {
    KlCard(Modifier.testTag("channel-empty-$number"), dashed = true, padding = 12.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(stringResource(R.string.channel_number, number), style = MaterialTheme.typography.titleSmall, color = Kl.muted, modifier = Modifier.weight(1f))
            Text(stringResource(R.string.channel_waiting), style = MaterialTheme.typography.bodySmall, color = Kl.subtle)
        }
    }
}

@Composable
private fun ConnectTab(ui: AppUiState, actions: AppActions) {
    KlCard(Modifier.testTag("connect-senders")) {
        SectionTitle(stringResource(R.string.connect_senders), detail = stringResource(R.string.connect_senders_hint))
        ui.connectQr?.let { qr ->
            Box(Modifier.fillMaxWidth().padding(vertical = 8.dp), contentAlignment = Alignment.Center) {
                TextQr(qr, stringResource(R.string.connect_qr_label), Modifier.fillMaxWidth(0.75f).testTag("connect-qr"))
            }
            Text(stringResource(R.string.connect_qr_hint), style = MaterialTheme.typography.bodySmall, color = Kl.muted,
                modifier = Modifier.padding(bottom = 12.dp))
        }
        Text(stringResource(R.string.use_this_ip), style = MaterialTheme.typography.bodySmall, color = Kl.muted, modifier = Modifier.padding(top = 4.dp))
        Text(bidi(ui.localIps), style = MaterialTheme.typography.titleLarge, color = Kl.foreground, modifier = Modifier.padding(vertical = 4.dp))
        KlButton(stringResource(R.string.copy_ip), { actions.copyIp(ui.localIps) }, Modifier.fillMaxWidth(), ButtonVariant.OUTLINE)
    }
    KlCard(Modifier.testTag("hotspot")) {
        SectionTitle(stringResource(R.string.hotspot_title), detail = stringResource(R.string.builtin_wifi_hint))
        KlSwitchRow(stringResource(R.string.share_internet), ui.shareInternet, actions::setShareInternet,
            Modifier.testTag("share-internet"), detail = stringResource(R.string.share_internet_detail))
        if (ui.shareInternet) SystemHotspotPanel(ui, actions) else AppHotspotPanel(ui, actions)
    }
}

/** "Share internet" off: the app's own local-only hotspot (no Internet) with its Wi-Fi QR. */
@Composable
private fun AppHotspotPanel(ui: AppUiState, actions: AppActions) {
    val hotspot = ui.hotspot
    Text(stringResource(R.string.hotspot_hint), style = MaterialTheme.typography.bodySmall, color = Kl.muted, modifier = Modifier.padding(top = 8.dp))
    if (hotspot.ssid != null) {
        Box(Modifier.fillMaxWidth().padding(vertical = 8.dp), contentAlignment = Alignment.Center) {
            WifiQr(hotspot.ssid, hotspot.password, stringResource(R.string.hotspot_qr_label), Modifier.fillMaxWidth().testTag("hotspot-qr"))
        }
        Text(stringResource(R.string.hotspot_qr_hint), style = MaterialTheme.typography.bodySmall, color = Kl.muted)
    }
    Text(when {
        hotspot.starting -> stringResource(R.string.hotspot_starting)
        hotspot.failed -> stringResource(R.string.hotspot_failed)
        hotspot.ssid != null -> stringResource(R.string.hotspot_details, bidi(hotspot.ssid), bidi(hotspot.password ?: "—"))
        else -> stringResource(R.string.hotspot_idle)
    }, style = MaterialTheme.typography.bodyMedium, color = if (hotspot.failed) Kl.danger else Kl.foreground,
        modifier = Modifier.padding(vertical = 8.dp).testTag("hotspot-status"))
    KlButton(stringResource(if (hotspot.ssid != null) R.string.hotspot_stop else R.string.hotspot_start), actions::toggleHotspot,
        Modifier.fillMaxWidth().testTag("hotspot-toggle"), if (hotspot.ssid != null) ButtonVariant.SECONDARY else ButtonVariant.PRIMARY,
        enabled = !hotspot.starting, icon = R.drawable.ic_wifi)
    KlButton(stringResource(R.string.hotspot_system), actions::openHotspotSettings, Modifier.fillMaxWidth().padding(top = 4.dp), ButtonVariant.GHOST)
}

/**
 * "Share internet" on: Android only lets the user turn on an internet-sharing hotspot, so this
 * opens the system settings and shows the address senders use once that hotspot is detected.
 */
@Composable
private fun SystemHotspotPanel(ui: AppUiState, actions: AppActions) {
    val addresses = ui.systemHotspot
    Text(stringResource(R.string.share_internet_explain), style = MaterialTheme.typography.bodySmall, color = Kl.muted,
        modifier = Modifier.padding(top = 8.dp))
    if (addresses.isEmpty()) {
        Text(stringResource(R.string.system_hotspot_waiting), style = MaterialTheme.typography.bodyMedium, color = Kl.foreground,
            modifier = Modifier.padding(vertical = 8.dp).testTag("system-hotspot-status").semantics { liveRegion = LiveRegionMode.Polite })
    } else {
        Text(stringResource(R.string.system_hotspot_on), style = MaterialTheme.typography.bodyMedium, color = Kl.live,
            modifier = Modifier.padding(top = 8.dp).testTag("system-hotspot-status").semantics { liveRegion = LiveRegionMode.Polite })
        Text(stringResource(R.string.use_this_ip), style = MaterialTheme.typography.bodySmall, color = Kl.muted, modifier = Modifier.padding(top = 8.dp))
        Text(bidi(addresses.joinToString(", ")), style = MaterialTheme.typography.titleLarge, color = Kl.foreground,
            modifier = Modifier.padding(vertical = 4.dp).testTag("system-hotspot-ip"))
        val qr = remember(addresses) { ConnectQr.payload(addresses) }
        Box(Modifier.fillMaxWidth().padding(vertical = 8.dp), contentAlignment = Alignment.Center) {
            TextQr(qr, stringResource(R.string.connect_qr_label), Modifier.fillMaxWidth(0.75f).testTag("system-hotspot-qr"))
        }
        Text(stringResource(R.string.system_hotspot_credentials), style = MaterialTheme.typography.bodySmall, color = Kl.muted,
            modifier = Modifier.padding(bottom = 8.dp))
    }
    KlButton(stringResource(R.string.hotspot_system), actions::openHotspotSettings, Modifier.fillMaxWidth().testTag("open-hotspot-settings"),
        if (addresses.isEmpty()) ButtonVariant.PRIMARY else ButtonVariant.OUTLINE, icon = R.drawable.ic_wifi)
}

@Composable
private fun SettingsTab(ui: AppUiState, actions: AppActions, onBluetooth: () -> Unit) {
    KlCard {
        SectionTitle(stringResource(R.string.audio_devices), detail = stringResource(R.string.output_hint))
        KlButton(stringResource(R.string.wired_output), { actions.pickOutput(false) }, Modifier.fillMaxWidth(), ButtonVariant.OUTLINE)
        KlButton(stringResource(R.string.bluetooth_output), onBluetooth, Modifier.fillMaxWidth().padding(top = 8.dp), ButtonVariant.OUTLINE)
    }
    TransportCard(ui, actions)
    KlCard {
        SectionTitle(stringResource(R.string.advanced_connection), detail = stringResource(R.string.latency_tips))
        KlSlider(stringResource(R.string.added_delay), ui.delayMs.toFloat(), { actions.setDelay(it.roundToInt()) }, 0f..500f, { "${it.roundToInt()} ms" })
        Text(stringResource(R.string.delay_hint), style = MaterialTheme.typography.bodySmall, color = Kl.muted)
        val session = ui.session
        Text(stringResource(R.string.network_stats, session.rttMs?.toString() ?: "—", session.queuedMs, session.underruns),
            style = MaterialTheme.typography.bodySmall, color = Kl.muted, modifier = Modifier.padding(vertical = 8.dp))
        KlButton(stringResource(R.string.restart_receiver), actions::restartReceiver, Modifier.fillMaxWidth(), ButtonVariant.OUTLINE)
    }
    RememberedDevicesCard(ui.session.channels, actions)
}
