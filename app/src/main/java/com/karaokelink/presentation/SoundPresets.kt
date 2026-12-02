package com.karaokelink.presentation

import android.content.Context
import androidx.compose.foundation.layout.*
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.karaokelink.R
import com.karaokelink.domain.Channel
import com.karaokelink.presentation.ui.*
import java.util.Locale
import kotlin.math.roundToInt

/**
 * Sound presets for a microphone channel (0.8): one tap sets bass, treble, reverb and echo. The
 * same table is in the PC app (desktop/frontend/src/presets.ts); keep them equal. "My sound" is one
 * custom preset kept on this device ([MyPresetStore]).
 */
internal data class SoundPreset(val bass: Float, val treble: Float, val reverb: Float, val echo: Float) {
    /** As the sliders hold the values (whole dB, whole percent), so presets compare exactly. */
    fun normalized() = SoundPreset(bass.coerceIn(-12f, 12f).roundToInt().toFloat(), treble.coerceIn(-12f, 12f).roundToInt().toFloat(),
        (reverb.coerceIn(0f, 1f) * 100).roundToInt() / 100f, (echo.coerceIn(0f, 1f) * 100).roundToInt() / 100f)
    fun sameAs(other: SoundPreset) = normalized() == other.normalized()
    companion object {
        fun of(channel: Channel) = SoundPreset(channel.bass, channel.treble, channel.reverb, channel.echo)
    }
}

internal enum class PresetId(val key: String, val label: Int, val sound: SoundPreset) {
    NATURAL("natural", R.string.preset_natural, SoundPreset(0f, 0f, 0f, 0f)),
    WARM("warm", R.string.preset_warm, SoundPreset(3f, -2f, 0.15f, 0f)),
    BRIGHT("bright", R.string.preset_bright, SoundPreset(-2f, 4f, 0.1f, 0f)),
    ROOM("room", R.string.preset_room, SoundPreset(0f, 1f, 0.3f, 0f)),
    HALL("hall", R.string.preset_hall, SoundPreset(1f, 2f, 0.55f, 0.1f)),
    KARAOKE("karaoke", R.string.preset_karaoke, SoundPreset(2f, 3f, 0.25f, 0.35f))
}

/** "My sound": `bass,treble,reverb,echo` in SharedPreferences; null when none or damaged. */
internal object MyPresetStore {
    private const val FILE = "karaokelink.ui"
    private const val KEY = "myPreset"
    fun load(context: Context): SoundPreset? {
        val parts = context.getSharedPreferences(FILE, Context.MODE_PRIVATE).getString(KEY, null)?.split(',') ?: return null
        val values = parts.mapNotNull { it.toFloatOrNull()?.takeIf(Float::isFinite) }
        if (parts.size != 4 || values.size != 4) return null
        return SoundPreset(values[0], values[1], values[2], values[3]).normalized()
    }
    fun save(context: Context, preset: SoundPreset): SoundPreset {
        val p = preset.normalized()
        context.getSharedPreferences(FILE, Context.MODE_PRIVATE).edit()
            .putString(KEY, listOf(p.bass, p.treble, p.reverb, p.echo).joinToString(",") { String.format(Locale.ROOT, "%.2f", it) }).apply()
        return p
    }
}

/** Main device: preset chips for a microphone channel (tone, reverb and echo set here). */
@Composable
internal fun PresetControls(channel: Channel, actions: AppActions) =
    PresetChips(SoundPreset.of(channel), channel.id, "channel") { p ->
        actions.setChannelEq(channel.id, p.bass, p.treble)
        actions.setChannelReverb(channel.id, p.reverb)
        actions.setChannelEcho(channel.id, p.echo)
    }

/** Preset chips with "My sound" and Save; the chip matching [current] is selected. [apply] gets the
 *  normalized preset (sender: one request to the main device). Tags start with [tag]. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun PresetChips(current: SoundPreset, key: Any, tag: String, apply: (SoundPreset) -> Unit) {
    val context = LocalContext.current
    var mine by remember { mutableStateOf(MyPresetStore.load(context)) }
    var saved by remember(key) { mutableStateOf(false) }
    Row(verticalAlignment = Alignment.CenterVertically) {
        SectionTitle(stringResource(R.string.preset_title), Modifier.weight(1f))
        KlButton(stringResource(R.string.preset_save), { mine = MyPresetStore.save(context, current); saved = true },
            Modifier.testTag("$tag-preset-save"), ButtonVariant.GHOST, enabled = mine?.sameAs(current) != true)
    }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp),
        modifier = Modifier.testTag("$tag-presets")) {
        @Composable fun chip(id: String, label: String, sound: SoundPreset) {
            val on = current.sameAs(sound)
            KlButton(label, { apply(sound.normalized()) }, Modifier.testTag("$tag-preset-$id").semantics { selected = on },
                if (on) ButtonVariant.SECONDARY else ButtonVariant.OUTLINE, contentColor = if (on) Kl.live else null)
        }
        PresetId.entries.forEach { chip(it.key, stringResource(it.label), it.sound) }
        mine?.let { chip("mine", stringResource(R.string.preset_mine), it) }
    }
    Text(stringResource(if (saved) R.string.preset_saved else R.string.preset_save_hint), style = MaterialTheme.typography.bodySmall,
        color = if (saved) Kl.live else Kl.muted, modifier = Modifier.padding(top = 6.dp, bottom = 12.dp).testTag("$tag-preset-hint"))
}
