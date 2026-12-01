package com.karaokelink.presentation

import android.Manifest
import android.content.pm.PackageManager
import android.os.Looper
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.RGBLuminanceSource
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import com.karaokelink.R
import com.karaokelink.core.network.ConnectQr
import com.karaokelink.domain.*
import com.karaokelink.service.MusicCaptureService
import java.time.Duration
import org.junit.After
import org.junit.Assert.*
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.android.controller.ActivityController
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** "Scan QR code" on the sender (fake scanner, fake LAN) and the main device's connect QR. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "en-w393dp-h852dp-xhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class QrConnectTest {
    @get:Rule val rule = createEmptyComposeRule()
    private lateinit var controller: ActivityController<TestActivity>
    private val activity get() = controller.get()
    private val fake get() = activity.fake
    private fun s(id: Int, vararg args: Any) = activity.getString(id, *args)
    private val key = "ab".repeat(32)
    private val appQr = "https://saycodedevelop.github.io/FREEMIC/#app&hosts=10.0.0.9,192.168.1.8&port=40100"

    @Before fun launch() {
        val app = RuntimeEnvironment.getApplication()
        shadowOf(app).grantPermissions(Manifest.permission.RECORD_AUDIO, Manifest.permission.POST_NOTIFICATIONS, Manifest.permission.CAMERA)
        shadowOf(app.packageManager).setSystemFeature(PackageManager.FEATURE_CAMERA_ANY, true)
        controller = Robolectric.buildActivity(TestActivity::class.java).setup()
        rule.waitForIdle()
    }
    @After fun close() { MusicCaptureService.grant = null; controller.pause().stop().destroy() }

    private fun sender(kind: ChannelKind = ChannelKind.MIC) {
        activity.chooseSource(kind)
        rule.waitForIdle()
        assertEquals(Mode.MIC, fake.state.value.mode)
    }
    private fun scan(result: QrScan) {
        activity.nextScan = result
        rule.clickTag("qr-scan")
    }
    private fun advance(seconds: Long) {
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(seconds))
        rule.waitForIdle()
    }

    @Test fun mainDeviceQrConnectsToTheAddressThatAnswers() {
        sender()
        fake.answering = mapOf("192.168.1.8" to "Galaxy A54")
        scan(QrScan.Code(appQr))
        assertEquals(1, activity.scans)
        // Every scanned address is asked at once; the one that answers is connected like "Connect by IP".
        assertEquals(listOf("10.0.0.9", "192.168.1.8"), fake.probes.first())
        assertEquals(listOf("192.168.1.8" to ChannelKind.MIC), fake.connects)
        rule.onNodeWithTag("qr-searching").assertDoesNotExist()
        rule.onNodeWithTag("qr-error").assertDoesNotExist()
    }

    @Test fun prefersTheFirstScannedAddressWhenSeveralAnswer() {
        sender()
        fake.answering = mapOf("10.0.0.9" to "PC", "192.168.1.8" to "PC")
        scan(QrScan.Code(appQr))
        assertEquals(listOf("10.0.0.9" to ChannelKind.MIC), fake.connects)
    }

    @Test fun pcWebMicQrConnectsOnTheControlPort() {
        sender()
        scan(QrScan.Code("https://saycodedevelop.github.io/FREEMIC/#hosts=192.168.1.30&port=40103&key=$key"))
        // Nobody answered yet: progress with the address and a way out.
        rule.onNodeWithTag("qr-searching").assertExists()
        rule.onNodeWithText(s(R.string.qr_searching, "192.168.1.30")).assertExists()
        rule.onNodeWithTag("qr-scan").assertDoesNotExist()
        fake.answering = mapOf("192.168.1.30" to "KaraokeLink PC")
        advance(1)
        assertEquals(listOf("192.168.1.30" to ChannelKind.MIC), fake.connects)
        rule.onNodeWithTag("qr-searching").assertDoesNotExist()
        rule.onNodeWithTag("qr-scan").assertExists()
    }

    @Test fun noAnswerShowsWhereItLookedAndKeepsConnectByIp() {
        sender()
        scan(QrScan.Code(appQr))
        rule.onNodeWithTag("qr-searching").assertExists()
        advance(8)
        assertTrue(fake.connects.isEmpty())
        assertTrue("probed every second", fake.probes.size >= 5)
        rule.onNodeWithTag("qr-error").assertExists()
        rule.onNodeWithText(s(R.string.qr_not_found, "10.0.0.9, 192.168.1.8")).assertExists()
        rule.onNodeWithText("+ " + s(R.string.connect_ip)).assertExists()
        // Scanning again clears the error.
        fake.answering = mapOf("192.168.1.8" to "Galaxy A54")
        scan(QrScan.Code(appQr))
        rule.onNodeWithTag("qr-error").assertDoesNotExist()
        assertEquals(listOf("192.168.1.8" to ChannelKind.MIC), fake.connects)
    }

    @Test fun cancelStopsTheSearch() {
        sender()
        scan(QrScan.Code(appQr))
        rule.clickTag("qr-cancel")
        rule.onNodeWithTag("qr-searching").assertDoesNotExist()
        val probes = fake.probes.size
        fake.answering = mapOf("192.168.1.8" to "Galaxy A54")
        advance(8)
        assertEquals(probes, fake.probes.size)
        assertTrue(fake.connects.isEmpty())
        rule.onNodeWithTag("qr-error").assertDoesNotExist()
    }

    @Test fun unrelatedCodesAndScannerProblemsShowFriendlyMessages() {
        sender()
        for ((result, text) in listOf(
            QrScan.Code("WIFI:T:WPA;S:Home;P:secret;;") to R.string.qr_invalid,
            QrScan.Code("https://example.com/menu") to R.string.qr_invalid,
            // A main device on another control port needs a newer sender: not usable here.
            QrScan.Code("https://saycodedevelop.github.io/FREEMIC/#app&hosts=10.0.0.9&port=41000") to R.string.qr_invalid,
            QrScan.NoCamera to R.string.qr_no_camera,
            QrScan.Failed to R.string.qr_failed,
        )) {
            scan(result)
            rule.onNodeWithText(s(text)).assertExists()
            assertTrue(fake.probes.isEmpty())
        }
        // Closing the scanner is not an error.
        scan(QrScan.Cancelled)
        rule.onNodeWithTag("qr-error").assertDoesNotExist()
        assertTrue(fake.connects.isEmpty())
    }

    @Test fun musicSenderAsksForCaptureConsentOnceForTheAnsweringAddress() {
        sender(ChannelKind.MUSIC)
        fake.answering = mapOf("192.168.1.8" to "Galaxy A54")
        scan(QrScan.Code(appQr))
        assertEquals(1, activity.consentRequests)
        assertTrue(fake.connects.isEmpty())
        activity.onCaptureResult(android.app.Activity.RESULT_OK, android.content.Intent())
        rule.waitForIdle()
        assertEquals(listOf("192.168.1.8" to ChannelKind.MUSIC), fake.connects)
    }

    @Test fun mainDeviceShowsAScannableQrWithItsLanAddresses() {
        activity.startMain()
        rule.waitForIdle()
        rule.clickText(s(R.string.tab_connect))
        rule.onNodeWithTag("connect-qr").performScrollTo().assertIsDisplayed()
        rule.onNodeWithContentDescription(s(R.string.connect_qr_label)).assertExists()
        rule.onNodeWithText(s(R.string.connect_qr_hint)).assertExists()
        val bitmap = renderWindow()
        val pixels = IntArray(bitmap.width * bitmap.height)
        bitmap.getPixels(pixels, 0, bitmap.width, 0, 0, bitmap.width, bitmap.height)
        val text = QRCodeReader().decode(BinaryBitmap(HybridBinarizer(RGBLuminanceSource(bitmap.width, bitmap.height, pixels))),
            mapOf(DecodeHintType.TRY_HARDER to true)).text
        // Wi-Fi and hotspot addresses, never the cellular one.
        assertEquals("https://saycodedevelop.github.io/FREEMIC/#app&hosts=192.168.1.20,192.168.43.1&port=40100", text)
        assertEquals(ConnectQr.Source.APP, ConnectQr.parse(text)!!.source)
    }

    /** Answers the pending camera permission request the way Android would. */
    private fun answerCameraRequest(granted: Boolean, rationale: Boolean) {
        val request = shadowOf(activity).lastRequestedPermission
        assertNotNull("camera access is asked for when Scan is tapped", request)
        assertArrayEquals(arrayOf(Manifest.permission.CAMERA), request.requestedPermissions)
        shadowOf(activity.packageManager).setShouldShowRequestPermissionRationale(Manifest.permission.CAMERA, rationale)
        if (granted) shadowOf(RuntimeEnvironment.getApplication()).grantPermissions(Manifest.permission.CAMERA)
        activity.onRequestPermissionsResult(request.requestCode, arrayOf(Manifest.permission.CAMERA),
            intArrayOf(if (granted) PackageManager.PERMISSION_GRANTED else PackageManager.PERMISSION_DENIED))
        rule.waitForIdle()
    }

    @Test fun cameraIsRequestedOnlyWhenScanIsTapped() {
        shadowOf(RuntimeEnvironment.getApplication()).denyPermissions(Manifest.permission.CAMERA)
        sender()
        assertNull("no camera request before tapping Scan", shadowOf(activity).lastRequestedPermission)
        fake.answering = mapOf("192.168.1.8" to "Galaxy A54")
        activity.nextScan = QrScan.Code(appQr)
        rule.clickTag("qr-scan")
        assertEquals(0, activity.scans)
        answerCameraRequest(granted = true, rationale = false)
        assertEquals(1, activity.scans)
        assertEquals(listOf("192.168.1.8" to ChannelKind.MIC), fake.connects)
    }

    @Test fun deniedCameraExplainsAndKeepsConnectByIp() {
        shadowOf(RuntimeEnvironment.getApplication()).denyPermissions(Manifest.permission.CAMERA)
        sender()
        rule.clickTag("qr-scan")
        answerCameraRequest(granted = false, rationale = true)
        assertEquals(0, activity.scans)
        rule.onNodeWithText(s(R.string.qr_camera_denied)).assertExists()
        rule.onNodeWithTag("qr-settings").assertDoesNotExist()
        rule.onNodeWithText("+ " + s(R.string.connect_ip)).assertExists()
        // Scan stays available to ask again.
        rule.onNodeWithTag("qr-scan").assertHasClickAction()
    }

    @Test fun permanentlyDeniedCameraPointsToSettings() {
        shadowOf(RuntimeEnvironment.getApplication()).denyPermissions(Manifest.permission.CAMERA)
        sender()
        rule.clickTag("qr-scan")
        answerCameraRequest(granted = false, rationale = false)
        rule.onNodeWithText(s(R.string.qr_camera_blocked)).assertExists()
        rule.clickTag("qr-settings")
        val intent = shadowOf(activity).nextStartedActivity
        assertEquals(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, intent.action)
        assertEquals("package:" + activity.packageName, intent.dataString)
        rule.onNodeWithText("+ " + s(R.string.connect_ip)).assertExists()
    }

    @Test fun deviceWithoutCameraSaysSoWithoutAsking() {
        shadowOf(activity.packageManager).setSystemFeature(PackageManager.FEATURE_CAMERA_ANY, false)
        shadowOf(RuntimeEnvironment.getApplication()).denyPermissions(Manifest.permission.CAMERA)
        sender()
        rule.clickTag("qr-scan")
        assertNull(shadowOf(activity).lastRequestedPermission)
        rule.onNodeWithText(s(R.string.qr_no_camera)).assertExists()
    }

    @Test fun scannerScreenOpensAndCancelReturnsToTheSenderScreen() {
        sender()
        activity.realScanner = true
        rule.clickTag("qr-scan")
        rule.onNodeWithTag("qr-scanner").assertExists()
        rule.onNodeWithText(s(R.string.qr_scan_title)).assertExists()
        rule.onNodeWithText(s(R.string.qr_scan_hint)).assertExists()
        rule.clickTag("qr-scanner-cancel")
        rule.onNodeWithTag("qr-scanner").assertDoesNotExist()
        rule.onNodeWithTag("qr-error").assertDoesNotExist()
        // Back closes it as well.
        rule.clickTag("qr-scan")
        activity.onBackPressedDispatcher.onBackPressed(); rule.waitForIdle()
        rule.onNodeWithTag("qr-scanner").assertDoesNotExist()
        assertEquals(Mode.MIC, fake.state.value.mode)
        // A code from the scanner connects like any other scan.
        fake.answering = mapOf("192.168.1.8" to "Galaxy A54")
        rule.clickTag("qr-scan")
        activity.finishScan(QrScan.Code(appQr)); rule.waitForIdle()
        rule.onNodeWithTag("qr-scanner").assertDoesNotExist()
        assertEquals(listOf("192.168.1.8" to ChannelKind.MIC), fake.connects)
    }

    @Test fun senderScreenOffersScanNextToConnectByIp() {
        sender()
        rule.onNodeWithTag("qr-scan").assertExists().assertHasClickAction()
        rule.onNodeWithText(s(R.string.qr_scan)).assertExists()
        // Leaving the sender role drops a running search.
        scan(QrScan.Code(appQr))
        activity.goHome(); rule.waitForIdle()
        advance(8)
        assertTrue(fake.connects.isEmpty())
    }
}
