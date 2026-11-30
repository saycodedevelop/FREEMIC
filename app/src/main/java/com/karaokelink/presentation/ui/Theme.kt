package com.karaokelink.presentation.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** shadcn/ui "zinc" dark tokens from docs/MIXER.md. Dark only; colour only for state. */
object Kl {
    val background = Color(0xFF09090B)
    val card = Color(0xFF09090B)
    val raised = Color(0xFF18181B)
    val secondary = Color(0xFF27272A)
    val border = Color(0xFF27272A)
    val input = Color(0xFF27272A)
    val foreground = Color(0xFFFAFAFA)
    val muted = Color(0xFFA1A1AA)
    val subtle = Color(0xFF71717A)
    val primary = Color(0xFFFAFAFA)
    val onPrimary = Color(0xFF18181B)
    val live = Color(0xFF22C55E)
    val warning = Color(0xFFF59E0B)
    val danger = Color(0xFFEF4444)
    val radiusSmall = 8.dp
    val radius = 10.dp
    val radiusLarge = 12.dp
}

private val typography = Typography(
    headlineSmall = TextStyle(fontSize = 24.sp, lineHeight = 30.sp, fontWeight = FontWeight.SemiBold, letterSpacing = (-0.2).sp),
    titleLarge = TextStyle(fontSize = 20.sp, lineHeight = 26.sp, fontWeight = FontWeight.SemiBold),
    titleMedium = TextStyle(fontSize = 16.sp, lineHeight = 22.sp, fontWeight = FontWeight.SemiBold),
    titleSmall = TextStyle(fontSize = 14.sp, lineHeight = 20.sp, fontWeight = FontWeight.Medium),
    bodyLarge = TextStyle(fontSize = 15.sp, lineHeight = 22.sp),
    bodyMedium = TextStyle(fontSize = 14.sp, lineHeight = 20.sp),
    bodySmall = TextStyle(fontSize = 12.sp, lineHeight = 17.sp),
    labelLarge = TextStyle(fontSize = 14.sp, lineHeight = 20.sp, fontWeight = FontWeight.Medium),
    labelMedium = TextStyle(fontSize = 12.sp, lineHeight = 16.sp, fontWeight = FontWeight.Medium),
    labelSmall = TextStyle(fontSize = 11.sp, lineHeight = 14.sp, fontWeight = FontWeight.Medium)
)

@Composable
fun KlTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = darkColorScheme(
            primary = Kl.primary, onPrimary = Kl.onPrimary,
            secondary = Kl.secondary, onSecondary = Kl.foreground,
            background = Kl.background, onBackground = Kl.foreground,
            surface = Kl.background, onSurface = Kl.foreground,
            surfaceVariant = Kl.raised, onSurfaceVariant = Kl.muted,
            surfaceContainer = Kl.raised, surfaceContainerHigh = Kl.raised, surfaceContainerHighest = Kl.secondary,
            outline = Kl.border, outlineVariant = Kl.border,
            error = Kl.danger, onError = Kl.foreground
        ),
        typography = typography,
        content = content
    )
}
