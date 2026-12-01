package com.karaokelink.presentation

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.karaokelink.R
import com.karaokelink.domain.Mode
import com.karaokelink.presentation.ui.*
import com.karaokelink.update.UpdateState

/** Sheets and dialogs that survive rotation and Activity recreation (saved by name). */
internal enum class Overlay { GUIDE, LANGUAGE, MANUAL, CHANGELOG, ABOUT, MIC_SETTINGS, CONNECTION_HELP, STOP_MAIN, LEAVE_SENDER, BLUETOOTH_WARNING }

/** Root of the app: header, the screen for the current role and any open overlay. */
@Composable
internal fun KaraokeLinkApp(ui: AppUiState, actions: AppActions, offerGuide: Boolean) {
    var overlayName by rememberSaveable { mutableStateOf(if (offerGuide && ui.session.mode == Mode.HOME) Overlay.GUIDE.name else null) }
    val overlay = overlayName?.let { Overlay.valueOf(it) }
    fun show(value: Overlay?) { overlayName = value?.name }
    var senderStep by rememberSaveable { mutableStateOf(false) }
    val mode = ui.session.mode
    val live = mode == Mode.MIC && (ui.session.peers > 0 || ui.background)
    // Overlays that belong to one role close when the role changes underneath them.
    LaunchedEffect(mode) {
        val owner = when (overlay) {
            Overlay.MIC_SETTINGS, Overlay.LEAVE_SENDER, Overlay.CONNECTION_HELP -> Mode.MIC
            Overlay.STOP_MAIN, Overlay.BLUETOOTH_WARNING -> Mode.HOST
            else -> null
        }
        if (owner != null && owner != mode) show(null)
        if (mode != Mode.HOME) senderStep = false
    }
    val back: (() -> Unit)? = when {
        mode == Mode.HOST -> { { show(Overlay.STOP_MAIN) } }
        mode == Mode.MIC && live -> { { show(Overlay.LEAVE_SENDER) } }
        mode == Mode.MIC -> { { senderStep = true; actions.goHome() } }
        senderStep -> { { senderStep = false } }
        else -> null
    }
    BackHandler(enabled = back != null) { back?.invoke() }

    Column(Modifier.fillMaxSize().background(Kl.background).safeDrawingPadding()) {
        Header(
            subtitle = when (mode) {
                Mode.HOME -> stringResource(if (senderStep) R.string.role_sender else R.string.tagline)
                Mode.HOST -> stringResource(R.string.role_main)
                Mode.MIC -> stringResource(R.string.role_sender) + " · " + stringResource(sourceName(ui.activeKind))
            },
            onBack = back,
            onHelp = { show(Overlay.GUIDE) }
        )
        Box(Modifier.weight(1f).fillMaxWidth()) {
            when (mode) {
                Mode.HOME -> if (senderStep) SourceScreen(ui, actions) else StartScreen(
                    actions, update = if (ui.background) UpdateState.Idle else ui.update, onSender = { senderStep = true },
                    onLanguage = { show(Overlay.LANGUAGE) }, onGuide = { show(Overlay.GUIDE) },
                    onInfo = { show(it) })
                Mode.MIC -> SenderScreen(ui, actions, onSettings = { show(Overlay.MIC_SETTINGS) },
                    onHelp = { show(Overlay.CONNECTION_HELP) }, onChangeSource = { senderStep = true; actions.goHome() })
                Mode.HOST -> MixerScreen(ui, actions, onStop = { show(Overlay.STOP_MAIN) }, onBluetooth = { show(Overlay.BLUETOOTH_WARNING) })
            }
        }
    }

    val close = { show(null) }
    when (overlay) {
        Overlay.GUIDE -> GettingStartedDialog(onFinish = { actions.guideCompleted(); close() })
        Overlay.LANGUAGE -> LanguageDialog(onSelect = { close(); actions.selectLanguage(it) }, onDismiss = close)
        Overlay.MANUAL -> ManualSheet(onDismiss = close, onGuide = { show(Overlay.GUIDE) })
        Overlay.CHANGELOG -> ChangelogSheet(onDismiss = close)
        Overlay.ABOUT -> AboutSheet(actions, ui.update, onDismiss = close)
        Overlay.MIC_SETTINGS -> MicSettingsSheet(ui, actions, onDismiss = close)
        Overlay.CONNECTION_HELP -> KlDialog(stringResource(R.string.main_not_found), stringResource(R.string.connection_steps),
            stringResource(R.string.got_it), onConfirm = close, onDismiss = close)
        Overlay.STOP_MAIN -> KlDialog(stringResource(R.string.stop_main_title), stringResource(R.string.stop_main_warning),
            stringResource(R.string.stop_and_home), onConfirm = { close(); actions.goHome() }, onDismiss = close,
            dismiss = stringResource(R.string.keep_running), destructive = true)
        Overlay.LEAVE_SENDER -> KlDialog(stringResource(R.string.leave_sender_title), stringResource(R.string.leave_sender_warning),
            stringResource(R.string.stop_and_home), onConfirm = { close(); actions.goHome() }, onDismiss = close,
            dismiss = stringResource(R.string.keep_running), destructive = true)
        Overlay.BLUETOOTH_WARNING -> KlDialog(stringResource(R.string.bluetooth_delay), stringResource(R.string.bluetooth_hint),
            stringResource(R.string.select_device), onConfirm = { close(); actions.pickOutput(true) }, onDismiss = close,
            dismiss = stringResource(R.string.cancel))
        null -> Unit
    }
    ui.deviceChoice?.let { DeviceChoiceDialog(it, actions) }
    if (ui.scanning) QrScanScreen(actions::finishScan)
}

@Composable
private fun Header(subtitle: String, onBack: (() -> Unit)?, onHelp: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 60.dp).padding(start = if (onBack == null) 16.dp else 4.dp, end = 4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (onBack != null) KlIconButton(R.drawable.ic_back, stringResource(R.string.back), onBack)
        else IconTile(R.drawable.ic_launcher_foreground, size = 36.dp, iconSize = 36.dp)
        Column(Modifier.weight(1f).padding(start = 10.dp).testTag("app-header")) {
            Text("KaraokeLink", style = MaterialTheme.typography.titleMedium, color = Kl.foreground, maxLines = 1,
                modifier = Modifier.semantics { heading() })
            Text(subtitle, style = MaterialTheme.typography.bodySmall, color = Kl.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        KlIconButton(R.drawable.ic_help, stringResource(R.string.help), onHelp)
    }
}

internal fun sourceName(kind: com.karaokelink.domain.ChannelKind) =
    if (kind == com.karaokelink.domain.ChannelKind.MUSIC) R.string.source_music else R.string.source_mic

@Composable
private fun DeviceChoiceDialog(choice: DeviceChoice, actions: AppActions) {
    KlSheet(stringResource(if (choice.output) R.string.select_output else R.string.input_device), null, onDismiss = actions::dismissDeviceChoice) {
        choice.options.forEach { option ->
            KlButton(option.name, { actions.selectDevice(choice, option.id) }, Modifier.fillMaxWidth().padding(vertical = 4.dp), ButtonVariant.OUTLINE)
        }
    }
}
