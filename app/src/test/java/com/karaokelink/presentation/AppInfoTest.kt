package com.karaokelink.presentation

import android.content.ActivityNotFoundException
import android.content.ClipboardManager
import android.content.Intent
import android.os.Looper
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.TextView
import com.karaokelink.R
import com.karaokelink.domain.*
import java.io.File
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowDialog
import org.robolectric.shadows.ShadowToast

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "th")
class AppInfoTest {
    class InfoActivity : MainActivity() {
        val fake = PlayerRegressionTest.FakeRepository()
        var browserInstalled = true
        override fun createRepository(): SessionRepository = fake
        override fun automaticWelcome() = false
        override fun startActivity(intent: Intent) {
            if (!browserInstalled && intent.action == Intent.ACTION_VIEW) throw ActivityNotFoundException()
            super.startActivity(intent)
        }
    }
    private fun all(view: View): List<View> = listOf(view) + if (view is ViewGroup)
        (0 until view.childCount).flatMap { all(view.getChildAt(it)) } else emptyList()
    private fun idle() = shadowOf(Looper.getMainLooper()).idle()
    private fun open(activity: InfoActivity, tag: String): List<View> {
        val entry = all(activity.window.decorView).single { it.tag == tag } as Button
        assertTrue("$tag must be a 48dp touch target", entry.minHeight >= 48 * activity.resources.displayMetrics.density)
        entry.performClick(); idle()
        val sheet = ShadowDialog.getLatestDialog()
        assertTrue(sheet.isShowing)
        return all(sheet.window!!.decorView)
    }
    private fun texts(views: List<View>) = views.filterIsInstance<TextView>().map { it.text.toString() }

    @Test fun homeOffersManualHistoryAndAboutEntries() {
        val controller = Robolectric.buildActivity(InfoActivity::class.java).setup()
        val activity = controller.get(); idle()
        val labels = mapOf("user-manual" to "คู่มือการใช้งาน", "changelog" to "ประวัติเวอร์ชัน", "about" to "เกี่ยวกับ KaraokeLink")
        for ((tag, label) in labels) assertEquals(label, (all(activity.window.decorView).single { it.tag == tag } as Button).text)
        controller.pause().stop().destroy()
    }

    @Test fun aboutShowsVersionPrivacyAndOpensLinks() {
        val controller = Robolectric.buildActivity(InfoActivity::class.java).setup()
        val activity = controller.get(); idle()
        val version = activity.packageManager.getPackageInfo(activity.packageName, 0).versionName!!
        assertTrue(version.matches(Regex("""\d+\.\d+\.\d+""")))
        val sheet = open(activity, "about")
        assertTrue(texts(sheet).contains("เวอร์ชัน $version"))
        assertTrue(texts(sheet).contains(activity.getString(R.string.about_privacy)))
        assertTrue(texts(sheet).any { it.contains("8 เครื่อง") })
        for (url in listOf(AppInfo.PROJECT_URL, AppInfo.RELEASES_URL, AppInfo.WEB_MIC_URL)) {
            sheet.single { it.tag == url }.performClick()
            val intent = shadowOf(activity).nextStartedActivity
            assertEquals(Intent.ACTION_VIEW, intent.action)
            assertEquals(url, intent.dataString)
        }
        assertEquals("https://github.com/saycodedevelop/FREEMIC", AppInfo.PROJECT_URL)
        assertEquals("https://github.com/saycodedevelop/FREEMIC/releases", AppInfo.RELEASES_URL)
        assertEquals("https://saycodedevelop.github.io/FREEMIC/", AppInfo.WEB_MIC_URL)
        controller.pause().stop().destroy()
    }

    @Test fun linkWithoutBrowserIsCopiedInsteadOfCrashing() {
        val controller = Robolectric.buildActivity(InfoActivity::class.java).setup()
        val activity = controller.get(); idle()
        activity.browserInstalled = false
        open(activity, "about").single { it.tag == AppInfo.WEB_MIC_URL }.performClick(); idle()
        assertEquals(AppInfo.WEB_MIC_URL, activity.getSystemService(ClipboardManager::class.java).primaryClip!!.getItemAt(0).text)
        assertEquals(activity.getString(R.string.no_browser, AppInfo.WEB_MIC_URL), ShadowToast.getTextOfLatestToast())
        controller.pause().stop().destroy()
    }

    @Test fun manualCoversBothRolesTheLimitAndOpensQuickGuide() {
        val controller = Robolectric.buildActivity(InfoActivity::class.java).setup()
        val activity = controller.get(); idle()
        val sheet = open(activity, "user-manual")
        val content = texts(sheet)
        for (id in listOf(R.string.manual_player_title, R.string.manual_mic_title, R.string.manual_tips_title, R.string.manual_more_title))
            assertTrue(content.contains(activity.getString(id)))
        assertTrue(content.contains(activity.getString(R.string.manual_mic, 8)))
        assertTrue(content.any { it.contains("5 GHz") })
        sheet.single { it.tag == "manual-quick-guide" }.performClick(); idle()
        val guide = ShadowDialog.getLatestDialog()
        assertTrue(texts(all(guide.window!!.decorView)).contains(activity.getString(R.string.setup_title)))
        guide.dismiss()
        assertEquals(Mode.HOME, activity.fake.state.value.mode)
        controller.pause().stop().destroy()
    }

    @Test fun versionHistoryRendersBundledRepositoryChangelog() {
        val controller = Robolectric.buildActivity(InfoActivity::class.java).setup()
        val activity = controller.get(); idle()
        val bundled = AppInfo.readChangelog(activity)
        assertNotNull("CHANGELOG.md must be bundled as an asset", bundled)
        val repository = File("../CHANGELOG.md").takeIf { it.isFile } ?: File("CHANGELOG.md")
        if (repository.isFile) assertEquals(repository.readText().replace("\r\n", "\n"), bundled!!.replace("\r\n", "\n"))
        val version = AppInfo.version(activity)
        val sheet = open(activity, "changelog")
        val releases = sheet.filter { it.tag == "changelog-release" }.map { (it as TextView).text.toString() }
        assertEquals("v$version (ล่าสุด)", releases.first())
        assertTrue(releases.contains("v0.3.1"))
        val expected = Changelog.parse(bundled!!, "th", "latest")
        val firstBullet = expected.first().lines.first { it.kind == Changelog.Kind.BULLET }.text
        assertTrue(texts(sheet).contains(firstBullet))
        assertFalse("Thai app must not show the English section", texts(sheet).contains(Changelog.parse(bundled, "en", "latest").first().lines.first().text))
        controller.pause().stop().destroy()
    }
}
