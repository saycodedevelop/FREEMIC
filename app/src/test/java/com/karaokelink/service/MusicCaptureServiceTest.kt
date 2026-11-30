package com.karaokelink.service

import android.Manifest
import android.app.Notification
import android.app.NotificationManager
import android.app.Service
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Looper
import com.karaokelink.domain.*
import kotlinx.coroutines.flow.MutableStateFlow
import org.junit.After
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowPowerManager

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "th")
class MusicCaptureServiceTest {
    class FakeRepository : SessionRepository {
        override val state = MutableStateFlow(SessionState(mode = Mode.MIC))
        var background = true
        val connects = mutableListOf<Pair<String, ChannelKind>>()
        var paused = 0
        val ended = mutableListOf<CaptureIssue>()
        var beforeConnect: () -> Unit = {}
        override val continuesInBackground: Boolean get() = background
        override suspend fun connect(ip: String) = connect(ip, ChannelKind.MIC)
        override suspend fun connect(ip: String, kind: ChannelKind) {
            beforeConnect(); connects += ip to kind
            state.value = state.value.copy(peers = 1, kind = kind)
        }
        override suspend fun pause() { paused++; background = false; state.value = state.value.copy(peers = 0, micMuted = false) }
        override suspend fun captureEnded(issue: CaptureIssue) {
            ended += issue; background = false
            state.value = SessionState(mode = Mode.MIC, kind = ChannelKind.MUSIC, captureIssue = issue)
        }
        override fun setMicMuted(muted: Boolean) { state.value = state.value.copy(micMuted = muted) }
        override fun reportSpeaker(value: SpeakerSilence) { state.value = state.value.copy(speaker = value) }
        override suspend fun select(mode: Mode) { state.value = SessionState(mode = mode) }
        override fun effects(value: MicEffects) {}
        override fun hostMix(gain: Float, delayMs: Int) {}
        override fun inputDevice(id: Int) {}
        override suspend fun outputDevice(id: Int) {}
        override suspend fun close() { pause() }
        override fun destroy() {}
    }
    class FakeCapture(private val starts: Boolean = true) : MusicCaptureService.Capture {
        var started = 0
        var stopped = 0
        var ended: () -> Unit = {}
        var level = 0f
        override fun start(ended: () -> Unit): Boolean { started++; this.ended = ended; return starts }
        override fun stop() { stopped++ }
        override fun level() = level
    }
    class TestService : MusicCaptureService() {
        val fake = FakeRepository()
        var capture: FakeCapture? = FakeCapture()
        var opened = 0
        val volume = SpeakerSilencerTest.FakeVolume()
        val store = SpeakerSilencerTest.FakeStore()
        override fun createRepository(): SessionRepository = fake
        override fun createCapture(grant: Grant): Capture? { opened++; return capture }
        override fun createVolume(): SpeakerSilencer.Volume = volume
        override fun createSpeakerStore(): SpeakerSilencer.Store = store
    }
    private fun idle() = shadowOf(Looper.getMainLooper()).idle()
    private fun grantPermissions() = shadowOf(RuntimeEnvironment.getApplication())
        .grantPermissions(Manifest.permission.RECORD_AUDIO, Manifest.permission.POST_NOTIFICATIONS)
    private fun startIntent() = Intent().setAction(MusicCaptureService.START).putExtra("ip", "192.168.1.10")
    private fun consent() { MusicCaptureService.grant = MusicCaptureService.Grant(android.app.Activity.RESULT_OK, Intent("consent")) }
    @After fun clear() { MusicCaptureService.grant = null }

    @Test fun foregroundProjectionPrecedesCaptureAndConnectsAsMusic() {
        grantPermissions(); consent()
        val controller = Robolectric.buildService(TestService::class.java).create()
        val service = controller.get()
        service.fake.beforeConnect = { assertNotNull(shadowOf(service).lastForegroundNotification); assertEquals(1, service.capture!!.started) }
        assertEquals(Service.START_NOT_STICKY, service.onStartCommand(startIntent(), 0, 1))
        idle()
        assertEquals(listOf("192.168.1.10" to ChannelKind.MUSIC), service.fake.connects)
        assertNull("Consent is used once", MusicCaptureService.grant)
        assertTrue(MusicCaptureService.running)
        val notification = shadowOf(service).lastForegroundNotification
        assertEquals("หยุดส่งเพลง", notification.actions.single().title)
        assertEquals(MusicCaptureService.STOP, shadowOf(notification.actions.single().actionIntent).savedIntent.action)
        assertTrue(ShadowPowerManager.getLatestWakeLock().isHeld)
        val manager = service.getSystemService(NotificationManager::class.java)
        fun text() = shadowOf(manager).getNotification(MusicCaptureService.NOTIFICATION).extras.getCharSequence(Notification.EXTRA_TEXT).toString()
        assertEquals("กำลังส่งเพลงจากแอปอื่น • ปิดหน้าจอได้", text())
        service.fake.setMicMuted(true); idle()
        assertEquals("ปิดเสียงเพลงอยู่ • ยังเชื่อมต่อเครื่องหลัก", text())
        service.onStartCommand(Intent().setAction(MusicCaptureService.STOP), 0, 2)
        idle()
        assertEquals(1, service.fake.paused)
        assertTrue(shadowOf(service).isStoppedBySelf)
        val wake = ShadowPowerManager.getLatestWakeLock()
        controller.destroy()
        assertEquals(1, service.capture!!.stopped)
        assertFalse(wake.isHeld)
        assertFalse(MusicCaptureService.running)
    }

    private fun advance(ms: Long) = shadowOf(Looper.getMainLooper()).idleFor(java.time.Duration.ofMillis(ms))

    @Test fun liveMusicSilencesThePhoneOnlyWhileCaptureStaysAudible() {
        grantPermissions(); consent()
        val controller = Robolectric.buildService(TestService::class.java).create()
        val service = controller.get()
        service.onStartCommand(startIntent(), 0, 1)
        idle()
        assertEquals(SpeakerSilence.CHECKING, service.fake.state.value.speaker)
        assertEquals(9, service.volume.value)
        service.capture!!.level = 0.1f // Music plays and stays audible at volume 0.
        advance(SpeakerSilencer.BEFORE_MS + 200)
        assertEquals(0, service.volume.value)
        assertEquals(9, service.store.savedVolume)
        advance(SpeakerSilencer.SETTLE_MS + 300)
        assertEquals(SpeakerSilence.SILENCED, service.fake.state.value.speaker)
        // Stop from the notification: the volume comes back.
        service.onStartCommand(Intent().setAction(MusicCaptureService.STOP), 0, 2)
        idle()
        assertEquals(9, service.volume.value)
        assertEquals(-1, service.store.savedVolume)
        controller.destroy()
        assertEquals(9, service.volume.value)
    }

    @Test fun phoneThatMutesTheCaptureGetsItsVolumeBackAndAHint() {
        grantPermissions(); consent()
        val controller = Robolectric.buildService(TestService::class.java).create()
        val service = controller.get()
        service.onStartCommand(startIntent(), 0, 1)
        idle()
        service.capture!!.level = 0.1f
        advance(SpeakerSilencer.BEFORE_MS + 200)
        assertEquals(0, service.volume.value)
        service.capture!!.level = 0f // This phone captures after the volume.
        advance(SpeakerSilencer.SETTLE_MS + SpeakerSilencer.VERIFY_MS + 300)
        assertEquals(9, service.volume.value)
        assertEquals(SpeakerSilence.CAPTURE_MUTED, service.fake.state.value.speaker)
        assertEquals(SpeakerSilencer.Verdict.CAPTURE_MUTED, service.store.verdict)
        controller.destroy()
    }

    @Test fun destroyAndRevokedConsentRestoreTheVolume() {
        grantPermissions(); consent()
        val controller = Robolectric.buildService(TestService::class.java).create()
        val service = controller.get()
        service.store.verdict = SpeakerSilencer.Verdict.WORKS
        service.onStartCommand(startIntent(), 0, 1)
        idle()
        assertEquals(0, service.volume.value)
        // Android ends the projection (consent revoked from the status bar).
        service.capture!!.ended()
        idle()
        assertEquals(9, service.volume.value)
        controller.destroy()
        // A new service after a killed process restores a volume left at 0.
        val next = Robolectric.buildService(TestService::class.java)
        next.get().store.savedVolume = 6
        next.get().volume.value = 0
        next.create()
        assertEquals(6, next.get().volume.value)
        assertEquals(-1, next.get().store.savedVolume)
        next.destroy()
    }

    @Test fun withoutConsentNothingIsCaptured() {
        grantPermissions()
        val controller = Robolectric.buildService(TestService::class.java).create()
        val service = controller.get()
        service.onStartCommand(startIntent(), 0, 1)
        idle()
        assertEquals(0, service.opened)
        assertTrue(service.fake.connects.isEmpty())
        assertNull(shadowOf(service).lastForegroundNotification)
        assertTrue(shadowOf(service).isStoppedBySelf)
        controller.destroy()
    }

    @Test fun missingRecordPermissionNeverCaptures() {
        shadowOf(RuntimeEnvironment.getApplication()).denyPermissions(Manifest.permission.RECORD_AUDIO)
        consent()
        val controller = Robolectric.buildService(TestService::class.java).create()
        val service = controller.get()
        service.onStartCommand(startIntent(), 0, 1)
        idle()
        assertEquals(0, service.opened)
        assertTrue(shadowOf(service).isStoppedBySelf)
        controller.destroy()
    }

    @Test fun captureThatCannotOpenReportsFailure() {
        grantPermissions(); consent()
        val controller = Robolectric.buildService(TestService::class.java).create()
        val service = controller.get()
        service.capture = null
        service.onStartCommand(startIntent(), 0, 1)
        idle()
        assertEquals(listOf(CaptureIssue.FAILED), service.fake.ended)
        assertTrue(service.fake.connects.isEmpty())
        assertTrue(shadowOf(service).isStoppedBySelf)
        assertFalse(MusicCaptureService.running)
        controller.destroy()
    }

    @Test fun projectionStoppedBySystemEndsTheSession() {
        grantPermissions(); consent()
        val controller = Robolectric.buildService(TestService::class.java).create()
        val service = controller.get()
        service.onStartCommand(startIntent(), 0, 1)
        idle()
        val capture = service.capture!!
        capture.ended()
        idle()
        assertEquals(listOf(CaptureIssue.STOPPED), service.fake.ended)
        assertEquals(1, capture.stopped)
        assertTrue(shadowOf(service).isStoppedBySelf)
        controller.destroy()
        assertEquals("Stopped once", 1, capture.stopped)
    }

    @Test fun processRestartDoesNotCaptureAgain() {
        grantPermissions()
        val controller = Robolectric.buildService(TestService::class.java).create()
        val service = controller.get()
        assertEquals(Service.START_NOT_STICKY, service.onStartCommand(null, 0, 1))
        idle()
        assertEquals(0, service.opened)
        controller.destroy()
    }

    @Test
    @Config(sdk = [28])
    fun androidNineCannotCapturePlayback() {
        grantPermissions(); consent()
        assertFalse(MusicCaptureService.supported)
        val controller = Robolectric.buildService(TestService::class.java).create()
        val service = controller.get()
        service.onStartCommand(startIntent(), 0, 1)
        idle()
        assertEquals(0, service.opened)
        assertTrue(shadowOf(service).isStoppedBySelf)
        controller.destroy()
    }

    @Test fun manifestDeclaresMediaProjectionServiceAndPermission() {
        val app = RuntimeEnvironment.getApplication()
        val info = app.packageManager.getServiceInfo(ComponentName(app, MusicCaptureService::class.java), 0)
        assertEquals(ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION, info.foregroundServiceType and ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)
        assertFalse(info.exported)
        val requested = app.packageManager.getPackageInfo(app.packageName, PackageManager.GET_PERMISSIONS).requestedPermissions!!.toList()
        assertTrue(requested.contains(Manifest.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION))
        assertTrue(requested.contains(Manifest.permission.RECORD_AUDIO))
    }
}
