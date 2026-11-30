package com.karaokelink.service

import android.Manifest
import android.app.*
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.net.wifi.WifiManager
import android.os.*
import androidx.annotation.RequiresApi
import com.karaokelink.R
import com.karaokelink.data.SessionRuntime
import com.karaokelink.domain.*
import com.karaokelink.presentation.MainActivity
import kotlinx.coroutines.*

/**
 * Music & instruments sender (Android 10+): captures audio that other apps play on this phone
 * (AudioPlaybackCapture through a MediaProjection the user consented to in the Activity) and
 * feeds it to the native sender. Started by the repository like [MicrophoneService].
 */
open class MusicCaptureService : Service() {
    /** The audio source, replaceable in tests. */
    interface Capture {
        /** Starts capturing; [ended] runs on the main thread if the system stops the projection. */
        fun start(ended: () -> Unit): Boolean
        fun stop()
        /** RMS (0..1) of the latest ~100 ms of captured audio; drives [SpeakerSilencer]. */
        fun level(): Float = 0f
    }
    /** MediaProjection consent returned to the Activity; each grant is used once. */
    class Grant(val resultCode: Int, val data: Intent)
    companion object {
        const val START = "com.karaokelink.START_MUSIC"
        const val STOP = "com.karaokelink.STOP_MUSIC"
        const val CHANNEL = "live-music"
        const val NOTIFICATION = 43
        /** How often the speaker silencer reads the capture level. */
        const val SPEAKER_TICK_MS = 100L
        var running = false
            private set
        /** Main thread: set by the Activity right before connecting, consumed by the next start. */
        var grant: Grant? = null
        val supported: Boolean get() = Build.VERSION.SDK_INT >= 29
        fun start(context: Context, ip: String) {
            context.startForegroundService(Intent(context, MusicCaptureService::class.java).setAction(START).putExtra("ip", ip))
        }
        fun stop(context: Context) { context.stopService(Intent(context, MusicCaptureService::class.java)) }
    }
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private lateinit var repository: SessionRepository
    private var capture: Capture? = null
    private var updates: Job? = null
    private var lease: Job? = null
    private var cpu: PowerManager.WakeLock? = null
    private var wifi: WifiManager.WifiLock? = null
    private lateinit var speaker: SpeakerSilencer
    private lateinit var speakerStore: SpeakerSilencer.Store
    private var speakerTicker: Job? = null
    private var live = false
    // Held strongly: SharedPreferences keeps listeners in a weak map.
    private val settingListener = android.content.SharedPreferences.OnSharedPreferenceChangeListener { _, key ->
        if (key == SpeakerPreferences.ENABLED) speaker.settingChanged(SystemClock.elapsedRealtime())
    }
    protected open fun createRepository(): SessionRepository = SessionRuntime.get(this)
    protected open fun createVolume(): SpeakerSilencer.Volume = AndroidVolume(this)
    protected open fun createSpeakerStore(): SpeakerSilencer.Store = SpeakerPreferences(this)
    @RequiresApi(29)
    protected open fun createCapture(grant: Grant): Capture? = PlaybackCapture.open(this, grant.resultCode, grant.data)

    override fun attachBaseContext(newBase: Context) {
        super.attachBaseContext(com.karaokelink.presentation.AppLanguage.wrap(newBase))
    }
    override fun onCreate() {
        super.onCreate()
        repository = createRepository()
        val volume = createVolume()
        speakerStore = createSpeakerStore()
        // A previous music session that did not end cleanly (process killed) left the volume at 0.
        SpeakerSilencer.restoreAfterCrash(volume, speakerStore)
        speaker = SpeakerSilencer(volume, speakerStore) { repository.reportSpeaker(it) }
        (speakerStore as? SpeakerPreferences)?.preferences?.registerOnSharedPreferenceChangeListener(settingListener)
        getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel(CHANNEL, getString(R.string.music_notification_channel), NotificationManager.IMPORTANCE_LOW).apply {
                description = getString(R.string.music_notification_description)
            })
    }
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == STOP) {
            scope.launch { repository.pause(); stopSelf() }
            return START_NOT_STICKY
        }
        val ip = intent?.getStringExtra("ip")
        val consent = grant
        grant = null
        if (intent?.action != START || ip.isNullOrBlank() || !supported || repository.state.value.mode != Mode.MIC ||
            !repository.continuesInBackground || checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED ||
            (capture == null && consent == null)) {
            scope.launch { if (repository.state.value.mode == Mode.MIC) repository.pause(); stopSelf() }
            return START_NOT_STICKY
        }
        try {
            // Android 14+: the mediaProjection foreground service must run before the projection is created.
            val notification = notification(getString(R.string.notification_connecting))
            if (Build.VERSION.SDK_INT >= 30) startForeground(NOTIFICATION, notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
            else startForeground(NOTIFICATION, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)
            if (capture == null) {
                val opened = consent?.let { createCapture(it) }
                if (opened == null || !opened.start { onCaptureEnded(CaptureIssue.STOPPED) }) {
                    opened?.stop()
                    onCaptureEnded(CaptureIssue.FAILED)
                    return START_NOT_STICKY
                }
                capture = opened
            }
            running = true
            acquireNetworkLease()
            scope.launch { repository.connect(ip, ChannelKind.MUSIC) }
            updates?.cancel()
            updates = scope.launch {
                var previous = ""
                repository.state.collect { state ->
                    if (state.mode != Mode.MIC || !repository.continuesInBackground) { setLive(false); stopSelf(); return@collect }
                    setLive(state.peers > 0)
                    val message = if (state.peers > 0) getString(if (state.micMuted) R.string.music_notification_muted else R.string.music_notification_streaming)
                        else com.karaokelink.presentation.SessionPresenter.describe(this@MusicCaptureService, state, true).detail
                    if (message != previous) {
                        previous = message
                        getSystemService(NotificationManager::class.java).notify(NOTIFICATION, notification(message))
                    }
                }
            }
        } catch (_: SecurityException) {
            onCaptureEnded(CaptureIssue.FAILED)
        } catch (_: IllegalStateException) {
            onCaptureEnded(CaptureIssue.FAILED)
        }
        // Never resume capturing automatically after a process kill: consent is per session.
        return START_NOT_STICKY
    }
    /** Live: the silencer may mute this phone; not live: it restores the volume at once. */
    private fun setLive(value: Boolean) {
        if (live == value) return
        live = value
        speakerTicker?.cancel(); speakerTicker = null
        if (!value) { speaker.stop(); return }
        speaker.start(SystemClock.elapsedRealtime())
        speakerTicker = scope.launch {
            while (isActive) {
                delay(SPEAKER_TICK_MS)
                speaker.sample(capture?.level() ?: 0f, SystemClock.elapsedRealtime())
            }
        }
    }
    private fun onCaptureEnded(issue: CaptureIssue) {
        setLive(false)
        capture?.stop(); capture = null
        running = false
        scope.launch { repository.captureEnded(issue); stopSelf() }
    }
    private fun notification(message: String): Notification {
        val open = PendingIntent.getActivity(this, 4, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val stop = PendingIntent.getService(this, 5, Intent(this, MusicCaptureService::class.java).setAction(STOP), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        return Notification.Builder(this, CHANNEL).setSmallIcon(R.drawable.ic_music_notification)
            .setContentTitle(getString(R.string.music_notification_title)).setContentText(message)
            .setContentIntent(open).setOngoing(true).setOnlyAlertOnce(true)
            .setCategory(Notification.CATEGORY_SERVICE)
            .addAction(Notification.Action.Builder(null, getString(R.string.stop_music), stop).build()).build()
    }
    @Suppress("DEPRECATION")
    private fun acquireNetworkLease() {
        if (cpu == null) cpu = getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "KaraokeLink:live-music").apply { setReferenceCounted(false) }
        if (wifi == null) wifi = applicationContext.getSystemService(WifiManager::class.java)
            .createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "KaraokeLink:music-wifi").apply { setReferenceCounted(false); acquire() }
        if (lease == null) lease = scope.launch {
            while (isActive) { cpu?.acquire(60_000); delay(30_000) }
        }
    }
    override fun onBind(intent: Intent?): IBinder? = null
    override fun onDestroy() {
        running = false
        updates?.cancel(); lease?.cancel()
        setLive(false)
        speaker.stop()
        (speakerStore as? SpeakerPreferences)?.preferences?.unregisterOnSharedPreferenceChangeListener(settingListener)
        capture?.stop(); capture = null
        val state = repository.state.value
        // Only end the session this service fed (a switch to the microphone keeps its own).
        if (state.mode == Mode.MIC && state.kind == ChannelKind.MUSIC && repository.continuesInBackground) {
            scope.launch { repository.pause() }
        }
        cpu?.let { if (it.isHeld) it.release() }; cpu = null
        wifi?.let { if (it.isHeld) it.release() }; wifi = null
        stopForeground(STOP_FOREGROUND_REMOVE)
        scope.cancel()
        super.onDestroy()
    }
}
