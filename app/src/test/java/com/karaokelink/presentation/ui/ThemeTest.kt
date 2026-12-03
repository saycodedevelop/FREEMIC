package com.karaokelink.presentation.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import com.karaokelink.R
import java.util.Locale
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/** Sarabun for the Thai UI only: every typography style in Thai, the system font in other languages
 *  (Arabic too: Sarabun has no Arabic letters, so Android's Arabic font must draw them). */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class ThemeTest {
    @get:Rule val rule = createComposeRule()

    private fun Typography.styles(): List<TextStyle> = listOf(displayLarge, displayMedium, displaySmall,
        headlineLarge, headlineMedium, headlineSmall, titleLarge, titleMedium, titleSmall,
        bodyLarge, bodyMedium, bodySmall, labelLarge, labelMedium, labelSmall)

    private fun themeFamilies(): List<FontFamily?> {
        var families: List<FontFamily?> = emptyList()
        rule.setContent { KlTheme { families = MaterialTheme.typography.styles().map { it.fontFamily } } }
        rule.waitForIdle()
        return families
    }

    @Test fun typographyForPicksSarabunOnlyForThai() {
        for (tag in listOf("th", "th-TH")) assertTrue(tag, typographyFor(Locale.forLanguageTag(tag)).styles().all { it.fontFamily == Sarabun })
        for (tag in listOf("en", "zh-CN", "vi", "id", "ru", "ja", "ko", "es", "pt-BR", "fr", "de", "hi", "ar", "ar-u-nu-latn")) {
            assertTrue(tag, typographyFor(Locale.forLanguageTag(tag)).styles().none { it.fontFamily == Sarabun })
        }
    }

    @Test @Config(qualifiers = "th") fun thaiAppUsesSarabun() = assertEquals(List(15) { Sarabun }, themeFamilies())

    @Test @Config(qualifiers = "en") fun englishAppKeepsTheSystemFont() = assertTrue(themeFamilies().let { it.size == 15 && Sarabun !in it })

    @Test @Config(qualifiers = "ja") fun japaneseAppKeepsTheSystemFont() = assertTrue(themeFamilies().let { it.size == 15 && Sarabun !in it })

    /** The same system families as English (never Sarabun): their fallback chain has Android's Arabic font. */
    @Test @Config(qualifiers = "ar") fun arabicAppUsesTheSystemArabicFont() = assertEquals(typographyFor(Locale.ENGLISH).styles().map { it.fontFamily }, themeFamilies())

    @Test fun bundledWeightsLoad() {
        val context = RuntimeEnvironment.getApplication()
        for (font in listOf(R.font.sarabun_regular, R.font.sarabun_medium, R.font.sarabun_semibold)) assertNotNull(context.resources.getFont(font))
    }
}
