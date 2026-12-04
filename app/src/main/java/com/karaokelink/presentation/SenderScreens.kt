package com.karaokelink.presentation

import androidx.compose.foundation.layout.*
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.karaokelink.R
import com.karaokelink.domain.ChannelKind
import com.karaokelink.domain.Host
import com.karaokelink.domain.SessionState
import com.karaokelink.domain.SpeakerSilence
import com.karaokelink.presentation.ui.*
import kotlinx.coroutines.delay
import kotlin.math.roundToInt

/** Peak below which captured music counts as silence (about -50 dBFS). */
internal const val SILENCE_LEVEL = 0.003f
/** Silence lasting this long while live shows the "app blocks capture" hint. */
internal const val SILENCE_HINT_MS = 5_000L

internal fun percent(value: Float) = "${(value * 100).roundToInt()}%"

internal fun validIp(value: String): Boolean {
    val parts = value.trim().split('.')
    return parts.size == 4 && parts.all { part -> part.isNotEmpty() && part.all(Char::isDigit) && part.toIntOrNull() in 0..255 }
}

/** Sender role: live status and controls, plus discovery of main devices while not live. */
@Composable
internal fun SenderScreen(ui: AppUiState, actions: AppActions, onSettings: () -> Unit, onHelp: () -> Unit, onChangeSource: () -> Unit) {
    val context = LocalContext.current
    val session = ui.session
    val kind = ui.activeKind
    val music = kind == ChannelKind.MUSIC
    val copy = SessionPresenter.describe(context, session, ui.background)
    val live = session.peers > 0
    var discoveryExpanded by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(live) { if (!live) discoveryExpanded = false }
    Page {
        if (live || ui.background || copy.tone == StatusTone.ERROR)
            LiveCard(ui, copy, music, actions, expanded = discoveryExpanded, onToggleDiscovery = { discoveryExpanded = !discoveryExpanded })
        if (music && ui.captureDenied && !live && !ui.background) Notice(stringResource(R.string.capture_denied), Kl.danger, "capture-denied")
        if (!live || discoveryExpanded) Discovery(ui, actions, music, onHelp, onChangeSource)
        SenderNameCard(session.senderName.ifBlank { ui.deviceName }, actions)
        if (live && !music) VoiceCard(ui.session, actions)
        if (music) Text(stringResource(R.string.music_hint), style = MaterialTheme.typography.bodySmall, color = Kl.muted)
        if (!music) {
            KlButton(stringResource(R.string.mic_devices), onSettings, Modifier.fillMaxWidth().testTag("mic-settings"), ButtonVariant.OUTLINE, icon = R.drawable.ic_settings)
            Text(stringResource(R.string.feedback_hint), style = MaterialTheme.typography.bodySmall, color = Kl.muted)
        }
    }
}

@Composable
private fun Notice(text: String, color: androidx.compose.ui.graphics.Color, tag: String) {
    KlCard(Modifier.testTag(tag), raised = true, padding = 12.dp) {
        Row(verticalAlignment = Alignment.Top) {
            StatusDot(color, Modifier.padding(top = 6.dp))
            Text(text, style = MaterialTheme.typography.bodyMedium, color = Kl.foreground, modifier = Modifier.padding(start = 10.dp))
        }
    }
}

@Composable
private fun LiveCard(ui: AppUiState, copy: SessionPresentation, music: Boolean, actions: AppActions, expanded: Boolean, onToggleDiscovery: () -> Unit) {
    val session = ui.session
    val live = session.peers > 0
    val silenced = live && session.micMuted
    val tone = when (copy.tone) { StatusTone.READY -> Kl.live; StatusTone.WAITING -> Kl.warning; StatusTone.ERROR -> Kl.danger }
    // Music that stays silent while live usually means the playing app blocks capture.
    var silentTooLong by remember { mutableStateOf(false) }
    val quiet = music && live && !silenced && session.vu < SILENCE_LEVEL
    LaunchedEffect(quiet) {
        silentTooLong = false
        if (quiet) { delay(SILENCE_HINT_MS); silentTooLong = true }
    }
    KlCard(Modifier.testTag(if (music) "music-session" else "microphone-session")) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconTile(when { music -> R.drawable.ic_music; silenced -> R.drawable.ic_mic_off; else -> R.drawable.ic_mic },
                size = 48.dp, tint = if (silenced) Kl.warning else Kl.foreground)
            Column(Modifier.padding(start = 12.dp).weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    StatusDot(tone)
                    Text(copy.title, style = MaterialTheme.typography.titleMedium, color = Kl.foreground,
                        modifier = Modifier.padding(start = 8.dp).semantics { liveRegion = LiveRegionMode.Polite })
                }
                Text(copy.detail, style = MaterialTheme.typography.bodySmall, color = Kl.muted, modifier = Modifier.padding(top = 2.dp))
            }
            Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                if (music && live && session.stereo) KlBadge(stringResource(R.string.channel_stereo), Modifier.testTag("music-stereo"))
                // 0.9.1: the sound is encrypted on the Wi-Fi.
                if (live && session.encrypted == true) KlBadge(stringResource(R.string.encrypted), Modifier.testTag("sender-encrypted"), color = Kl.live)
            }
        }
        val levelLabel = stringResource(when {
            music && silenced -> R.string.music_level_muted
            music -> R.string.music_level
            silenced -> R.string.mic_level_muted
            else -> R.string.mic_level
        })
        Text(levelLabel, style = MaterialTheme.typography.labelMedium, color = Kl.muted,
            modifier = Modifier.padding(top = 16.dp, bottom = 6.dp).testTag("level-label"))
        LevelMeter(if (silenced) 0f else session.vu, Modifier.testTag("level-meter"), color = if (silenced) Kl.subtle else Kl.live, description = levelLabel)
        if (silenced && !music && session.micMutedByHost) Text(stringResource(R.string.mic_muted_by_main), style = MaterialTheme.typography.bodySmall,
            color = Kl.warning, modifier = Modifier.padding(top = 10.dp).testTag("muted-by-main").semantics { liveRegion = LiveRegionMode.Polite })
        if (live && !music && session.measuring) Text(stringResource(R.string.latency_sender_hint), style = MaterialTheme.typography.bodySmall,
            color = Kl.warning, modifier = Modifier.padding(top = 10.dp).testTag("latency-sender-hint").semantics { liveRegion = LiveRegionMode.Polite })
        // The main device disconnected this phone for a while (KL1 KICK): it reconnects by itself.
        if (!live && session.rejoinIn != null) Text(stringResource(R.string.rejoin_hint), style = MaterialTheme.typography.bodySmall,
            color = Kl.warning, modifier = Modifier.padding(top = 10.dp).testTag("rejoin-hint"))
        // 0.8.4: the connection dropped; sound and settings come back by themselves.
        if (!live && session.reconnecting) Text(stringResource(R.string.reconnecting_hint), style = MaterialTheme.typography.bodySmall,
            color = Kl.warning, modifier = Modifier.padding(top = 10.dp).testTag("reconnecting-hint"))
        // 0.9.1: the main device is older: the sound crosses the Wi-Fi unencrypted.
        if (live && session.encrypted == false) Text(stringResource(R.string.sender_not_encrypted), style = MaterialTheme.typography.bodySmall,
            color = Kl.warning, modifier = Modifier.padding(top = 10.dp).testTag("sender-not-encrypted"))
        // 0.8.4: this phone's own Wi-Fi signal is weak (dropouts are likely).
        if ((live || session.reconnecting) && session.weakWifi) Text(stringResource(R.string.weak_wifi), style = MaterialTheme.typography.bodySmall,
            color = Kl.warning, modifier = Modifier.padding(top = 10.dp).testTag("weak-wifi").semantics { liveRegion = LiveRegionMode.Polite })
        if (silentTooLong) Text(stringResource(R.string.music_silent), style = MaterialTheme.typography.bodySmall, color = Kl.warning,
            modifier = Modifier.padding(top = 10.dp).testTag("music-silent"))
        if (music && live) SpeakerControl(ui, actions)
        if (live) Row(Modifier.padding(top = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            val muteLabel = stringResource(when {
                music && silenced -> R.string.unmute_music
                music -> R.string.mute_music
                silenced -> R.string.unmute_mic
                else -> R.string.mute_mic
            })
            // Mute state lives in the repository, so it survives rotation and Activity recreation.
            KlButton(muteLabel, actions::toggleMute, Modifier.weight(1f).testTag("mute"),
                if (silenced) ButtonVariant.PRIMARY else ButtonVariant.OUTLINE,
                icon = if (silenced) R.drawable.ic_mic else R.drawable.ic_mic_off, contentColor = if (silenced) null else Kl.danger)
            KlButton(stringResource(if (expanded) R.string.hide_mains else R.string.change_main), onToggleDiscovery,
                Modifier.weight(1f), ButtonVariant.OUTLINE)
        }
        if (live || ui.background) KlButton(stringResource(if (live) R.string.disconnect_mic else R.string.cancel_connection), actions::disconnect,
            Modifier.fillMaxWidth().padding(top = 4.dp).testTag("disconnect"), ButtonVariant.GHOST, contentColor = Kl.danger)
    }
}

/** Music sender: "Silence this phone while sending" and what the silencer found out. */
@Composable
private fun SpeakerControl(ui: AppUiState, actions: AppActions) {
    KlSwitchRow(stringResource(R.string.speaker_toggle), ui.silencePhone, actions::setSilencePhone,
        Modifier.padding(top = 12.dp).testTag("silence-phone"), stringResource(R.string.speaker_toggle_detail))
    if (!ui.silencePhone) return
    val (text, color) = when (ui.session.speaker) {
        SpeakerSilence.OFF -> return
        SpeakerSilence.CHECKING -> R.string.speaker_checking to Kl.muted
        SpeakerSilence.SILENCED -> R.string.speaker_silenced to Kl.live
        SpeakerSilence.CAPTURE_MUTED -> R.string.speaker_capture_muted to Kl.warning
        SpeakerSilence.UNAVAILABLE -> R.string.speaker_unavailable to Kl.warning
        SpeakerSilence.MANUAL -> R.string.speaker_manual to Kl.muted
    }
    Text(stringResource(text), style = MaterialTheme.typography.bodySmall, color = color,
        modifier = Modifier.padding(top = 4.dp).testTag("speaker-" + ui.session.speaker.name.lowercase())
            .semantics { liveRegion = LiveRegionMode.Polite })
}

@Composable
private fun Discovery(ui: AppUiState, actions: AppActions, music: Boolean, onHelp: () -> Unit, onChangeSource: () -> Unit) {
    var ip by rememberSaveable { mutableStateOf("") }
    var ipError by rememberSaveable { mutableStateOf(false) }
    var manual by rememberSaveable { mutableStateOf(false) }
    KlCard(Modifier.testTag("discovery")) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            KlBadge(stringResource(R.string.sending_as, stringResource(sourceName(ui.activeKind))), Modifier.weight(1f, fill = false))
            Spacer(Modifier.weight(1f))
            if (!ui.background && ui.session.peers == 0) KlButton(stringResource(R.string.change_source), onChangeSource, variant = ButtonVariant.GHOST)
        }
        SectionTitle(stringResource(R.string.select_main), Modifier.padding(top = 8.dp), stringResource(R.string.open_main_first))
        if (ui.session.hosts.isEmpty()) EmptyHosts(actions, onHelp)
        ui.session.hosts.forEach { host -> HostRow(host) { actions.connect(host.ip) } }
        QrConnect(ui.qr, actions)
        if (music) Text(stringResource(R.string.capture_consent_hint), style = MaterialTheme.typography.bodySmall, color = Kl.muted,
            modifier = Modifier.padding(top = 8.dp))
        KlButton((if (manual) "− " else "+ ") + stringResource(R.string.connect_ip), { manual = !manual },
            Modifier.fillMaxWidth().padding(top = 8.dp), ButtonVariant.GHOST)
        if (manual) {
            Text(stringResource(R.string.ip_hint), style = MaterialTheme.typography.bodySmall, color = Kl.muted, modifier = Modifier.padding(bottom = 6.dp))
            val connect = { if (validIp(ip)) { ipError = false; actions.connect(ip.trim()) } else ipError = true }
            KlTextField(ip, { ip = it; ipError = false }, stringResource(R.string.ip_example), Modifier.testTag("ip-input"),
                error = if (ipError) stringResource(R.string.ip_invalid) else null, onDone = connect)
            KlButton(stringResource(R.string.connect_this_ip), connect, Modifier.fillMaxWidth().padding(top = 8.dp))
        }
    }
}

/** "Scan QR code": the button, then the search for the scanned main device or what went wrong. */
@Composable
private fun QrConnect(state: QrConnectState, actions: AppActions) {
    if (state is QrConnectState.Searching) {
        KlCard(Modifier.padding(top = 8.dp).testTag("qr-searching"), raised = true, padding = 12.dp) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                CircularProgressIndicator(Modifier.size(20.dp), color = Kl.foreground, trackColor = Kl.border, strokeWidth = 2.dp)
                Text(stringResource(R.string.qr_searching, bidi(state.hosts.joinToString(", "))), style = MaterialTheme.typography.bodyMedium,
                    color = Kl.foreground, modifier = Modifier.padding(start = 12.dp).weight(1f).semantics { liveRegion = LiveRegionMode.Polite })
            }
            KlButton(stringResource(R.string.cancel), actions::cancelQr, Modifier.fillMaxWidth().padding(top = 8.dp).testTag("qr-cancel"), ButtonVariant.GHOST)
        }
        return
    }
    KlButton(stringResource(R.string.qr_scan), actions::scanQr, Modifier.fillMaxWidth().padding(top = 8.dp).testTag("qr-scan"),
        ButtonVariant.OUTLINE, icon = R.drawable.ic_qr)
    if (state is QrConnectState.Failed) {
        val text = when (state.error) {
            QrError.INVALID -> stringResource(R.string.qr_invalid)
            QrError.NOT_FOUND -> stringResource(R.string.qr_not_found, bidi(state.hosts.joinToString(", ")))
            QrError.CAMERA_DENIED -> stringResource(R.string.qr_camera_denied)
            QrError.CAMERA_BLOCKED -> stringResource(R.string.qr_camera_blocked)
            QrError.NO_CAMERA -> stringResource(R.string.qr_no_camera)
            QrError.FAILED -> stringResource(R.string.qr_failed)
        }
        Box(Modifier.padding(top = 8.dp)) {
            Notice(text, if (state.error == QrError.CAMERA_DENIED) Kl.warning else Kl.danger, "qr-error")
        }
        if (state.error == QrError.CAMERA_BLOCKED) KlButton(stringResource(R.string.qr_open_settings), actions::openAppSettings,
            Modifier.fillMaxWidth().padding(top = 4.dp).testTag("qr-settings"), ButtonVariant.GHOST)
    }
}

@Composable
private fun EmptyHosts(actions: AppActions, onHelp: () -> Unit) {
    KlCard(raised = true, padding = 12.dp) {
        Text(stringResource(R.string.no_mains), style = MaterialTheme.typography.titleSmall, color = Kl.foreground)
        Text(stringResource(R.string.discovery_hint), style = MaterialTheme.typography.bodySmall, color = Kl.muted, modifier = Modifier.padding(top = 4.dp))
        // On the main device's hotspot Android asks whether to keep a Wi-Fi without Internet.
        Text(stringResource(R.string.no_internet_tip), style = MaterialTheme.typography.bodySmall, color = Kl.muted,
            modifier = Modifier.padding(top = 4.dp, bottom = 8.dp).testTag("no-internet-tip"))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            KlButton(stringResource(R.string.search_again), actions::searchAgain, Modifier.weight(1f), ButtonVariant.OUTLINE)
            KlButton(stringResource(R.string.connection_help), onHelp, Modifier.weight(1f), ButtonVariant.OUTLINE)
        }
    }
}

@Composable
private fun HostRow(host: Host, onConnect: () -> Unit) {
    KlCard(Modifier.padding(top = 8.dp).testTag("host-${host.ip}"), raised = true, padding = 12.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconTile(R.drawable.ic_speaker, size = 36.dp)
            Column(Modifier.weight(1f).padding(start = 12.dp)) {
                Text(host.name, style = MaterialTheme.typography.titleSmall, color = Kl.foreground)
                Text(bidi(host.ip), style = MaterialTheme.typography.bodySmall, color = Kl.muted)
            }
        }
        KlButton(stringResource(R.string.connect_host, bidi(host.name)), onConnect, Modifier.fillMaxWidth().padding(top = 10.dp))
    }
}

/** "Your voice": this phone's channel on the main device (volume, bass, treble, reverb, echo), set
 *  there with no added delay; hidden behind a hint when the main device does not share it. */
@Composable
private fun VoiceCard(session: SessionState, actions: AppActions) {
    val mix = session.ownChannel
    KlCard(Modifier.testTag("mic-controls")) {
        SectionTitle(stringResource(R.string.your_voice), detail = stringResource(if (mix != null) R.string.own_channel_hint else R.string.adjust_on_main))
        if (mix != null) {
            // Presets need the echo: only a main device that has it (0.8+). One request sets all four values.
            mix.echo?.let { echo ->
                PresetChips(SoundPreset(mix.bass, mix.treble, mix.reverb, echo), "own", "own") { p ->
                    actions.setOwnChannel(bass = p.bass, treble = p.treble, reverb = p.reverb, echo = p.echo)
                }
            }
            LiveSlider(stringResource(R.string.mic_gain), mix.gain, { actions.setOwnChannel(gain = it) }, 0f..2f, ::percent, Modifier.testTag("own-gain"))
            LiveSlider(stringResource(R.string.bass), mix.bass, { actions.setOwnChannel(bass = it) }, -12f..12f, ::decibels, Modifier.testTag("own-bass"))
            LiveSlider(stringResource(R.string.treble), mix.treble, { actions.setOwnChannel(treble = it) }, -12f..12f, ::decibels, Modifier.testTag("own-treble"))
            LiveSlider(stringResource(R.string.reverb), mix.reverb, { actions.setOwnChannel(reverb = it) }, 0f..1f, ::percent, Modifier.testTag("own-reverb"))
            // A main device before 0.8 has no echo: no slider.
            mix.echo?.let { echo -> LiveSlider(stringResource(R.string.channel_echo), echo, { actions.setOwnChannel(echo = it) }, 0f..1f, ::percent, Modifier.testTag("own-echo")) }
        }
    }
}

@Composable
internal fun MicSettingsSheet(ui: AppUiState, actions: AppActions, onDismiss: () -> Unit) {
    val fx = ui.fx
    var advanced by rememberSaveable { mutableStateOf(false) }
    val off = stringResource(R.string.off)
    // The app language's decimal mark, always with digits 0-9 (Arabic too, like the PC app and the web).
    val locale = AppLanguage.withLatinDigits(LocalConfiguration.current.locales[0])
    KlSheet(stringResource(R.string.mic_settings), stringResource(R.string.mic_settings_hint), onDismiss, Modifier.testTag("settings-sheet")) {
        KlButton(stringResource(R.string.select_input), actions::pickInput, Modifier.fillMaxWidth(), ButtonVariant.OUTLINE)
        Text(stringResource(R.string.input_hint), style = MaterialTheme.typography.bodySmall, color = Kl.muted, modifier = Modifier.padding(vertical = 8.dp))
        KlButton((if (advanced) "− " else "+ ") + stringResource(R.string.advanced_voice), { advanced = !advanced }, Modifier.fillMaxWidth(), ButtonVariant.GHOST)
        if (advanced) {
            KlSlider(stringResource(R.string.noise_gate), fx.gate, { actions.effects(fx.copy(gate = it)) }, 0f..0.08f,
                { if (it <= 0f) off else String.format(locale, "%.3f", it) })
        }
    }
}
