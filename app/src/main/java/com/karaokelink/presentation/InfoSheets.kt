package com.karaokelink.presentation

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.karaokelink.R
import com.karaokelink.core.network.HostSessions
import com.karaokelink.presentation.ui.*

private data class GuidePage(val eyebrow: Int, val title: Int, val detail: Int, val steps: List<Int>, val icon: Int)
private val guidePages = listOf(
    GuidePage(R.string.setup_prepare, R.string.setup_title, R.string.setup_detail,
        listOf(R.string.setup_wifi, R.string.setup_speaker, R.string.setup_latency), R.drawable.ic_wifi),
    GuidePage(R.string.setup_main_step, R.string.setup_main_title, R.string.setup_main_detail,
        listOf(R.string.setup_main_tap, R.string.setup_main_keep, R.string.setup_main_hotspot), R.drawable.ic_speaker),
    GuidePage(R.string.setup_sender_step, R.string.setup_sender_title, R.string.setup_sender_detail,
        listOf(R.string.setup_sender_choose, R.string.setup_sender_connect, R.string.setup_sender_screen_off), R.drawable.ic_send)
)

/** Three short steps with Skip, Back and Next; also reachable from the help button. */
@Composable
internal fun GettingStartedDialog(onFinish: () -> Unit) {
    var index by rememberSaveable { mutableIntStateOf(0) }
    val page = guidePages[index]
    Dialog(onDismissRequest = onFinish, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Column(
            Modifier.padding(16.dp).widthIn(max = 560.dp).fillMaxWidth().fillMaxHeight(0.88f)
                .clip(RoundedCornerShape(Kl.radiusLarge)).background(Kl.background)
                .border(1.dp, Kl.border, RoundedCornerShape(Kl.radiusLarge)).padding(20.dp).testTag("getting-started")
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(stringResource(R.string.setup_progress, index + 1, guidePages.size), style = MaterialTheme.typography.labelMedium,
                    color = Kl.muted, modifier = Modifier.weight(1f))
                KlButton(stringResource(R.string.skip), onFinish, variant = ButtonVariant.GHOST)
            }
            Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(vertical = 8.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(bottom = 20.dp)) {
                    guidePages.indices.forEach { i ->
                        Box(Modifier.height(4.dp).weight(1f).clip(RoundedCornerShape(50)).background(if (i <= index) Kl.foreground else Kl.secondary))
                    }
                }
                IconTile(page.icon, size = 56.dp)
                Text(stringResource(page.eyebrow), style = MaterialTheme.typography.labelMedium, color = Kl.muted, modifier = Modifier.padding(top = 16.dp))
                Text(stringResource(page.title), style = MaterialTheme.typography.headlineSmall, color = Kl.foreground,
                    modifier = Modifier.padding(vertical = 6.dp).semantics { heading() })
                Text(stringResource(page.detail), style = MaterialTheme.typography.bodyLarge, color = Kl.muted)
                page.steps.forEachIndexed { number, step ->
                    Row(Modifier.padding(top = 14.dp), verticalAlignment = Alignment.Top) {
                        Box(Modifier.size(24.dp).clip(RoundedCornerShape(50)).background(Kl.secondary), contentAlignment = Alignment.Center) {
                            Text("${number + 1}", style = MaterialTheme.typography.labelMedium, color = Kl.foreground)
                        }
                        Text(stringResource(step), style = MaterialTheme.typography.bodyMedium, color = Kl.foreground,
                            modifier = Modifier.padding(start = 12.dp, top = 2.dp))
                    }
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                if (index > 0) KlButton(stringResource(R.string.back), { index-- }, Modifier.weight(1f), ButtonVariant.OUTLINE)
                KlButton(stringResource(if (index == guidePages.lastIndex) R.string.get_started else R.string.next),
                    { if (index == guidePages.lastIndex) onFinish() else index++ }, Modifier.weight(1f))
            }
        }
    }
}

@Composable
internal fun LanguageDialog(onSelect: (String) -> Unit, onDismiss: () -> Unit) {
    val context = LocalContext.current
    val current = remember { AppLanguage.selected(context) }
    val names = listOf(stringResource(R.string.system_language)) + AppLanguage.names
    Dialog(onDismissRequest = onDismiss) {
        Column(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(Kl.radiusLarge)).background(Kl.background)
                .border(1.dp, Kl.border, RoundedCornerShape(Kl.radiusLarge)).padding(vertical = 16.dp).testTag("language-dialog")
        ) {
            Text(stringResource(R.string.language), style = MaterialTheme.typography.titleLarge, color = Kl.foreground,
                modifier = Modifier.padding(horizontal = 20.dp).padding(bottom = 8.dp).semantics { heading() })
            // 14 languages + system default: scroll on short screens, keeping the title and Cancel visible.
            Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).testTag("language-options")) {
                AppLanguage.tags.forEachIndexed { index, tag ->
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = 48.dp)
                            .selectable(selected = tag == current, role = Role.RadioButton, onClick = { onSelect(tag) })
                            .padding(horizontal = 12.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        RadioButton(selected = tag == current, onClick = null,
                            colors = RadioButtonDefaults.colors(selectedColor = Kl.foreground, unselectedColor = Kl.muted))
                        Text(names[index], style = MaterialTheme.typography.bodyLarge, color = Kl.foreground, modifier = Modifier.padding(start = 12.dp))
                    }
                }
            }
            Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp), horizontalArrangement = Arrangement.End) {
                KlButton(stringResource(R.string.cancel), onDismiss, variant = ButtonVariant.GHOST)
            }
        }
    }
}

@Composable
private fun Paragraph(text: String, muted: Boolean = false) {
    Text(text, style = MaterialTheme.typography.bodyMedium, color = if (muted) Kl.muted else Kl.foreground, modifier = Modifier.padding(vertical = 4.dp))
}

@Composable
internal fun AboutSheet(actions: AppActions, update: com.karaokelink.update.UpdateState, onDismiss: () -> Unit) {
    val context = LocalContext.current
    val version = remember { AppInfo.version(context) }
    KlSheet(stringResource(R.string.info_about), stringResource(R.string.about_version, bidi(version)), onDismiss, Modifier.testTag("about-sheet")) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconTile(R.drawable.ic_launcher_foreground, size = 48.dp, iconSize = 48.dp)
            Column(Modifier.padding(start = 12.dp)) {
                Text("KaraokeLink", style = MaterialTheme.typography.titleLarge, color = Kl.foreground)
                Text(stringResource(R.string.about_version, bidi(version)), style = MaterialTheme.typography.labelMedium, color = Kl.muted,
                    modifier = Modifier.testTag("about-version"))
            }
        }
        Text(stringResource(R.string.about_developer), style = MaterialTheme.typography.bodyMedium, color = Kl.muted,
            modifier = Modifier.padding(top = 12.dp).testTag("about-developer"))
        Text(stringResource(R.string.about_support_hint), style = MaterialTheme.typography.bodySmall, color = Kl.muted,
            modifier = Modifier.padding(top = 4.dp).testTag("about-support-hint"))
        KlButton(stringResource(R.string.about_support), { actions.openLink(AppInfo.SUPPORT_URL) },
            Modifier.fillMaxWidth().padding(top = 8.dp, bottom = 8.dp).testTag("about-support"), ButtonVariant.OUTLINE, icon = R.drawable.ic_heart)
        Paragraph(stringResource(R.string.about_description, HostSessions.MAX_MICROPHONES))
        Paragraph(stringResource(R.string.about_privacy), muted = true)
        UpdateSection(update, actions)
        for ((label, url) in listOf(R.string.about_project to AppInfo.PROJECT_URL, R.string.about_downloads to AppInfo.RELEASES_URL,
                R.string.about_web_mic to AppInfo.WEB_MIC_URL)) {
            KlButton(stringResource(label), { actions.openLink(url) }, Modifier.fillMaxWidth().padding(top = 8.dp).testTag(url), ButtonVariant.OUTLINE)
            Text(url, style = MaterialTheme.typography.bodySmall, color = Kl.subtle, modifier = Modifier.padding(start = 4.dp, top = 2.dp))
        }
        // Privacy Policy and Terms of Use (web pages) in the app language.
        val locale = LocalConfiguration.current.locales[0]
        Row(Modifier.fillMaxWidth().padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            KlButton(stringResource(R.string.about_privacy_policy), { actions.openLink(AppInfo.legalUrl(AppInfo.PRIVACY_URL, locale)) },
                Modifier.weight(1f).testTag("about-privacy-policy"), ButtonVariant.GHOST)
            KlButton(stringResource(R.string.about_terms), { actions.openLink(AppInfo.legalUrl(AppInfo.TERMS_URL, locale)) },
                Modifier.weight(1f).testTag("about-terms"), ButtonVariant.GHOST)
        }
    }
}

@Composable
internal fun ManualSheet(onDismiss: () -> Unit, onGuide: () -> Unit) {
    val max = HostSessions.MAX_MICROPHONES
    val sections = listOf(
        R.string.manual_before_title to stringResource(R.string.manual_before),
        R.string.manual_main_title to stringResource(R.string.manual_main, max),
        R.string.manual_mic_title to stringResource(R.string.manual_mic, max),
        R.string.manual_music_title to stringResource(R.string.manual_music),
        R.string.manual_qr_title to stringResource(R.string.manual_qr),
        R.string.manual_wifi_title to stringResource(R.string.manual_wifi),
        R.string.manual_channels_title to stringResource(R.string.manual_channels),
        R.string.manual_record_title to stringResource(R.string.manual_record),
        R.string.manual_tips_title to stringResource(R.string.manual_tips),
        R.string.manual_more_title to stringResource(R.string.manual_more))
    KlSheet(stringResource(R.string.info_manual), stringResource(R.string.manual_subtitle), onDismiss, Modifier.testTag("manual-sheet")) {
        sections.forEachIndexed { index, (title, body) ->
            Text(stringResource(title), style = MaterialTheme.typography.titleMedium, color = Kl.foreground,
                modifier = Modifier.padding(top = if (index == 0) 0.dp else 16.dp, bottom = 4.dp).semantics { heading() })
            Paragraph(body)
        }
        KlButton(stringResource(R.string.guide_open), onGuide, Modifier.fillMaxWidth().padding(top = 16.dp).testTag("manual-quick-guide"), ButtonVariant.OUTLINE)
    }
}

@Composable
internal fun ChangelogSheet(onDismiss: () -> Unit) {
    val context = LocalContext.current
    val locale = LocalConfiguration.current.locales[0]
    val releases = remember(locale) { AppInfo.releases(context, locale) }
    KlSheet(stringResource(R.string.info_changelog), stringResource(R.string.changelog_subtitle), onDismiss, Modifier.testTag("changelog-sheet")) {
        if (releases.isEmpty()) Paragraph(stringResource(R.string.changelog_unavailable), muted = true)
        releases.forEachIndexed { index, release ->
            Column(Modifier.padding(top = if (index == 0) 0.dp else 20.dp, bottom = 4.dp)) {
                Text(release.title, style = MaterialTheme.typography.titleMedium, color = Kl.foreground,
                    modifier = Modifier.testTag("changelog-release").semantics { heading() })
                // Release (or, for the running version, build) date and time in the app language and local time zone.
                if (release.times.isNotEmpty()) Text(Changelog.formatTimes(release.times, locale), style = MaterialTheme.typography.labelMedium,
                    color = Kl.muted, modifier = Modifier.padding(top = 2.dp).testTag("changelog-date"))
            }
            for (line in release.lines) when (line.kind) {
                Changelog.Kind.HEADING -> Text(line.text, style = MaterialTheme.typography.titleSmall, color = Kl.foreground,
                    modifier = Modifier.padding(top = 10.dp, bottom = 2.dp))
                Changelog.Kind.BULLET -> Row(Modifier.padding(vertical = 3.dp)) {
                    Text("•", style = MaterialTheme.typography.bodyMedium, color = Kl.muted, modifier = Modifier.width(16.dp))
                    Text(line.text, style = MaterialTheme.typography.bodyMedium, color = Kl.muted)
                }
                Changelog.Kind.TEXT -> Paragraph(line.text, muted = true)
            }
        }
    }
}
