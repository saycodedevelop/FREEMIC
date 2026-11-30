package com.karaokelink.presentation

import android.content.Intent
import android.provider.Settings
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import com.karaokelink.R
import com.karaokelink.domain.Mode
import com.karaokelink.presentation.ui.KlTheme
import com.karaokelink.update.*
import java.io.File
import java.lang.reflect.Proxy
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "en-w393dp-h852dp-xhdpi")
class UpdateActivityTest {
    @get:Rule val rule = createEmptyComposeRule()

    private fun launch(latest: String?, configure: (TestActivity) -> Unit = {}) =
        Robolectric.buildActivity(TestActivity::class.java).also {
            it.get().updateHttp.latest = latest
            configure(it.get())
            it.setup(); rule.waitForIdle()
        }

    @Test fun bannerDownloadsAsksForInstallPermissionAndOpensTheInstaller() {
        val controller = launch(releaseJson("v99.0.0"))
        val activity = controller.get()
        rule.onNodeWithTag("update-banner-text", useUnmergedTree = true).assertTextEquals(activity.getString(R.string.update_available, "99.0.0"))
        rule.clickTag("update-action")
        rule.onNodeWithTag("update-banner-text", useUnmergedTree = true).assertTextEquals(activity.getString(R.string.update_ready, "99.0.0"))
        val apk = File(activity.cacheDir, "updates/KaraokeLink-99.0.0.apk")
        assertTrue(apk.isFile)

        // "Install unknown apps" not yet allowed: Android's settings page for this app opens.
        val packages = shadowOf(activity.packageManager)
        packages.setCanRequestPackageInstalls(false)
        rule.clickTag("update-action")
        val settings = shadowOf(activity).nextStartedActivity
        assertEquals(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, settings.action)
        assertEquals("package:${activity.packageName}", settings.dataString)
        rule.onNodeWithTag("update-banner-text", useUnmergedTree = true).assertTextEquals(activity.getString(R.string.update_permission))

        // Coming back with the permission granted continues straight to the installer.
        packages.setCanRequestPackageInstalls(true)
        controller.pause().resume(); rule.waitForIdle()
        val install = shadowOf(activity).nextStartedActivity
        assertEquals(Intent.ACTION_VIEW, install.action)
        assertEquals("application/vnd.android.package-archive", install.type)
        assertEquals("content", install.data!!.scheme)
        assertEquals("${activity.packageName}.updates", install.data!!.authority)
        assertTrue(install.flags and Intent.FLAG_GRANT_READ_URI_PERMISSION != 0)
        assertNull("only once", shadowOf(activity).nextStartedActivity)
        controller.pause().stop().destroy()
    }

    @Test fun noBannerOrInstallDuringAnActiveSession() {
        val controller = launch(releaseJson("v99.0.0"))
        val activity = controller.get()
        rule.clickTag("update-action")
        rule.onNodeWithTag("update-banner").assertExists()
        rule.clickText(activity.getString(R.string.start_main))
        assertEquals(Mode.HOST, activity.fake.state.value.mode)
        rule.onNodeWithTag("update-banner").assertDoesNotExist()
        shadowOf(activity.packageManager).setCanRequestPackageInstalls(true)
        activity.installUpdate()
        assertNull(shadowOf(activity).nextStartedActivity)
        controller.pause().stop().destroy()
    }

    @Test fun noAutomaticCheckWhileAServiceOwnsTheSession() {
        val controller = launch(releaseJson("v99.0.0")) {
            it.fake.background = true
            it.fake.state.value = com.karaokelink.domain.SessionState(mode = Mode.HOST)
        }
        assertTrue(controller.get().updateHttp.requests.isEmpty())
        assertEquals(UpdateState.Idle, controller.get().updates.state.value)
        controller.pause().stop().destroy()
    }

    @Test fun aboutChecksOnDemandAndExplainsUpdatePrivacy() {
        val controller = launch(null)
        val activity = controller.get()
        rule.onNodeWithTag("update-banner").assertDoesNotExist()
        rule.clickTag("about")
        rule.onNodeWithText(activity.getString(R.string.about_privacy)).assertExists()
        assertTrue(activity.getString(R.string.about_privacy).contains("GitHub"))
        rule.clickTag("update-check")
        rule.onNodeWithTag("update-status", useUnmergedTree = true).assertTextEquals(activity.getString(R.string.update_error_network))
        activity.updateHttp.latest = releaseJson(tag = "v" + AppInfo.version(activity))
        rule.clickTag("update-check")
        rule.onNodeWithTag("update-status", useUnmergedTree = true).assertTextEquals(activity.getString(R.string.update_latest))
        controller.pause().stop().destroy()
    }
}

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "en-w393dp-h852dp-xhdpi")
class UpdateSectionTest {
    @get:Rule val rule = createComposeRule()
    private val calls = mutableListOf<String>()
    private val actions: AppActions = Proxy.newProxyInstance(AppActions::class.java.classLoader, arrayOf(AppActions::class.java)) { proxy, method, args ->
        when (method.name) {
            "equals" -> proxy === args?.get(0)
            "hashCode" -> System.identityHashCode(proxy)
            "toString" -> "actions"
            else -> { calls += method.name; null }
        }
    } as AppActions
    private val release = ReleaseParser.parse(releaseJson("v0.6.0",
        body = "<details>\n<summary><b>English</b></summary>\n\n### What's changed\n\n- Stereo **music**\n- New mixer\n- Faster mic\n- Fourth\n</details>"))!!
    private val state = mutableStateOf<UpdateState>(UpdateState.Idle)
    private fun string(id: Int, vararg args: Any) = org.robolectric.RuntimeEnvironment
        .getApplication().getString(id, *args)

    private fun show(value: UpdateState) { state.value = value; rule.waitForIdle() }
    private fun status() = rule.onNodeWithTag("update-status", useUnmergedTree = true)

    @Test fun showsEveryState() {
        rule.setContent { KlTheme { UpdateSection(state.value, actions) } }
        status().assertDoesNotExist()
        rule.onNodeWithTag("update-check").assertTextEquals(string(R.string.update_check)).performClick()
        assertEquals("checkUpdate", calls.last())

        show(UpdateState.Checking)
        status().assertTextEquals(string(R.string.update_checking))
        rule.onNodeWithTag("update-check").assertIsNotEnabled()

        show(UpdateState.UpToDate)
        status().assertTextEquals(string(R.string.update_latest))

        show(UpdateState.Available(release))
        status().assertTextEquals(string(R.string.update_available, "0.6.0"))
        val notes = rule.onAllNodesWithTag("update-note", useUnmergedTree = true)
        notes.assertCountEquals(3)
        rule.onNodeWithText("Stereo music").assertExists()
        rule.onNodeWithText("Fourth").assertDoesNotExist()
        rule.onNodeWithTag("update-check").assertDoesNotExist()
        rule.onNodeWithTag("update-action").assertTextEquals(string(R.string.update_now)).performClick()
        assertEquals("downloadUpdate", calls.last())

        show(UpdateState.Downloading(release, 42))
        status().assertTextEquals(string(R.string.update_downloading, 42))
        rule.onNodeWithTag("update-progress").assertExists()
        rule.onNodeWithTag("update-cancel").performClick()
        assertEquals("cancelUpdate", calls.last())

        show(UpdateState.Verifying(release))
        status().assertTextEquals(string(R.string.update_verifying))
        rule.onNodeWithTag("update-action").assertDoesNotExist()
        rule.onNodeWithTag("update-cancel").assertDoesNotExist()

        show(UpdateState.Ready(release, File("x.apk")))
        status().assertTextEquals(string(R.string.update_ready, "0.6.0"))
        rule.onNodeWithText(string(R.string.update_confirm)).assertExists()
        rule.onNodeWithTag("update-action").assertTextEquals(string(R.string.update_install)).performClick()
        assertEquals("installUpdate", calls.last())

        show(UpdateState.Ready(release, File("x.apk"), needsPermission = true))
        status().assertTextEquals(string(R.string.update_permission))

        show(UpdateState.Failed(UpdateError.SIGNATURE, release))
        status().assertTextEquals(string(R.string.update_error_unsafe))
        rule.onNodeWithTag("update-action").assertTextEquals(string(R.string.update_retry)).performClick()
        assertEquals("retryUpdate", calls.last())

        show(UpdateState.Failed(UpdateError.RATE_LIMITED))
        status().assertTextEquals(string(R.string.update_error_busy))
        rule.onNodeWithTag("update-check").assertTextEquals(string(R.string.update_retry)).performClick()
        assertEquals("retryUpdate", calls.last())
    }

    @Test fun bannerOnlyWhenAReleaseIsKnown() {
        rule.setContent { KlTheme { UpdateBanner(state.value, actions) } }
        for (quiet in listOf(UpdateState.Idle, UpdateState.Checking, UpdateState.UpToDate, UpdateState.Failed(UpdateError.NETWORK))) {
            show(quiet)
            rule.onNodeWithTag("update-banner").assertDoesNotExist()
        }
        show(UpdateState.Available(release))
        rule.onNodeWithTag("update-banner-text", useUnmergedTree = true).assertTextEquals(string(R.string.update_available, "0.6.0"))
        show(UpdateState.Downloading(release, 7))
        rule.onNodeWithTag("update-progress").assertExists()
        rule.onNodeWithTag("update-cancel").assertExists()
    }
}
