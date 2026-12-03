package com.karaokelink.presentation

import android.app.LocaleManager
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.os.LocaleList
import android.view.View
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import com.karaokelink.R
import com.karaokelink.domain.*
import com.karaokelink.presentation.ui.isolate
import com.karaokelink.service.MicrophoneService
import com.karaokelink.service.MicrophoneServiceTest
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.util.Locale

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class AppLanguageTest {
    @get:Rule val rule = createEmptyComposeRule()

    @Test fun allLanguagesRenderRolesSourcesStatusAndNotifications() {
        val cases = listOf(
            "en" to listOf("Main device", "Sender", "Microphone", "Music & instruments"),
            "th" to listOf("เครื่องหลัก", "เครื่องส่งเสียง", "ไมค์", "เพลง/เครื่องดนตรี"),
            "zh-rCN" to listOf("主设备", "发送设备", "麦克风", "音乐/乐器"),
            "vi" to listOf("Máy chính", "Máy gửi âm thanh", "Micrô", "Nhạc/nhạc cụ"),
            "in" to listOf("Perangkat utama", "Pengirim suara", "Mikrofon", "Musik/instrumen"),
            "ru" to listOf("Основное устройство", "Передатчик", "Микрофон", "Музыка и инструменты"),
            "ja" to listOf("メインデバイス", "送信デバイス", "マイク", "音楽・楽器"),
            "ko" to listOf("메인 기기", "송신 기기", "마이크", "음악·악기"),
            "es" to listOf("Dispositivo principal", "Emisor", "Micrófono", "Música e instrumentos"),
            "pt-rBR" to listOf("Dispositivo principal", "Transmissor", "Microfone", "Música e instrumentos"),
            "fr" to listOf("Appareil principal", "Émetteur", "Micro", "Musique et instruments"),
            "de" to listOf("Hauptgerät", "Sender", "Mikrofon", "Musik & Instrumente"),
            "hi" to listOf("मुख्य डिवाइस", "भेजने वाला डिवाइस", "माइक", "संगीत और वाद्य"),
            "ar" to listOf("الجهاز الرئيسي", "جهاز الإرسال", "الميكروفون", "الموسيقى والآلات"))
        for ((qualifier, terms) in cases) {
            RuntimeEnvironment.setQualifiers("$qualifier-w393dp-h852dp-xhdpi")
            val controller = Robolectric.buildActivity(TestActivity::class.java).setup()
            val activity = controller.get()
            rule.waitForIdle()
            assertEquals(terms, listOf(R.string.role_main, R.string.role_sender, R.string.source_mic, R.string.source_music).map(activity::getString))
            rule.onNodeWithText(terms[0]).assertIsDisplayed()
            rule.onNodeWithText(terms[1]).assertIsDisplayed()
            rule.onNodeWithText(activity.getString(R.string.start_main)).assertIsDisplayed()
            rule.onNodeWithText(activity.getString(R.string.start_sender)).assertIsDisplayed()
            for (tag in listOf("user-manual", "changelog", "about")) rule.onNodeWithTag(tag).assertExists()
            rule.clickText(activity.getString(R.string.start_sender))
            rule.onNodeWithText(terms[2]).assertExists()
            rule.onNodeWithText(terms[3]).assertExists()
            val error = SessionPresenter.describe(activity, SessionState(mode = Mode.MIC, status = "Host มีไมค์ครบ 8 เครื่องแล้ว"), false)
            assertEquals(StatusTone.ERROR, error.tone)
            assertTrue("$qualifier: full message names the limit", error.detail.contains("8"))
            assertFalse("$qualifier: digits 0-9", hasArabicDigits(error.detail))
            assertTrue(SessionPresenter.describe(activity, SessionState(mode = Mode.HOST, peers = 2), false).title.contains("2/8"))
            assertTrue(SessionPresenter.describe(activity, SessionState(mode = Mode.HOST), false).detail.contains("8"))
            val update = SessionPresenter.describe(activity, SessionState(mode = Mode.MIC, kind = ChannelKind.MUSIC, status = "Host ไม่ตอบกลับ"), false)
            assertTrue("$qualifier: old main device hint", update.detail.contains("0.5"))
            shadowOf(RuntimeEnvironment.getApplication()).grantPermissions(android.Manifest.permission.RECORD_AUDIO, android.Manifest.permission.POST_NOTIFICATIONS)
            val serviceController = Robolectric.buildService(MicrophoneServiceTest.TestService::class.java).create()
            val service = serviceController.get()
            service.onStartCommand(Intent().setAction(MicrophoneService.START).putExtra("ip", "192.168.1.10"), 0, 1)
            idle()
            assertEquals(activity.getString(R.string.stop_mic), shadowOf(service).lastForegroundNotification.actions.single().title)
            serviceController.destroy()
            controller.pause().stop().destroy()
        }
    }

    @Test fun unsupportedSystemLanguageFallsBackToEnglish() {
        for (qualifier in listOf("it", "pl", "tr")) {
            RuntimeEnvironment.setQualifiers(qualifier)
            assertEquals(qualifier, "Use as main device", RuntimeEnvironment.getApplication().getString(R.string.start_main))
        }
    }

    @Test fun pickerListsSystemDefaultPlusFourteenLanguagesWithNativeNames() {
        assertEquals(listOf("", "en", "th", "zh-CN", "vi", "id", "ru", "ja", "ko", "es", "pt-BR", "fr", "de", "hi", "ar"), AppLanguage.tags)
        // System default, then English, then Thai, then the rest.
        assertEquals(listOf("English", "ไทย", "简体中文", "Tiếng Việt", "Bahasa Indonesia"), AppLanguage.names.take(5))
        assertEquals(AppLanguage.tags.size - 1, AppLanguage.names.size)
        assertEquals(listOf("Русский", "日本語", "한국어", "Español", "Português (Brasil)", "Français", "Deutsch", "हिन्दी", "العربية"), AppLanguage.names.drop(5))
        // Every picker tag must resolve to its own resource folder, not the English fallback.
        val english = RuntimeEnvironment.getApplication().getString(R.string.role_sender)
        for (qualifier in listOf("ru", "ja", "ko", "es", "pt-rBR", "fr", "hi", "ar")) {
            RuntimeEnvironment.setQualifiers(qualifier)
            assertNotEquals(qualifier, english, RuntimeEnvironment.getApplication().getString(R.string.role_sender))
        }
    }

    /** Arabic-Indic (٠-٩) or Extended Arabic-Indic (۰-۹) digits anywhere in [text]. */
    private fun hasArabicDigits(text: String) = text.any { it in '\u0660'..'\u0669' || it in '\u06F0'..'\u06F9' }

    private fun Context.inLocale(locale: Locale): Context =
        createConfigurationContext(Configuration(resources.configuration).apply { setLocales(LocaleList(locale)) })

    private fun bounds(tag: String) = rule.onNodeWithTag(tag, useUnmergedTree = true).fetchSemanticsNode().boundsInRoot

    @Test fun arabicReadsWesternDigitsRightToLeftFromItsOwnResources() {
        val arabic = AppLanguage.locale("ar")
        assertEquals("ar-u-nu-latn", arabic.toLanguageTag())
        assertEquals("ar", arabic.language)
        // Every other picker language is left as it is; a locale that names its digits keeps them.
        for (tag in AppLanguage.tags.drop(1) - "ar") assertEquals(tag, Locale.forLanguageTag(tag), AppLanguage.locale(tag))
        assertEquals("ar-EG-u-nu-latn", AppLanguage.withLatinDigits(Locale.forLanguageTag("ar-EG")).toLanguageTag())
        assertEquals("ar-EG-u-nu-arab", AppLanguage.withLatinDigits(Locale.forLanguageTag("ar-EG-u-nu-arab")).toLanguageTag())
        val app = RuntimeEnvironment.getApplication()
        val latin = app.inLocale(arabic)
        val plain = app.inLocale(Locale.forLanguageTag("ar"))
        // The same values-ar strings as plain Arabic, laid out right to left.
        assertEquals("الجهاز الرئيسي", latin.getString(R.string.role_main))
        for (id in listOf(R.string.role_main, R.string.role_sender, R.string.start_main, R.string.help))
            assertEquals(plain.getString(id), latin.getString(id))
        assertEquals(View.LAYOUT_DIRECTION_RTL, latin.resources.configuration.layoutDirection)
        // Plain Arabic writes ٣/٨; the app writes 3/8 like the PC app and the web microphone.
        assertTrue(hasArabicDigits(plain.getString(R.string.channels_title, 3, 8)))
        val channels = latin.getString(R.string.channels_title, 3, 8)
        assertTrue(channels, channels.contains("3/8") && !hasArabicDigits(channels))
        for (text in listOf(latin.getString(R.string.latency_badge, 84), latin.getString(R.string.update_downloading, 42),
                latin.getString(R.string.rejoin_countdown, 23))) assertFalse(text, hasArabicDigits(text))
        assertEquals("0.020", String.format(arabic, "%.3f", 0.02))
        assertEquals("+3 dB", decibels(3f))
    }

    @Test fun arabicPickedInTheDialogIsStoredWithWesternDigitsAndShownSelected() {
        val controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        rule.waitForIdle()
        rule.clickTag("language-picker")
        rule.onNodeWithText("العربية").performScrollTo().performClick()
        rule.waitForIdle()
        val activity = controller.get()
        assertEquals("ar-u-nu-latn", activity.getSystemService(LocaleManager::class.java).applicationLocales.toLanguageTags())
        assertEquals("ar", AppLanguage.selected(activity))
        rule.clickTag("language-picker")
        rule.onNode(isSelectable() and hasText("العربية")).performScrollTo().assertIsSelected()
        rule.onNode(isSelectable() and hasText("English")).assertIsNotSelected()
        AppLanguage.select(activity, "")
        controller.pause().stop().destroy()
    }

    @Test
    @Config(sdk = [28], qualifiers = "en-w393dp-h852dp-xhdpi")
    fun olderAndroidArabicIsRightToLeftWithWesternDigitsInActivityAndServices() {
        val controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        AppLanguage.select(controller.get(), "ar")
        idle()
        val activity = controller.get()
        assertEquals("ar", AppLanguage.selected(activity.applicationContext))
        val configuration = activity.resources.configuration
        assertEquals("ar-u-nu-latn", configuration.locales[0].toLanguageTag())
        assertEquals(View.LAYOUT_DIRECTION_RTL, configuration.layoutDirection)
        val channels = activity.getString(R.string.channels_title, 3, 8)
        assertTrue(channels, channels.contains("3/8") && !hasArabicDigits(channels))
        val serviceController = Robolectric.buildService(MicrophoneServiceTest.TestService::class.java).create()
        assertEquals("ar-u-nu-latn", serviceController.get().resources.configuration.locales[0].toLanguageTag())
        serviceController.destroy()
        // The start screen is mirrored: the logo and title at the right, help at the left.
        rule.waitForIdle()
        val help = rule.onNodeWithContentDescription(activity.getString(R.string.help)).fetchSemanticsNode().boundsInRoot
        val header = bounds("app-header")
        assertTrue("help $help should be left of the title $header", help.right <= header.left)
        AppLanguage.select(activity, "")
        idle()
        assertEquals("", AppLanguage.selected(activity.applicationContext))
        controller.pause().stop().destroy()
    }

    @Test
    @Config(qualifiers = "ar-w393dp-h852dp-xhdpi")
    fun arabicSystemLanguageMirrorsTheMixerAndKeepsNumbersLeftToRight() {
        val controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        val activity = controller.get()
        // System default (nothing picked in the app), still with digits 0-9.
        assertEquals("", AppLanguage.selected(activity))
        val locale = activity.resources.configuration.locales[0]
        assertEquals("ar", locale.language)
        assertEquals("latn", locale.getUnicodeLocaleType("nu"))
        assertEquals(View.LAYOUT_DIRECTION_RTL, activity.resources.configuration.layoutDirection)
        activity.fake.background = true
        activity.fake.state.value = SessionState(mode = Mode.HOST, peers = 8,
            channels = eightChannels().map { if (it.id == 102) it.copy(pitch = 2) else it })
        rule.waitForIdle()
        // A channel strip: icon and name at the right, the settings button at the left.
        val name = bounds("channel-name-101")
        val settings = bounds("channel-settings-101")
        assertTrue("settings $settings should be left of the name $name", settings.right <= name.left)
        // Numbers read 0-9; "+2", percentages and IP addresses are isolated so they keep their order.
        val title = activity.getString(R.string.channels_title, 8, 8)
        assertTrue(title, title.contains("8/8") && !hasArabicDigits(title))
        rule.onNodeWithText(title).assertExists()
        rule.onNodeWithText(activity.getString(R.string.channel_key_badge, isolate("+2"))).assertExists()
        rule.onNodeWithText(activity.getString(R.string.channel_title, 1, activity.getString(R.string.source_mic)) + " · " + isolate("192.168.1.21"))
            .assertExists()
        assertTrue(rule.onAllNodesWithText(isolate("150%")).fetchSemanticsNodes().isNotEmpty())
        controller.pause().stop().destroy()
    }

    @Test fun android13LanguageSelectionUsesSystemAppLocalesAndCanReset() {
        val controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        val activity = controller.get()
        val manager = activity.getSystemService(LocaleManager::class.java)
        for (tag in AppLanguage.tags.drop(1) + "") {
            AppLanguage.select(activity, tag)
            // Arabic is stored with digits 0-9 ("nu-latn"); the picker still reads "ar".
            assertEquals(if (tag == "ar") "ar-u-nu-latn" else tag, manager.applicationLocales.toLanguageTags())
            assertEquals(tag, AppLanguage.selected(activity))
        }
        controller.pause().stop().destroy()
    }

    @Test fun languagePickerSelectsThroughTheDialog() {
        val controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        rule.waitForIdle()
        rule.clickTag("language-picker")
        rule.clickText("Tiếng Việt")
        assertEquals("vi", controller.get().getSystemService(LocaleManager::class.java).applicationLocales.toLanguageTags())
        // The last entries scroll into view on short screens.
        rule.clickTag("language-picker")
        for (name in AppLanguage.names) rule.onNodeWithText(name).assertExists()
        rule.onNodeWithText("हिन्दी").performScrollTo().performClick()
        rule.waitForIdle()
        assertEquals("hi", controller.get().getSystemService(LocaleManager::class.java).applicationLocales.toLanguageTags())
        AppLanguage.select(controller.get(), "")
        controller.pause().stop().destroy()
    }

    @Test
    @Config(sdk = [28], qualifiers = "en")
    fun olderAndroidPersistsLanguageForActivityAndServiceContextsAndResets() {
        val controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        val activity = controller.get()
        val application: Context = activity.applicationContext
        AppLanguage.select(activity, "vi")
        assertEquals("vi", AppLanguage.selected(application))
        assertEquals("Dùng làm máy chính", AppLanguage.wrap(application).getString(R.string.start_main))
        val serviceController = Robolectric.buildService(MicrophoneServiceTest.TestService::class.java).create()
        assertEquals("Dừng micrô", serviceController.get().getString(R.string.stop_mic))
        serviceController.destroy()
        AppLanguage.select(activity, "")
        assertEquals("Use as main device", AppLanguage.wrap(application).getString(R.string.start_main))
        controller.pause().stop().destroy()
    }
}
