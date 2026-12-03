package com.karaokelink.presentation

import androidx.compose.foundation.layout.*
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.karaokelink.R
import com.karaokelink.presentation.ui.*
import com.karaokelink.update.ReleaseParser
import com.karaokelink.update.UpdateError
import com.karaokelink.update.UpdateState
import com.karaokelink.update.release

/** One line describing the update state; null when there is nothing to say. */
@Composable
private fun updateMessage(state: UpdateState): String? = when (state) {
    UpdateState.Idle -> null
    UpdateState.Checking -> stringResource(R.string.update_checking)
    UpdateState.UpToDate -> stringResource(R.string.update_latest)
    is UpdateState.Available -> stringResource(R.string.update_available, bidi(state.release.version.toString()))
    is UpdateState.Downloading -> stringResource(R.string.update_downloading, state.percent.coerceAtLeast(0))
    is UpdateState.Verifying -> stringResource(R.string.update_verifying)
    is UpdateState.Ready -> stringResource(if (state.needsPermission) R.string.update_permission else R.string.update_ready, bidi(state.release.version.toString()))
    is UpdateState.Failed -> stringResource(when (state.error) {
        UpdateError.NETWORK -> R.string.update_error_network
        UpdateError.RATE_LIMITED -> R.string.update_error_busy
        UpdateError.CHECKSUM, UpdateError.SIGNATURE -> R.string.update_error_unsafe
        UpdateError.STORAGE -> R.string.update_error_storage
        UpdateError.INSTALLER -> R.string.update_error_installer
    })
}

/** The single action for a state that has a found release (banner and About share it). */
@Composable
private fun ReleaseAction(state: UpdateState, actions: AppActions, modifier: Modifier = Modifier) {
    when (state) {
        is UpdateState.Available -> KlButton(stringResource(R.string.update_now), actions::downloadUpdate, modifier.testTag("update-action"))
        is UpdateState.Downloading -> KlButton(stringResource(R.string.cancel), actions::cancelUpdate, modifier.testTag("update-cancel"), ButtonVariant.OUTLINE)
        is UpdateState.Ready -> KlButton(stringResource(R.string.update_install), actions::installUpdate, modifier.testTag("update-action"))
        is UpdateState.Failed -> KlButton(stringResource(R.string.update_retry), actions::retryUpdate, modifier.testTag("update-action"), ButtonVariant.OUTLINE)
        else -> Unit
    }
}

@Composable
private fun Progress(state: UpdateState) {
    // Determinate only: the text already says "checking", and no endless animation runs on the start screen.
    if (state is UpdateState.Downloading)
        LinearProgressIndicator(progress = { state.percent.coerceAtLeast(0) / 100f },
            Modifier.fillMaxWidth().padding(top = 10.dp).testTag("update-progress"),
            color = Kl.foreground, trackColor = Kl.secondary, drawStopIndicator = {})
}

/** Start-screen banner, only while a newer release is known; the start screen is never shown during a session. */
@Composable
internal fun UpdateBanner(state: UpdateState, actions: AppActions) {
    if (state.release == null) return
    KlCard(Modifier.testTag("update-banner"), raised = true, padding = 12.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(updateMessage(state).orEmpty(), style = MaterialTheme.typography.bodyMedium, color = Kl.foreground,
                modifier = Modifier.weight(1f).padding(end = 12.dp).testTag("update-banner-text"))
            ReleaseAction(state, actions)
        }
        Progress(state)
    }
}

/** About-sheet section: current state, release notes, and check / update / install / retry. */
@Composable
internal fun UpdateSection(state: UpdateState, actions: AppActions) {
    val language = Changelog.tagFor(LocalConfiguration.current.locales[0])
    Column(Modifier.fillMaxWidth().padding(top = 16.dp).testTag("update-section")) {
        Text(stringResource(R.string.update_title), style = MaterialTheme.typography.titleMedium, color = Kl.foreground,
            modifier = Modifier.padding(bottom = 4.dp).semantics { heading() })
        updateMessage(state)?.let {
            val color = if (state is UpdateState.Failed) Kl.warning else if (state.release != null) Kl.foreground else Kl.muted
            Text(it, style = MaterialTheme.typography.bodyMedium, color = color, modifier = Modifier.padding(vertical = 4.dp).testTag("update-status"))
        }
        if (state is UpdateState.Available) {
            for (note in ReleaseParser.notes(state.release.body, language)) Row(Modifier.padding(vertical = 2.dp).testTag("update-note")) {
                Text("•", style = MaterialTheme.typography.bodySmall, color = Kl.muted, modifier = Modifier.width(16.dp))
                Text(note, style = MaterialTheme.typography.bodySmall, color = Kl.muted, maxLines = 3)
            }
        }
        if (state is UpdateState.Ready && !state.needsPermission)
            Text(stringResource(R.string.update_confirm), style = MaterialTheme.typography.bodySmall, color = Kl.muted, modifier = Modifier.padding(vertical = 4.dp))
        Progress(state)
        val buttonModifier = Modifier.fillMaxWidth().padding(top = 8.dp)
        if (state.release != null) ReleaseAction(state, actions, buttonModifier)
        else KlButton(stringResource(if (state is UpdateState.Failed) R.string.update_retry else R.string.update_check),
            if (state is UpdateState.Failed) actions::retryUpdate else actions::checkUpdate,
            buttonModifier.testTag("update-check"), ButtonVariant.OUTLINE, enabled = state != UpdateState.Checking)
    }
}
