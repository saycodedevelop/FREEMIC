package com.karaokelink.presentation

import android.app.LocaleManager
import android.content.Context
import android.content.Intent
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import com.karaokelink.R
import com.karaokelink.domain.*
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

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class AppLanguageTest {
    @get:Rule val rule = createEmptyComposeRule()

    @Test fun allFiveLanguagesRenderRolesSourcesStatusAndNotifications() {
        val cases = listOf(
            "en" to listOf("Main device", "Sender", "Microphone", "Music & instruments"),
            "th" to listOf("เครื่องหลัก", "เครื่องส่งเสียง", "ไมค์", "เพลง/เครื่องดนตรี"),
            "zh-rCN" to listOf("主设备", "发送设备", "麦克风", "音乐/乐器"),
            "vi" to listOf("Máy chính", "Máy gửi âm thanh", "Micrô", "Nhạc/nhạc cụ"),
            "in" to listOf("Perangkat utama", "Pengirim suara", "Mikrofon", "Musik/instrumen"))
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
        RuntimeEnvironment.setQualifiers("fr")
        assertEquals("Use as main device", RuntimeEnvironment.getApplication().getString(R.string.start_main))
    }

    @Test fun android13LanguageSelectionUsesSystemAppLocalesAndCanReset() {
        val controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        val activity = controller.get()
        val manager = activity.getSystemService(LocaleManager::class.java)
        for (tag in listOf("th", "en", "zh-CN", "vi", "id", "")) {
            AppLanguage.select(activity, tag)
            assertEquals(tag, manager.applicationLocales.toLanguageTags())
        }
        controller.pause().stop().destroy()
    }

    @Test fun languagePickerSelectsThroughTheDialog() {
        val controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        rule.waitForIdle()
        rule.clickTag("language-picker")
        rule.clickText("Tiếng Việt")
        assertEquals("vi", controller.get().getSystemService(LocaleManager::class.java).applicationLocales.toLanguageTags())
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
