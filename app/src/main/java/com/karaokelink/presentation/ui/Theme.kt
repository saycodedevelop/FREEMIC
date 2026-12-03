package com.karaokelink.presentation.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.karaokelink.R
import java.util.Locale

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

/**
 * Sarabun (SIL OFL 1.1; app/src/main/fonts/sarabun/README.md), bundled in res/font: the whole
 * typography uses it when the app language is Thai. Only the weights the UI uses (Normal, Medium,
 * SemiBold); characters Sarabun lacks (CJK, emoji) fall back to the system fonts.
 */
val Sarabun = FontFamily(
    Font(R.font.sarabun_regular, FontWeight.Normal),
    Font(R.font.sarabun_medium, FontWeight.Medium),
    Font(R.font.sarabun_semibold, FontWeight.SemiBold)
)

private fun Typography.withFamily(family: FontFamily): Typography {
    fun TextStyle.f() = copy(fontFamily = family)
    return copy(
        displayLarge = displayLarge.f(), displayMedium = displayMedium.f(), displaySmall = displaySmall.f(),
        headlineLarge = headlineLarge.f(), headlineMedium = headlineMedium.f(), headlineSmall = headlineSmall.f(),
        titleLarge = titleLarge.f(), titleMedium = titleMedium.f(), titleSmall = titleSmall.f(),
        bodyLarge = bodyLarge.f(), bodyMedium = bodyMedium.f(), bodySmall = bodySmall.f(),
        labelLarge = labelLarge.f(), labelMedium = labelMedium.f(), labelSmall = labelSmall.f()
    )
}

private val thaiTypography = typography.withFamily(Sarabun)

/** Sarabun for the Thai UI (app language or system locale "th"); the system font for every other language,
 *  including Arabic, which Sarabun has no glyphs for (Android's Arabic font draws it, right to left). */
fun typographyFor(locale: Locale): Typography = if (locale.language == "th") thaiTypography else typography

@Composable
fun KlTheme(content: @Composable () -> Unit) {
    val locale = LocalConfiguration.current.locales[0]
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
        typography = typographyFor(locale),
        content = content
    )
}
