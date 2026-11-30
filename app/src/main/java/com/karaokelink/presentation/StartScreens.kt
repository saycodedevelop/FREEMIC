package com.karaokelink.presentation

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.karaokelink.R
import com.karaokelink.core.network.HostSessions
import com.karaokelink.domain.ChannelKind
import com.karaokelink.presentation.ui.*

/** Scrolling page column, centred and width-limited on tablets/landscape. */
@Composable
internal fun Page(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    Box(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), contentAlignment = Alignment.TopCenter) {
        Column(modifier.widthIn(max = 720.dp).fillMaxWidth().padding(horizontal = 16.dp).padding(bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp), content = content)
    }
}

@Composable
private fun RoleCard(icon: Int, title: String, detail: String, action: String, variant: ButtonVariant, tag: String,
                     onClick: () -> Unit, enabled: Boolean = true, note: String? = null) {
    KlCard(Modifier.testTag(tag)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconTile(icon, tint = if (enabled) Kl.foreground else Kl.subtle)
            Text(title, style = MaterialTheme.typography.titleMedium, color = if (enabled) Kl.foreground else Kl.muted,
                modifier = Modifier.padding(start = 12.dp).weight(1f).semantics { heading() })
        }
        Text(detail, style = MaterialTheme.typography.bodyMedium, color = Kl.muted, modifier = Modifier.padding(top = 10.dp, bottom = 12.dp))
        if (note != null) Text(note, style = MaterialTheme.typography.bodySmall, color = Kl.warning, modifier = Modifier.padding(bottom = 10.dp).testTag("$tag-note"))
        KlButton(action, onClick, Modifier.fillMaxWidth(), variant, enabled = enabled)
    }
}

@Composable
internal fun StartScreen(actions: AppActions, update: com.karaokelink.update.UpdateState, onSender: () -> Unit, onLanguage: () -> Unit, onGuide: () -> Unit, onInfo: (Overlay) -> Unit) {
    Page {
        Text(stringResource(R.string.start_title), style = MaterialTheme.typography.headlineSmall, color = Kl.foreground,
            modifier = Modifier.padding(top = 4.dp).semantics { heading() })
        UpdateBanner(update, actions)
        Row(verticalAlignment = Alignment.CenterVertically) {
            KlIcon(R.drawable.ic_wifi, tint = Kl.muted, size = 18.dp)
            Text(stringResource(R.string.start_detail), style = MaterialTheme.typography.bodyMedium, color = Kl.muted, modifier = Modifier.padding(start = 8.dp))
        }
        RoleCard(R.drawable.ic_speaker, stringResource(R.string.role_main), stringResource(R.string.main_detail, HostSessions.MAX_MICROPHONES),
            stringResource(R.string.start_main), ButtonVariant.PRIMARY, "role-main", actions::startMain)
        RoleCard(R.drawable.ic_send, stringResource(R.string.role_sender), stringResource(R.string.sender_detail),
            stringResource(R.string.start_sender), ButtonVariant.SECONDARY, "role-sender", onSender)
        KlButton(stringResource(R.string.guide_open), onGuide, Modifier.fillMaxWidth(), ButtonVariant.GHOST, icon = R.drawable.ic_help)
        Text(stringResource(R.string.latency_hint), style = MaterialTheme.typography.bodySmall, color = Kl.muted)
        KlCard(Modifier.testTag("app-info"), padding = 4.dp) {
            for ((overlay, label, tag) in listOf(
                Triple(Overlay.MANUAL, R.string.info_manual, "user-manual"),
                Triple(Overlay.CHANGELOG, R.string.info_changelog, "changelog"),
                Triple(Overlay.ABOUT, R.string.info_about, "about"))) {
                ListAction(stringResource(label), { onInfo(overlay) }, Modifier.testTag(tag))
            }
            ListAction(stringResource(R.string.language), onLanguage, Modifier.testTag("language-picker"))
        }
    }
}

@Composable
internal fun ListAction(text: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    Row(
        modifier.fillMaxWidth().heightIn(min = 48.dp)
            .clip(androidx.compose.foundation.shape.RoundedCornerShape(Kl.radiusSmall))
            .clickable(role = androidx.compose.ui.semantics.Role.Button, onClick = onClick)
            .padding(horizontal = 12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(text, style = MaterialTheme.typography.bodyLarge, color = Kl.foreground, modifier = Modifier.weight(1f))
        KlIcon(R.drawable.ic_chevron, tint = Kl.subtle, size = 18.dp)
    }
}

@Composable
internal fun SourceScreen(ui: AppUiState, actions: AppActions) {
    Page {
        Text(stringResource(R.string.source_title), style = MaterialTheme.typography.headlineSmall, color = Kl.foreground,
            modifier = Modifier.padding(top = 4.dp).semantics { heading() })
        Text(stringResource(R.string.source_detail, HostSessions.MAX_MICROPHONES), style = MaterialTheme.typography.bodyMedium, color = Kl.muted)
        RoleCard(R.drawable.ic_mic, stringResource(R.string.source_mic), stringResource(R.string.mic_source_detail),
            stringResource(R.string.choose_mic), ButtonVariant.PRIMARY, "source-mic", { actions.chooseSource(ChannelKind.MIC) })
        RoleCard(R.drawable.ic_music, stringResource(R.string.source_music), stringResource(R.string.music_source_detail),
            stringResource(R.string.choose_music), ButtonVariant.SECONDARY, "source-music", { actions.chooseSource(ChannelKind.MUSIC) },
            enabled = ui.musicSupported,
            note = if (ui.musicSupported) null else stringResource(R.string.music_requires_android10, ui.androidRelease))
    }
}
