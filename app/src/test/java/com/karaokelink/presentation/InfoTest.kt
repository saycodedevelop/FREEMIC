package com.karaokelink.presentation

import android.content.ActivityNotFoundException
import android.content.ClipboardManager
import android.content.Intent
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createEmptyComposeRule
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
        val labels = mapOf("user-manual" to "คู่มือการใช้งาน", "changelog" to "ประวัติเวอร์ชัน", "about" to "เกี่ยวกับ KaraokeLink")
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
        val expected = Changelog.parse(bundled!!, "th", "latest")
        val firstBullet = expected.first().lines.first { it.kind == Changelog.Kind.BULLET }.text
        rule.onNodeWithText(firstBullet).assertExists()
        val english = Changelog.parse(bundled, "en", "latest").first().lines.first().text
        assertFalse("Thai app must not show the English section", rule.shows(english))
        controller.pause().stop().destroy()
    }
}
