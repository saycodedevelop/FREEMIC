package com.karaokelink.presentation

import android.content.ActivityNotFoundException
import android.content.ClipboardManager
import android.content.Intent
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import com.karaokelink.BuildConfig
import com.karaokelink.R
import com.karaokelink.domain.Mode
import java.io.File
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowToast

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "th-w393dp-h852dp-xhdpi")
class InfoTest {
    class InfoActivity : TestActivity() {
        var browserInstalled = true
        override fun startActivity(intent: Intent) {
            if (!browserInstalled && intent.action == Intent.ACTION_VIEW) throw ActivityNotFoundException()
            super.startActivity(intent)
        }
    }
    @get:Rule val rule = createEmptyComposeRule()
    private fun launch() = Robolectric.buildActivity(InfoActivity::class.java).setup().also { rule.waitForIdle() }

    @Test fun startOffersManualHistoryAboutAndLanguage() {
        val controller = launch()
        val labels = mapOf("user-manual" to "คู่มือผู้ใช้", "changelog" to "ประวัติเวอร์ชัน", "about" to "เกี่ยวกับ KaraokeLink")
        for ((tag, label) in labels) rule.onNodeWithTag(tag).assertTextContains(label)
        rule.clickTag("language-picker")
        rule.onNodeWithTag("language-dialog").assertExists()
        rule.onAllNodes(hasAnyAncestor(hasTestTag("language-dialog")) and isSelectable()).assertCountEquals(AppLanguage.tags.size)
        rule.clickText(controller.get().getString(R.string.cancel))
        rule.onNodeWithTag("language-dialog").assertDoesNotExist()
        controller.pause().stop().destroy()
    }

    @Test fun aboutShowsVersionDeveloperPrivacyAndOpensLinks() {
        val controller = launch()
        val activity = controller.get()
        val version = activity.packageManager.getPackageInfo(activity.packageName, 0).versionName!!
        assertTrue(version.matches(Regex("""\d+\.\d+\.\d+""")))
        rule.clickTag("about")
        rule.onNodeWithTag("about-version", useUnmergedTree = true).assertTextEquals("เวอร์ชัน $version")
        rule.onNodeWithTag("about-developer", useUnmergedTree = true).assertTextContains("saycode development", substring = true)
        rule.onNodeWithText(activity.getString(R.string.about_privacy)).assertExists()
        rule.onNodeWithText(activity.getString(R.string.about_description, 8)).assertExists()
        for (url in listOf(AppInfo.PROJECT_URL, AppInfo.RELEASES_URL, AppInfo.WEB_MIC_URL)) {
            rule.clickTag(url)
            val intent = shadowOf(activity).nextStartedActivity
            assertEquals(Intent.ACTION_VIEW, intent.action)
            assertEquals(url, intent.dataString)
        }
        controller.pause().stop().destroy()
    }

    @Test fun aboutOffersSupportButtonThatOpensSupportPage() {
        val controller = launch()
        val activity = controller.get()
        rule.clickTag("about")
        rule.onNodeWithTag("about-developer", useUnmergedTree = true).assertTextContains("saycode development", substring = true)
        rule.onNodeWithTag("about-support-hint", useUnmergedTree = true).assertTextEquals(activity.getString(R.string.about_support_hint))
        rule.onNodeWithTag("about-support").assertTextContains("สนับสนุนผู้พัฒนา").assertHasClickAction()
        rule.clickTag("about-support")
        val intent = shadowOf(activity).nextStartedActivity
        assertEquals(Intent.ACTION_VIEW, intent.action)
        assertEquals("https://github.com/saycodedevelop/FREEMIC/blob/main/docs/SUPPORT.md", intent.dataString)
        controller.pause().stop().destroy()
    }

    @Test fun aboutOpensPrivacyPolicyAndTermsInTheAppLanguage() {
        val controller = launch()
        val activity = controller.get()
        rule.clickTag("about")
        for ((tag, url) in listOf("about-privacy-policy" to "https://saycodedevelop.github.io/FREEMIC/privacy.html?lang=th",
                "about-terms" to "https://saycodedevelop.github.io/FREEMIC/terms.html?lang=th")) {
            rule.onNodeWithTag(tag).assertHasClickAction()
            rule.clickTag(tag)
            val intent = shadowOf(activity).nextStartedActivity
            assertEquals(Intent.ACTION_VIEW, intent.action)
            assertEquals(url, intent.dataString)
        }
        rule.onNodeWithTag("about-privacy-policy").assertTextContains("นโยบายความเป็นส่วนตัว")
        rule.onNodeWithTag("about-terms").assertTextContains("ข้อกำหนดการใช้งาน")
        controller.pause().stop().destroy()
    }

    @Test fun legalPagesFollowTheAppLanguage() {
        fun url(tag: String) = AppInfo.legalUrl(AppInfo.PRIVACY_URL, java.util.Locale.forLanguageTag(tag))
        assertEquals("${AppInfo.PRIVACY_URL}?lang=th", url("th-TH"))
        assertEquals("${AppInfo.PRIVACY_URL}?lang=id", url("in-ID"))
        assertEquals("${AppInfo.PRIVACY_URL}?lang=id", url("id"))
        assertEquals("${AppInfo.PRIVACY_URL}?lang=zh-CN", url("zh-TW"))
        assertEquals("${AppInfo.PRIVACY_URL}?lang=pt-BR", url("pt-PT"))
        assertEquals("${AppInfo.PRIVACY_URL}?lang=hi", url("hi"))
        assertEquals("${AppInfo.PRIVACY_URL}?lang=ar", url("ar"))
        // The app's Arabic locale carries digits 0-9 ("ar-u-nu-latn"): still the Arabic page.
        assertEquals("${AppInfo.PRIVACY_URL}?lang=ar", AppInfo.legalUrl(AppInfo.PRIVACY_URL, AppLanguage.locale("ar")))
        assertEquals(AppInfo.PRIVACY_URL, url("it"))
        assertEquals("${AppInfo.TERMS_URL}?lang=en", AppInfo.legalUrl(AppInfo.TERMS_URL, java.util.Locale.US))
    }

    @Test fun supportLinkWithoutBrowserIsCopiedInsteadOfCrashing() {
        val controller = launch()
        val activity = controller.get()
        activity.browserInstalled = false
        rule.clickTag("about")
        rule.clickTag("about-support")
        assertEquals(AppInfo.SUPPORT_URL, activity.getSystemService(ClipboardManager::class.java).primaryClip!!.getItemAt(0).text)
        assertEquals(activity.getString(R.string.no_browser, AppInfo.SUPPORT_URL), ShadowToast.getTextOfLatestToast())
        controller.pause().stop().destroy()
    }

    @Test fun linkWithoutBrowserIsCopiedInsteadOfCrashing() {
        val controller = launch()
        val activity = controller.get()
        activity.browserInstalled = false
        rule.clickTag("about")
        rule.clickTag(AppInfo.WEB_MIC_URL)
        assertEquals(AppInfo.WEB_MIC_URL, activity.getSystemService(ClipboardManager::class.java).primaryClip!!.getItemAt(0).text)
        assertEquals(activity.getString(R.string.no_browser, AppInfo.WEB_MIC_URL), ShadowToast.getTextOfLatestToast())
        controller.pause().stop().destroy()
    }

    @Test fun manualCoversBothRolesMusicLimitsAndOpensGuide() {
        val controller = launch()
        val activity = controller.get()
        rule.clickTag("user-manual")
        for (id in listOf(R.string.manual_main_title, R.string.manual_mic_title, R.string.manual_music_title, R.string.manual_tips_title, R.string.manual_more_title))
            rule.onNodeWithText(activity.getString(id)).assertExists()
        rule.onNodeWithText(activity.getString(R.string.manual_mic, 8)).assertExists()
        rule.onNodeWithText("DRM", substring = true).assertExists()
        rule.onNodeWithText("0.5", substring = true).assertExists()
        rule.onNodeWithText("5 GHz", substring = true).assertExists()
        rule.clickTag("manual-quick-guide")
        rule.onNodeWithTag("getting-started").assertExists()
        rule.onNodeWithText(activity.getString(R.string.setup_title)).assertExists()
        assertEquals(Mode.HOME, activity.fake.state.value.mode)
        controller.pause().stop().destroy()
    }

    @Test fun guideWalksThreeStepsAndRemembersCompletion() {
        val controller = launch()
        val activity = controller.get()
        rule.onNodeWithContentDescription(activity.getString(R.string.help)).performClick(); rule.waitForIdle()
        rule.onNodeWithText(activity.getString(R.string.setup_progress, 1, 3)).assertExists()
        rule.clickText(activity.getString(R.string.next))
        rule.onNodeWithText(activity.getString(R.string.setup_main_title)).assertExists()
        rule.clickText(activity.getString(R.string.next))
        rule.onNodeWithText(activity.getString(R.string.setup_sender_title)).assertExists()
        rule.onNodeWithText(activity.getString(R.string.setup_sender_choose)).assertExists()
        rule.clickText(activity.getString(R.string.back))
        rule.onNodeWithText(activity.getString(R.string.setup_main_title)).assertExists()
        rule.clickText(activity.getString(R.string.next))
        rule.clickText(activity.getString(R.string.get_started))
        rule.onNodeWithTag("getting-started").assertDoesNotExist()
        assertTrue(activity.getSharedPreferences("karaokelink-ui", 0).getBoolean("welcomeComplete", false))
        controller.pause().stop().destroy()
    }

    @Test fun versionHistoryRendersBundledRepositoryChangelog() {
        val controller = launch()
        val activity = controller.get()
        val bundled = AppInfo.readChangelog(activity)
        assertNotNull("CHANGELOG.md must be bundled as an asset", bundled)
        val repository = File("../CHANGELOG.md").takeIf { it.isFile } ?: File("CHANGELOG.md")
        if (repository.isFile) assertEquals(repository.readText().replace("\r\n", "\n"), bundled!!.replace("\r\n", "\n"))
        val version = AppInfo.version(activity)
        rule.clickTag("changelog")
        val releases = rule.onAllNodesWithTag("changelog-release").fetchSemanticsNodes()
            .map { it.config[androidx.compose.ui.semantics.SemanticsProperties.Text].joinToString("") }
        assertEquals("v$version (ล่าสุด)", releases.first())
        assertTrue(releases.contains("v0.3.1"))
        // Release times (the running version: build time) in the app language and local time zone.
        val locale = activity.resources.configuration.locales[0]
        val dates = rule.onAllNodesWithTag("changelog-date").fetchSemanticsNodes()
            .map { it.config[androidx.compose.ui.semantics.SemanticsProperties.Text].joinToString("") }
        val timed = Changelog.parse(bundled!!, "th", "latest", AppInfo.buildTime()).filter { it.times.isNotEmpty() }
        assertTrue("dated releases", timed.size > 1)
        assertEquals(timed.map { Changelog.formatTimes(it.times, locale) }, dates)
        if (BuildConfig.BUILD_TIME.isNotEmpty()) assertEquals(Changelog.formatTimes(listOf(AppInfo.buildTime()!!), locale), dates.first())
        assertTrue("Thai shows the Buddhist year", dates.all { Regex("""25[6-9]\d""").containsMatchIn(it) })
        val expected = Changelog.parse(bundled, "th", "latest")
        val firstBullet = expected.first().lines.first { it.kind == Changelog.Kind.BULLET }.text
        rule.onNodeWithText(firstBullet).assertExists()
        val english = Changelog.parse(bundled, "en", "latest").first().lines.first().text
        assertFalse("Thai app must not show the English section", rule.shows(english))
        controller.pause().stop().destroy()
    }
}
