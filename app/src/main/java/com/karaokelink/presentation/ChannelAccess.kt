package com.karaokelink.presentation

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.karaokelink.R
import com.karaokelink.domain.Channel
import com.karaokelink.domain.Cooldown
import com.karaokelink.presentation.ui.*

/** "Disconnect" choices in seconds (docs/MIXER.md "Disconnect and ban"); 0 = Now (can rejoin). */
internal val DISCONNECT_CHOICES = listOf(0, 5, 10, 30, 60)

@Composable
internal fun disconnectLabel(seconds: Int) =
    if (seconds == 0) stringResource(R.string.disconnect_now) else stringResource(R.string.disconnect_block, seconds)

/**
 * Long-press menu of a channel strip: Disconnect ▸ (Now / Block 5–60 s), Ban this device or Unban
 * (needs a device that sent HELLO) and Channel settings.
 */
@Composable
internal fun ChannelMenu(expanded: Boolean, channel: Channel, actions: AppActions, onSettings: () -> Unit, onDismiss: () -> Unit) {
    var disconnect by remember(expanded) { mutableStateOf(false) }
    // The submenu arrow points to the end, "back" to the start: these glyphs do not mirror by themselves.
    val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    val forward = if (rtl) "◂" else "▸"
    val backward = if (rtl) "▸" else "◂"
    val colors = MenuDefaults.itemColors(textColor = Kl.foreground, disabledTextColor = Kl.subtle)
    DropdownMenu(expanded, onDismiss, Modifier.testTag("channel-menu-${channel.id}"), containerColor = Kl.raised,
        shape = RoundedCornerShape(Kl.radius), border = BorderStroke(1.dp, Kl.border)) {
        if (!disconnect) {
            DropdownMenuItem({ Text(stringResource(R.string.disconnect_channel) + "  " + forward) }, { disconnect = true },
                Modifier.testTag("menu-disconnect"), colors = colors)
            DropdownMenuItem({ Text(stringResource(if (channel.banned) R.string.unban_device else R.string.ban_device)) },
                { actions.setDeviceBanned(channel.deviceId, !channel.banned); onDismiss() },
                Modifier.testTag(if (channel.banned) "menu-unban" else "menu-ban"), enabled = channel.deviceId.isNotEmpty(), colors = colors)
            DropdownMenuItem({ Text(stringResource(R.string.channel_settings_more)) }, { onDismiss(); onSettings() },
                Modifier.testTag("menu-settings"), colors = colors)
        } else {
            DropdownMenuItem({ Text(backward + "  " + stringResource(R.string.back)) }, { disconnect = false }, Modifier.testTag("menu-back"), colors = colors)
            DISCONNECT_CHOICES.forEach { seconds ->
                DropdownMenuItem({ Text(disconnectLabel(seconds)) }, { onDismiss(); actions.disconnectChannel(channel.id, seconds) },
                    Modifier.testTag("menu-disconnect-$seconds"), colors = colors)
            }
        }
    }
}

/** Channel settings: the same Disconnect and Ban actions as the long-press menu, with hints. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun ChannelAccessControls(channel: Channel, actions: AppActions, onDisconnected: () -> Unit) {
    SectionTitle(stringResource(R.string.disconnect_channel), Modifier.padding(top = 20.dp), stringResource(R.string.disconnect_hint))
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp),
        modifier = Modifier.testTag("channel-disconnect")) {
        DISCONNECT_CHOICES.forEach { seconds ->
            KlButton(disconnectLabel(seconds), { actions.disconnectChannel(channel.id, seconds); onDisconnected() },
                Modifier.testTag("channel-disconnect-$seconds"), ButtonVariant.OUTLINE)
        }
    }
    SectionTitle(stringResource(R.string.ban_device), Modifier.padding(top = 20.dp),
        stringResource(if (channel.deviceId.isEmpty()) R.string.ban_needs_device else R.string.ban_hint))
    if (channel.banned) KlButton(stringResource(R.string.unban_device), { actions.setDeviceBanned(channel.deviceId, false) },
        Modifier.fillMaxWidth().testTag("channel-unban"), ButtonVariant.SECONDARY)
    else KlButton(stringResource(R.string.ban_device), { actions.setDeviceBanned(channel.deviceId, true) },
        Modifier.fillMaxWidth().testTag("channel-ban"), ButtonVariant.OUTLINE, contentColor = Kl.danger, enabled = channel.deviceId.isNotEmpty())
}

/** Mixer tab: devices refused for a while after a disconnect, with "Allow back now". */
@Composable
internal fun CooldownList(cooldowns: List<Cooldown>, actions: AppActions) {
    if (cooldowns.isEmpty()) return
    KlCard(Modifier.testTag("cooldowns"), padding = 12.dp) {
        SectionTitle(stringResource(R.string.cooldowns_title), detail = stringResource(R.string.cooldowns_hint))
        cooldowns.forEach { cooldown ->
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 6.dp).testTag("cooldown-${cooldown.id}")) {
                Column(Modifier.weight(1f)) {
                    Text(cooldown.name.ifBlank { cooldown.address }, style = MaterialTheme.typography.titleSmall, color = Kl.foreground,
                        maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(stringResource(R.string.cooldown_blocked, cooldown.secondsLeft) + " · " + stringResource(sourceName(cooldown.kind)),
                        style = MaterialTheme.typography.bodySmall, color = Kl.warning, modifier = Modifier.testTag("cooldown-left-${cooldown.id}"))
                }
                KlButton(stringResource(R.string.allow_back), { actions.allowBack(cooldown.id) }, Modifier.testTag("allow-back-${cooldown.id}"),
                    ButtonVariant.GHOST)
            }
        }
    }
}
