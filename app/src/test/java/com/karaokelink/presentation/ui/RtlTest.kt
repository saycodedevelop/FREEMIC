package com.karaokelink.presentation.ui

import android.icu.text.Bidi
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.vectorResource
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.ResolvedTextDirection
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.karaokelink.R
import com.karaokelink.presentation.decibels
import com.karaokelink.presentation.keyLabel
import com.karaokelink.presentation.percent
import com.karaokelink.presentation.renderWindow
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** Right-to-left (Arabic): mirrored icons, meters and sliders from the right, numbers kept left to right. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class RtlTest {
    @get:Rule val rule = createComposeRule()

    @Test fun directionalIconsMirrorAndTheOthersDoNot() {
        val resources = RuntimeEnvironment.getApplication().resources
        fun mirrored(id: Int) = ImageVector.vectorResource(null, resources, id).autoMirror
        // Back, the list chevron, send (the sender role), the speaker's sound waves and the question mark (؟ in Arabic).
        for (id in listOf(R.drawable.ic_back, R.drawable.ic_chevron, R.drawable.ic_send, R.drawable.ic_volume, R.drawable.ic_help))
            assertTrue(resources.getResourceEntryName(id), mirrored(id))
        for (id in listOf(R.drawable.ic_dismiss, R.drawable.ic_heart, R.drawable.ic_mic, R.drawable.ic_mic_off, R.drawable.ic_music,
                R.drawable.ic_qr, R.drawable.ic_record, R.drawable.ic_settings, R.drawable.ic_speaker, R.drawable.ic_stop, R.drawable.ic_wifi,
                R.drawable.ic_launcher_foreground)) assertFalse(resources.getResourceEntryName(id), mirrored(id))
    }

    @Test @GraphicsMode(GraphicsMode.Mode.NATIVE)
    fun levelMeterFillsFromTheStartSide() {
        var direction by mutableStateOf(LayoutDirection.Ltr)
        rule.setContent {
            CompositionLocalProvider(LocalLayoutDirection provides direction) {
                Box(Modifier.fillMaxSize().background(Color.Black)) {
                    LevelMeter(0.25f, Modifier.width(200.dp).testTag("meter"), color = Color.Green)
                }
            }
        }
        /** Colours near the left and the right end of the meter. */
        fun ends(): Pair<Int, Int> {
            rule.waitForIdle()
            val bounds = rule.onNodeWithTag("meter").fetchSemanticsNode().boundsInWindow
            val bitmap = renderWindow()
            val y = bounds.center.y.toInt()
            return bitmap.getPixel(bounds.left.toInt() + 12, y) to bitmap.getPixel(bounds.right.toInt() - 12, y)
        }
        val green = Color.Green.toArgb()
        val (ltrLeft, ltrRight) = ends()
        assertEquals(green, ltrLeft)
        assertNotEquals(green, ltrRight)
        direction = LayoutDirection.Rtl
        val (rtlLeft, rtlRight) = ends()
        assertNotEquals(green, rtlLeft)
        assertEquals(green, rtlRight)
    }

    @Test fun slidersRunRightToLeftAndShowIsolatedValues() {
        var direction by mutableStateOf(LayoutDirection.Rtl)
        var value by mutableFloatStateOf(0f)
        rule.setContent {
            CompositionLocalProvider(LocalLayoutDirection provides direction) {
                KlSlider("Bass", value, { value = it }, -12f..12f, ::decibels, Modifier.width(300.dp))
            }
        }
        val slider = rule.onNode(SemanticsMatcher.keyIsDefined(SemanticsActions.SetProgress))
        /** A finger put down near one end of the track and slid past that end (beyond the touch slop). */
        fun slideTo(right: Boolean) {
            slider.performTouchInput {
                if (right) swipe(centerRight - Offset(60f, 0f), centerRight + Offset(60f, 0f), 300)
                else swipe(centerLeft + Offset(60f, 0f), centerLeft - Offset(60f, 0f), 300)
            }
            rule.waitForIdle()
        }
        slideTo(right = true)
        assertTrue("right end is the start in RTL: $value", value < -11f)
        rule.onNodeWithText(isolate("-12 dB")).assertExists()
        slideTo(right = false)
        assertTrue("left end is the end in RTL: $value", value > 11f)
        rule.onNodeWithText(isolate("+12 dB")).assertExists()
        // Left to right: unchanged text, the left end is the minimum.
        direction = LayoutDirection.Ltr
        rule.waitForIdle()
        slideTo(right = false)
        assertTrue("left end is the start in LTR: $value", value < -11f)
        rule.onNodeWithText("-12 dB").assertExists()
    }

    /** [text] as shown on screen, left to right, in a right-to-left paragraph (Arabic UI). */
    private fun shown(text: String): String {
        val bidi = Bidi()
        bidi.setPara(text, Bidi.RTL, null)
        return bidi.writeReordered(0).filterNot { it in '\u2066'..'\u2069' || it == '\u200E' || it == '\u200F' }
    }

    @Test fun isolatedNumbersKeepTheirOrderInsideArabicText() {
        val bass = "الجهير "
        val hosts = "192.168.1.20, 192.168.43.1"
        // Without isolates the bidi algorithm reorders the run ("dB 3+", "2−", the second address first) ...
        for (value in listOf(decibels(3f), keyLabel(-2), hosts)) assertFalse(value, shown(bass + value).contains(value))
        // ... with them it stays as written, whatever surrounds it.
        for (value in listOf(decibels(3f), decibels(-12f), keyLabel(-2), keyLabel(2), percent(1.5f), hosts, "0.9.0", "01:02:05", "Galaxy A54"))
            assertTrue(value, shown(bass + isolate(value) + " ،").contains(value))
    }

    @Test fun ipAddressesAreTypedLeftToRightInArabic() {
        rule.setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                Column {
                    KlTextField("192.", {}, "IP", Modifier.testTag("ip"))
                    KlTextField("سارة", {}, "Name", Modifier.testTag("name"), keyboardType = KeyboardType.Text)
                }
            }
        }
        fun direction(tag: String): ResolvedTextDirection {
            val layouts = mutableListOf<TextLayoutResult>()
            rule.onNodeWithTag(tag).fetchSemanticsNode().config[SemanticsActions.GetTextLayoutResult].action?.invoke(layouts)
            return layouts.first().getParagraphDirection(0)
        }
        // Content direction would make "192." an RTL paragraph and show ".192" while typing.
        assertEquals(ResolvedTextDirection.Ltr, direction("ip"))
        assertEquals(ResolvedTextDirection.Rtl, direction("name"))
    }

    @Test fun bidiIsolatesOnlyInRightToLeftLayouts() {
        var direction by mutableStateOf(LayoutDirection.Ltr)
        val seen = mutableListOf<String>()
        rule.setContent { CompositionLocalProvider(LocalLayoutDirection provides direction) { seen += bidi("+3 dB") } }
        rule.waitForIdle()
        direction = LayoutDirection.Rtl
        rule.waitForIdle()
        assertEquals(listOf("+3 dB", "\u2068+3 dB\u2069"), seen.distinct())
    }
}
