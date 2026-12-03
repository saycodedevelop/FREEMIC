package com.karaokelink.presentation.ui

import androidx.annotation.DrawableRes
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.karaokelink.R

/**
 * [text] between FSI and PDI (Unicode first-strong isolate): a number, unit, IP address, version or
 * name keeps its own reading order inside right-to-left text, so Arabic shows "+3 dB", "1.2.3.4, 5.6.7.8"
 * and "−2" as written instead of "dB 3+" or "2−". Runs without letters read left to right.
 */
fun isolate(text: String): String = "\u2068$text\u2069"

/** [isolate] in a right-to-left layout (Arabic); the text unchanged in left-to-right languages. */
@Composable
fun bidi(text: String): String = if (LocalLayoutDirection.current == LayoutDirection.Rtl) isolate(text) else text

/** Small shadcn/ui-style component set on top of Material 3 primitives (dark zinc only). */
enum class ButtonVariant { PRIMARY, SECONDARY, OUTLINE, GHOST, DESTRUCTIVE }

@Composable
fun KlButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    variant: ButtonVariant = ButtonVariant.PRIMARY,
    enabled: Boolean = true,
    @DrawableRes icon: Int? = null,
    contentColor: Color? = null
) {
    val (container, content) = when (variant) {
        ButtonVariant.PRIMARY -> Kl.primary to Kl.onPrimary
        ButtonVariant.SECONDARY -> Kl.secondary to Kl.foreground
        ButtonVariant.OUTLINE -> Color.Transparent to Kl.foreground
        ButtonVariant.GHOST -> Color.Transparent to Kl.foreground
        ButtonVariant.DESTRUCTIVE -> Kl.danger to Kl.foreground
    }
    Button(
        onClick = onClick, enabled = enabled,
        modifier = modifier.heightIn(min = 48.dp),
        shape = RoundedCornerShape(Kl.radiusSmall),
        colors = ButtonDefaults.buttonColors(
            containerColor = container, contentColor = contentColor ?: content,
            disabledContainerColor = if (variant == ButtonVariant.PRIMARY) Kl.secondary else container,
            disabledContentColor = Kl.subtle
        ),
        border = if (variant == ButtonVariant.OUTLINE) BorderStroke(1.dp, Kl.border) else null,
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 10.dp)
    ) {
        if (icon != null) {
            Icon(painterResource(icon), contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
        }
        Text(text, style = MaterialTheme.typography.labelLarge, maxLines = 2, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
fun KlIconButton(@DrawableRes icon: Int, description: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    IconButton(onClick = onClick, modifier = modifier.size(48.dp)) {
        Icon(painterResource(icon), contentDescription = description, tint = Kl.muted, modifier = Modifier.size(22.dp))
    }
}

@Composable
fun KlCard(
    modifier: Modifier = Modifier,
    raised: Boolean = false,
    dashed: Boolean = false,
    padding: Dp = 16.dp,
    content: @Composable ColumnScope.() -> Unit
) {
    val shape = RoundedCornerShape(Kl.radiusLarge)
    val outline = if (dashed) Modifier.drawBehind {
        drawRoundRect(Kl.border, style = Stroke(width = 1.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(10f, 8f))),
            cornerRadius = CornerRadius(Kl.radiusLarge.toPx()))
    } else Modifier.border(1.dp, Kl.border, shape)
    Column(
        modifier.fillMaxWidth().clip(shape).background(if (raised) Kl.raised else Kl.card).then(outline).padding(padding),
        content = content
    )
}

@Composable
fun KlBadge(text: String, modifier: Modifier = Modifier, color: Color = Kl.muted, filled: Boolean = false) {
    Box(
        modifier.clip(RoundedCornerShape(50))
            .background(if (filled) color.copy(alpha = 0.15f) else Color.Transparent)
            .border(1.dp, if (filled) color.copy(alpha = 0.4f) else Kl.border, RoundedCornerShape(50))
            .padding(horizontal = 8.dp, vertical = 2.dp)
    ) {
        // softWrap = false: a FlowRow then moves a multi-word badge to the next line instead of
        // squeezing it into the space left on the current one (one line, never cut).
        Text(text, color = color, style = MaterialTheme.typography.labelSmall, maxLines = 1, softWrap = false)
    }
}

/** Status line with a coloured dot; colour is the only state signal besides the text. */
@Composable
fun StatusDot(color: Color, modifier: Modifier = Modifier) {
    Box(modifier.size(8.dp).clip(RoundedCornerShape(50)).background(color))
}

@Composable
fun KlSwitchRow(title: String, checked: Boolean, onChange: (Boolean) -> Unit, modifier: Modifier = Modifier, detail: String? = null) {
    Row(
        modifier.fillMaxWidth().heightIn(min = 52.dp)
            .toggleable(value = checked, role = Role.Switch, onValueChange = onChange)
            .padding(vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleSmall, color = Kl.foreground)
            if (detail != null) Text(detail, style = MaterialTheme.typography.bodySmall, color = Kl.muted)
        }
        Spacer(Modifier.width(12.dp))
        Switch(
            checked = checked, onCheckedChange = null,
            colors = SwitchDefaults.colors(
                checkedThumbColor = Kl.onPrimary, checkedTrackColor = Kl.primary, checkedBorderColor = Kl.primary,
                uncheckedThumbColor = Kl.muted, uncheckedTrackColor = Kl.secondary, uncheckedBorderColor = Kl.border
            )
        )
    }
}

/** Labelled slider; the value text doubles as the accessibility state. */
@Composable
fun KlSlider(
    label: String,
    value: Float,
    onChange: (Float) -> Unit,
    range: ClosedFloatingPointRange<Float>,
    format: (Float) -> String,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    showLabel: Boolean = true,
    steps: Int = 0,
    onChangeFinished: (() -> Unit)? = null
) {
    Column(modifier.fillMaxWidth()) {
        if (showLabel) Row(Modifier.fillMaxWidth().padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(label, style = MaterialTheme.typography.bodyMedium, color = Kl.foreground, modifier = Modifier.weight(1f))
            Text(bidi(format(value)), style = MaterialTheme.typography.labelMedium, color = Kl.muted)
        }
        Slider(
            value = value.coerceIn(range.start, range.endInclusive), onValueChange = onChange, valueRange = range, enabled = enabled,
            steps = steps, onValueChangeFinished = onChangeFinished,
            modifier = Modifier.fillMaxWidth().height(40.dp).semantics { contentDescription = label; stateDescription = format(value) },
            colors = SliderDefaults.colors(
                thumbColor = Kl.foreground, activeTrackColor = Kl.foreground, inactiveTrackColor = Kl.secondary,
                disabledThumbColor = Kl.subtle, disabledActiveTrackColor = Kl.subtle,
                activeTickColor = Color.Transparent, inactiveTickColor = Color.Transparent
            )
        )
    }
}

/** Peak meter 0..1. */
@Composable
fun LevelMeter(level: Float, modifier: Modifier = Modifier, color: Color = Kl.live, description: String? = null) {
    val value = level.coerceIn(0f, 1f)
    Box(
        modifier.fillMaxWidth().height(8.dp).clip(RoundedCornerShape(50)).background(Kl.secondary)
            .semantics {
                if (description != null) contentDescription = description
                progressBarRangeInfo = ProgressBarRangeInfo(value, 0f..1f)
            }
    ) {
        Box(Modifier.fillMaxHeight().fillMaxWidth(value).clip(RoundedCornerShape(50)).background(color))
    }
}

@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier, detail: String? = null) {
    Column(modifier.padding(bottom = 8.dp)) {
        Text(text, style = MaterialTheme.typography.titleMedium, color = Kl.foreground, modifier = Modifier.semantics { heading() })
        if (detail != null) Text(detail, style = MaterialTheme.typography.bodySmall, color = Kl.muted, modifier = Modifier.padding(top = 2.dp))
    }
}

/** Single-line field. The default phone pad is for IP addresses: typed left to right in every language,
 *  so a right-to-left UI (Arabic) never shows "192." as ".192" while typing. */
@Composable
fun KlTextField(value: String, onChange: (String) -> Unit, placeholder: String, modifier: Modifier = Modifier,
                error: String? = null, onDone: () -> Unit = {}, keyboardType: KeyboardType = KeyboardType.Phone) {
    OutlinedTextField(
        value = value, onValueChange = onChange, singleLine = true,
        textStyle = if (keyboardType == KeyboardType.Phone) LocalTextStyle.current.copy(textDirection = TextDirection.Ltr) else LocalTextStyle.current,
        placeholder = { Text(placeholder, color = Kl.subtle) },
        isError = error != null,
        supportingText = error?.let { { Text(it, color = Kl.danger) } },
        keyboardOptions = KeyboardOptions(keyboardType = keyboardType, imeAction = ImeAction.Done),
        keyboardActions = KeyboardActions(onDone = { onDone() }),
        shape = RoundedCornerShape(Kl.radiusSmall),
        colors = OutlinedTextFieldDefaults.colors(
            focusedBorderColor = Kl.muted, unfocusedBorderColor = Kl.input, cursorColor = Kl.foreground,
            focusedTextColor = Kl.foreground, unfocusedTextColor = Kl.foreground
        ),
        modifier = modifier.fillMaxWidth()
    )
}

/** Segmented tabs (shadcn Tabs): a muted track with the selected tab raised. [tags]: one test tag per tab. */
@Composable
fun KlTabs(tabs: List<String>, selected: Int, onSelect: (Int) -> Unit, modifier: Modifier = Modifier, tags: List<String> = emptyList()) {
    Row(
        modifier.fillMaxWidth().clip(RoundedCornerShape(Kl.radius)).background(Kl.raised).padding(4.dp)
            .semantics { isTraversalGroup = true }
    ) {
        tabs.forEachIndexed { index, title ->
            val active = index == selected
            Box(
                Modifier.weight(1f).heightIn(min = 40.dp).clip(RoundedCornerShape(Kl.radiusSmall))
                    .background(if (active) Kl.background else Color.Transparent)
                    .then(if (active) Modifier.border(1.dp, Kl.border, RoundedCornerShape(Kl.radiusSmall)) else Modifier)
                    .selectable(selected = active, role = Role.Tab, onClick = { onSelect(index) })
                    .then(tags.getOrNull(index)?.let { Modifier.testTag(it) } ?: Modifier),
                contentAlignment = Alignment.Center
            ) {
                Text(title, style = MaterialTheme.typography.labelLarge, color = if (active) Kl.foreground else Kl.muted,
                    maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(horizontal = 6.dp))
            }
        }
    }
}

/** Segmented control (a single choice, like [KlTabs] but radio buttons). Labels wrap to two
 *  lines instead of being cut, so long translations stay readable. [tags]: one test tag per option. */
@Composable
fun KlSegmented(options: List<String>, selected: Int, onSelect: (Int) -> Unit, modifier: Modifier = Modifier, tags: List<String> = emptyList()) {
    Row(
        modifier.fillMaxWidth().height(IntrinsicSize.Min).clip(RoundedCornerShape(Kl.radius)).background(Kl.raised).padding(4.dp)
            .selectableGroup()
    ) {
        options.forEachIndexed { index, title ->
            val active = index == selected
            Box(
                Modifier.weight(1f).fillMaxHeight().heightIn(min = 44.dp).clip(RoundedCornerShape(Kl.radiusSmall))
                    .background(if (active) Kl.background else Color.Transparent)
                    .then(if (active) Modifier.border(1.dp, Kl.border, RoundedCornerShape(Kl.radiusSmall)) else Modifier)
                    .selectable(selected = active, role = Role.RadioButton, onClick = { onSelect(index) })
                    .then(tags.getOrNull(index)?.let { Modifier.testTag(it) } ?: Modifier),
                contentAlignment = Alignment.Center
            ) {
                Text(title, style = MaterialTheme.typography.labelLarge, color = if (active) Kl.foreground else Kl.muted,
                    maxLines = 2, textAlign = TextAlign.Center, modifier = Modifier.padding(horizontal = 6.dp, vertical = 4.dp))
            }
        }
    }
}

/** Centered alert dialog with a title, message and up to two actions. */
@Composable
fun KlDialog(
    title: String,
    message: String,
    confirm: String,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
    dismiss: String? = null,
    destructive: Boolean = false
) {
    Dialog(onDismissRequest = onDismiss) {
        Column(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(Kl.radiusLarge)).background(Kl.background)
                .border(1.dp, Kl.border, RoundedCornerShape(Kl.radiusLarge)).padding(20.dp)
        ) {
            Text(title, style = MaterialTheme.typography.titleLarge, color = Kl.foreground, modifier = Modifier.semantics { heading() })
            Text(message, style = MaterialTheme.typography.bodyMedium, color = Kl.muted, modifier = Modifier.padding(top = 8.dp, bottom = 20.dp))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                if (dismiss != null) {
                    KlButton(dismiss, onDismiss, variant = ButtonVariant.OUTLINE)
                    Spacer(Modifier.width(8.dp))
                }
                KlButton(confirm, onConfirm, variant = if (destructive) ButtonVariant.DESTRUCTIVE else ButtonVariant.PRIMARY)
            }
        }
    }
}

/** Bottom sheet: full width, max 86% of the screen, scrolling content, close and Done. */
@Composable
fun KlSheet(
    title: String,
    subtitle: String?,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit
) {
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        // Tap gestures without click semantics: the scrim and the sheet must not merge the content.
        Box(Modifier.fillMaxSize().pointerInput(onDismiss) { detectTapGestures { onDismiss() } },
            contentAlignment = Alignment.BottomCenter) {
            Column(
                modifier.fillMaxWidth().widthIn(max = 640.dp).fillMaxHeight(0.86f)
                    .clip(RoundedCornerShape(topStart = 16.dp, topEnd = 16.dp)).background(Kl.background)
                    .border(1.dp, Kl.border, RoundedCornerShape(topStart = 16.dp, topEnd = 16.dp))
                    .pointerInput(Unit) { detectTapGestures { } }
                    .padding(start = 20.dp, end = 12.dp, top = 8.dp, bottom = 16.dp)
                    .semantics { paneTitle = title }
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(title, style = MaterialTheme.typography.titleLarge, color = Kl.foreground,
                        modifier = Modifier.weight(1f).semantics { heading() })
                    KlIconButton(R.drawable.ic_dismiss, stringResource(R.string.close), onDismiss)
                }
                if (subtitle != null) Text(subtitle, style = MaterialTheme.typography.bodySmall, color = Kl.muted,
                    modifier = Modifier.padding(end = 8.dp, bottom = 12.dp))
                Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()).padding(end = 8.dp), content = content)
                KlButton(stringResource(R.string.done), onDismiss, modifier = Modifier.fillMaxWidth().padding(top = 12.dp, end = 8.dp))
            }
        }
    }
}

@Composable
fun KlIcon(@DrawableRes icon: Int, modifier: Modifier = Modifier, tint: Color = Kl.foreground, size: Dp = 20.dp) {
    Icon(painterResource(icon), contentDescription = null, tint = tint, modifier = modifier.size(size))
}

/** Square icon tile used for roles and channel kinds. */
@Composable
fun IconTile(@DrawableRes icon: Int, modifier: Modifier = Modifier, size: Dp = 40.dp, tint: Color = Kl.foreground, iconSize: Dp = size * 0.5f) {
    Box(
        modifier.size(size).clip(RoundedCornerShape(Kl.radius)).background(Kl.raised).border(1.dp, Kl.border, RoundedCornerShape(Kl.radius)),
        contentAlignment = Alignment.Center
    ) { KlIcon(icon, tint = tint, size = iconSize) }
}
