package com.karaokelink.presentation

import android.Manifest
import android.app.Activity
import android.content.ClipData
import android.content.ActivityNotFoundException
import android.content.ClipboardManager
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.media.projection.MediaProjectionConfig
import android.media.projection.MediaProjectionManager
import android.net.ConnectivityManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.WindowManager
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.*
import androidx.core.content.FileProvider
import com.karaokelink.R
import com.karaokelink.core.network.ConnectQr
import com.karaokelink.core.network.DeviceName
import com.karaokelink.core.network.HotspotState
import com.karaokelink.core.network.LanTransport
import com.karaokelink.core.network.SenderWifi
import com.karaokelink.core.network.SystemHotspot
import com.karaokelink.data.AndroidSessionRepository
import com.karaokelink.data.SessionRuntime
import com.karaokelink.domain.*
import com.karaokelink.presentation.ui.KlTheme
import com.karaokelink.service.AndroidVolume
import com.karaokelink.service.MusicCaptureService
import com.karaokelink.service.SpeakerPreferences
import com.karaokelink.service.SpeakerSilencer
import com.karaokelink.update.UpdateRuntime
import com.karaokelink.update.Updater
import kotlinx.coroutines.*
import java.net.NetworkInterface
import java.util.Collections

/** Process-wide mixer/voice settings: survive Activity recreation like the session itself. Main thread only. */
internal object SessionSettings {
    var fx = MicEffects()
    var masterVolume = 1f
    var delayMs = 0
}

open class MainActivity : ComponentActivity(), AppActions {
    private val ui = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private lateinit var repository: SessionRepository
    private lateinit var updater: Updater
    /** Sent to "Install unknown apps"; install when the user comes back with it allowed. */
    private var installAfterPermission = false
    private val hotspot by lazy { SessionRuntime.hotspot(applicationContext) }
    private val audio by lazy { getSystemService(AudioManager::class.java) }
    protected val preferences by lazy { getSharedPreferences("karaokelink-ui", MODE_PRIVATE) }
    private var hotspotState by mutableStateOf(HotspotState())
    private var shareInternetOn by mutableStateOf(false)
    /** (interface name, IPv4) of this device and its station Wi-Fi interfaces, refreshed while the main device runs. */
    private var interfaces by mutableStateOf<List<Pair<String, String>>>(emptyList())
    private var stationWifi by mutableStateOf<Set<String>>(emptySet())
    private var networkWatch: Job? = null
    private var lowLatencyOn by mutableStateOf(true)
    private var transportMode by mutableStateOf(com.karaokelink.core.network.TransportMode.AUTO)
    private var musicQuality by mutableStateOf(com.karaokelink.core.network.MusicQuality.STANDARD)
    private var senderKind by mutableStateOf(ChannelKind.MIC)
    private var captureDenied by mutableStateOf(false)
    private val speakerSettings by lazy { SpeakerPreferences(applicationContext) }
    private var silencePhoneOn by mutableStateOf(true)
    private var fx by mutableStateOf(SessionSettings.fx)
    private var masterGain by mutableFloatStateOf(SessionSettings.masterVolume)
    private var delayMs by mutableIntStateOf(SessionSettings.delayMs)
    private var deviceChoice by mutableStateOf<DeviceChoice?>(null)
    private var firstMode: Mode? = null
    private var pendingSource: ChannelKind? = null
    /** Main device chosen while the audio-capture consent screen is open. */
    private var pendingCaptureIp: String? = null
    /** Sender: "Scan QR code" progress and the search for a scanned main device. */
    private var qrState by mutableStateOf<QrConnectState>(QrConnectState.Idle)
    private var qrSearch: Job? = null
    /** The camera scanner screen is open; [scannerResult] receives its one result. */
    private var scannerOpen by mutableStateOf(false)
    private var scannerResult: ((QrScan) -> Unit)? = null

    private val senderPermissions = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { result ->
        val kind = pendingSource ?: return@registerForActivityResult
        pendingSource = null
        if (result[Manifest.permission.RECORD_AUDIO] != false && hasPermission(Manifest.permission.RECORD_AUDIO)) chooseSource(kind)
        else toast(getString(if (kind == ChannelKind.MUSIC) R.string.music_permission else R.string.mic_permission))
    }
    private val hotspotPermissions = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { result ->
        if (result.values.any { it }) startHotspot() else toast(getString(R.string.hotspot_permission))
    }
    private val bluetoothPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) pickOutput(true)
    }
    private val cameraPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) startScanner()
        // Android stops showing the rationale once the user chose "Don't allow" for good: only Settings helps then.
        else onQrScan(QrScan.PermissionDenied(permanent = !shouldShowRequestPermissionRationale(Manifest.permission.CAMERA)))
    }
    private val captureConsent = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        onCaptureResult(result.resultCode, result.data)
    }

    protected open fun createRepository(): SessionRepository = SessionRuntime.get(applicationContext)
    protected open fun createUpdater(): Updater = UpdateRuntime.get(applicationContext)
    /** content:// URI the package installer reads the verified APK from (res/xml/update_paths.xml). */
    protected open fun updateUri(file: java.io.File): Uri = FileProvider.getUriForFile(this, "$packageName.updates", file)
    protected open fun automaticWelcome(): Boolean = !preferences.getBoolean("welcomeComplete", false)
    /** The main device's "Get started" card: only on a fresh install (people updating already know
     *  the app) until it is finished or skipped. */
    protected open fun automaticHostSetup(): Boolean {
        if (preferences.getBoolean("hostSetupDone", false)) return false
        val info = runCatching { packageManager.getPackageInfo(packageName, 0) }.getOrNull() ?: return false
        return info.firstInstallTime == info.lastUpdateTime
    }
    /** Shows Android's screen/audio sharing consent; tests replace it. */
    protected open fun requestCaptureConsent(intent: Intent) = captureConsent.launch(intent)
    /** "Scan QR code": opens [QrScanScreen] (CameraX + zxing, offline); tests replace it. */
    internal open fun createQrScanner(): QrScanner = QrScanner { _, onResult -> scannerResult = onResult; scannerOpen = true }
    /** (interface name, IPv4) of this device, for the main device's connect QR; tests replace it. */
    protected open fun networkAddresses(): List<Pair<String, String>> = runCatching {
        Collections.list(NetworkInterface.getNetworkInterfaces()).filter { it.isUp && !it.isLoopback }.flatMap { network ->
            Collections.list(network.inetAddresses).filterIsInstance<java.net.Inet4Address>().map { network.name to (it.hostAddress ?: "") }
        }
    }.getOrDefault(emptyList())
    /** Interface names of connected station Wi-Fi networks (a router, never this phone's hotspot); tests replace it. */
    @Suppress("DEPRECATION")
    protected open fun stationWifiInterfaces(): Set<String> = runCatching {
        val manager = getSystemService(ConnectivityManager::class.java)
        manager.allNetworks.filter { SenderWifi.directWifi(manager.getNetworkCapabilities(it)) }
            .mapNotNull { manager.getLinkProperties(it)?.interfaceName }.toSet()
    }.getOrDefault(emptySet())
    /** Re-reads the addresses: the connect QR, IP and system hotspot follow Wi-Fi/hotspot changes. */
    internal fun refreshNetwork() {
        val now = networkAddresses()
        if (now != interfaces) interfaces = now
        val station = stationWifiInterfaces()
        if (station != stationWifi) stationWifi = station
    }

    override fun attachBaseContext(newBase: android.content.Context) {
        super.attachBaseContext(AppLanguage.wrap(newBase))
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge(SystemBarStyle.dark(android.graphics.Color.TRANSPARENT), SystemBarStyle.dark(android.graphics.Color.TRANSPARENT))
        super.onCreate(savedInstanceState)
        firstMode = savedInstanceState?.getString("mode")?.let { runCatching { Mode.valueOf(it) }.getOrNull() }
        senderKind = savedInstanceState?.getString("senderKind")?.let { runCatching { ChannelKind.valueOf(it) }.getOrNull() } ?: ChannelKind.MIC
        pendingCaptureIp = savedInstanceState?.getString("pendingCaptureIp")
        captureDenied = savedInstanceState?.getBoolean("captureDenied") ?: false
        repository = createRepository()
        updater = createUpdater()
        installAfterPermission = savedInstanceState?.getBoolean("installAfterPermission") ?: false
        // A music session that did not end cleanly (process killed) may have left the media
        // volume at 0; a live one still owns it.
        if (!MusicCaptureService.running) SpeakerSilencer.restoreAfterCrash(AndroidVolume(applicationContext), speakerSettings)
        silencePhoneOn = speakerSettings.enabled
        lowLatencyOn = preferences.getBoolean("lowLatency", true)
        repository.lowLatency(lowLatencyOn)
        transportMode = com.karaokelink.core.network.TransportMode.parse(preferences.getString("transport", null))
        musicQuality = com.karaokelink.core.network.MusicQuality.parse(preferences.getString("musicQuality", null))
        repository.setTransport(transportMode, musicQuality)
        shareInternetOn = preferences.getBoolean("shareInternet", false)
        hotspotState = hotspot.state
        hotspot.onChanged = { hotspotState = hotspot.state; refreshNetwork() }
        refreshNetwork()
        val offerGuide = savedInstanceState == null && automaticWelcome()
        setContent {
            KlTheme {
                val session by repository.state.collectAsState()
                val update by updater.state.collectAsState()
                LaunchedEffect(session.mode) {
                    // The main device keeps the screen on; senders may turn it off.
                    if (session.mode == Mode.HOST) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                    else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                    refreshNetwork()
                }
                val ips = remember(session.mode, hotspotState, interfaces) { localIps() }
                val connectQr = remember(session.mode, interfaces) {
                    if (session.mode != Mode.HOST) null
                    else ConnectQr.qrHosts(interfaces).takeIf { it.isNotEmpty() }?.let { ConnectQr.payload(it) }
                }
                val systemHotspot = remember(session.mode, shareInternetOn, interfaces, stationWifi) {
                    if (session.mode != Mode.HOST || !shareInternetOn) emptyList() else SystemHotspot.addresses(interfaces, stationWifi)
                }
                KaraokeLinkApp(AppUiState(
                    session = session, background = repository.continuesInBackground, senderKind = senderKind,
                    hotspot = hotspotState, shareInternet = shareInternetOn, systemHotspot = systemHotspot, lowLatency = lowLatencyOn, transportMode = transportMode, musicQuality = musicQuality, masterVolume = masterGain, delayMs = delayMs, fx = fx,
                    captureDenied = captureDenied, silencePhone = silencePhoneOn, musicSupported = MusicCaptureService.supported,
                    androidRelease = Build.VERSION.RELEASE ?: "", deviceName = DeviceName.current(), localIps = ips,
                    deviceChoice = deviceChoice, update = update, connectQr = connectQr, sharedMusicFolder = Build.VERSION.SDK_INT >= 29, qr = qrState, scanning = scannerOpen
                ), this, offerGuide)
            }
        }
    }

    override fun onStart() {
        super.onStart()
        val mode = firstMode ?: repository.state.value.mode
        firstMode = null
        // Returning from a browser or another app resumes the role, not the start screen.
        if (!repository.continuesInBackground) ui.launch { repository.select(mode) }
        // At most every 12 hours, never while a session runs in the background.
        if (!repository.continuesInBackground) updater.autoCheck()
        // The user may turn the system hotspot on or off in Settings at any time.
        networkWatch?.cancel()
        networkWatch = ui.launch {
            while (isActive) {
                if (repository.state.value.mode == Mode.HOST) refreshNetwork()
                delay(2000)
            }
        }
    }

    override fun onResume() {
        super.onResume()
        if (installAfterPermission) {
            installAfterPermission = false
            if (packageManager.canRequestPackageInstalls()) installUpdate()
        }
    }

    // ---- AppActions ----
    override fun startMain() {
        val wired = audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS).firstOrNull { isWired(it) }
        ui.launch { repository.outputDevice(wired?.id ?: 0); repository.select(Mode.HOST) }
    }

    override fun chooseSource(kind: ChannelKind) {
        if (kind == ChannelKind.MUSIC && !MusicCaptureService.supported) return
        val needed = mutableListOf<String>()
        if (!hasPermission(Manifest.permission.RECORD_AUDIO)) needed += Manifest.permission.RECORD_AUDIO
        if (Build.VERSION.SDK_INT >= 33 && !hasPermission(Manifest.permission.POST_NOTIFICATIONS) &&
            !preferences.getBoolean("notificationAsked", false)) {
            preferences.edit().putBoolean("notificationAsked", true).apply()
            needed += Manifest.permission.POST_NOTIFICATIONS
        }
        if (needed.isNotEmpty() && pendingSource == null) {
            pendingSource = kind
            senderPermissions.launch(needed.toTypedArray())
            return
        }
        if (!hasPermission(Manifest.permission.RECORD_AUDIO)) return
        senderKind = kind
        captureDenied = false
        ui.launch { if (repository.state.value.mode != Mode.MIC) repository.select(Mode.MIC) }
    }

    override fun connect(ip: String) {
        stopQrSearch()
        val kind = senderKind
        captureDenied = false
        if (kind == ChannelKind.MIC || MusicCaptureService.running) {
            ui.launch { repository.connect(ip, kind) }
            return
        }
        if (!MusicCaptureService.supported) return
        // Consent is per session (Android 14 tokens are single use): ask on every new music connection.
        pendingCaptureIp = ip
        val manager = getSystemService(MediaProjectionManager::class.java)
        val intent = if (Build.VERSION.SDK_INT >= 34) manager.createScreenCaptureIntent(MediaProjectionConfig.createConfigForDefaultDisplay())
            else manager.createScreenCaptureIntent()
        requestCaptureConsent(intent)
    }

    /** Result of Android's sharing consent; a grant starts the music sender for the chosen main device. */
    internal fun onCaptureResult(resultCode: Int, data: Intent?) {
        val ip = pendingCaptureIp ?: return
        pendingCaptureIp = null
        if (resultCode != Activity.RESULT_OK || data == null) { captureDenied = true; return }
        MusicCaptureService.grant = MusicCaptureService.Grant(resultCode, data)
        ui.launch {
            if (repository.state.value.mode != Mode.MIC) repository.select(Mode.MIC)
            repository.connect(ip, ChannelKind.MUSIC)
        }
    }

    override fun searchAgain() { stopQrSearch(); ui.launch { repository.select(Mode.MIC) } }
    override fun disconnect() { ui.launch { repository.select(Mode.MIC) } }

    /** Camera access is asked for only here, when the user taps "Scan QR code". */
    override fun scanQr() {
        stopQrSearch()
        when {
            !packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY) -> onQrScan(QrScan.NoCamera)
            hasPermission(Manifest.permission.CAMERA) -> startScanner()
            else -> cameraPermission.launch(Manifest.permission.CAMERA)
        }
    }
    private fun startScanner() = createQrScanner().scan(this) { result -> onQrScan(result) }
    override fun finishScan(result: QrScan) {
        scannerOpen = false
        val report = scannerResult
        scannerResult = null
        report?.invoke(result)
    }
    override fun openAppSettings() {
        runCatching { startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))) }
    }
    override fun cancelQr() = stopQrSearch()
    private fun stopQrSearch() { qrSearch?.cancel(); qrSearch = null; qrState = QrConnectState.Idle }

    /** A scanned code: find which of its addresses answers, then connect like "Connect by IP". */
    internal fun onQrScan(result: QrScan) {
        stopQrSearch()
        if (repository.state.value.mode != Mode.MIC) return
        val text = when (result) {
            is QrScan.Code -> result.text
            QrScan.Cancelled -> return
            is QrScan.PermissionDenied -> { qrState = QrConnectState.Failed(if (result.permanent) QrError.CAMERA_BLOCKED else QrError.CAMERA_DENIED); return }
            QrScan.NoCamera -> { qrState = QrConnectState.Failed(QrError.NO_CAMERA); return }
            QrScan.Failed -> { qrState = QrConnectState.Failed(QrError.FAILED); return }
        }
        val target = ConnectQr.parse(text)?.takeIf { it.controlPort == LanTransport.CONTROL }
        if (target == null) { qrState = QrConnectState.Failed(QrError.INVALID); return }
        qrState = QrConnectState.Searching(target.hosts)
        qrSearch = ui.launch {
            val host = findScannedHost(repository, target.hosts)
            qrSearch = null
            if (host == null) qrState = QrConnectState.Failed(QrError.NOT_FOUND, target.hosts)
            else { qrState = QrConnectState.Idle; connect(host) }
        }
    }
    override fun toggleMute() { repository.setMicMuted(!repository.state.value.micMuted) }
    override fun setOwnChannel(gain: Float?, bass: Float?, treble: Float?, reverb: Float?, echo: Float?) =
        repository.setOwnChannel(gain, bass, treble, reverb, echo)
    override fun setSilencePhone(enabled: Boolean) {
        // The music service listens to this preference and applies it to the live session.
        silencePhoneOn = enabled
        speakerSettings.choose(enabled)
    }
    override fun goHome() { stopQrSearch(); if (scannerOpen) finishScan(QrScan.Cancelled); ui.launch { repository.select(Mode.HOME) } }
    override fun effects(value: MicEffects) { fx = value; SessionSettings.fx = value; repository.effects(value) }

    override fun pickInput() {
        val devices = audio.getDevices(AudioManager.GET_DEVICES_INPUTS).filter { it.type != AudioDeviceInfo.TYPE_TELEPHONY }
        deviceChoice = DeviceChoice(false, listOf(AudioChoice(0, getString(R.string.automatic_audio))) +
            devices.map { AudioChoice(it.id, it.productName.toString()) })
    }
    override fun pickOutput(bluetooth: Boolean) {
        if (bluetooth && Build.VERSION.SDK_INT >= 31 && !hasPermission(Manifest.permission.BLUETOOTH_CONNECT)) {
            bluetoothPermission.launch(Manifest.permission.BLUETOOTH_CONNECT); return
        }
        val devices = audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS).filter { if (bluetooth) isBluetooth(it) else isWired(it) }
        if (devices.isEmpty()) { toast(getString(R.string.no_devices)); return }
        deviceChoice = DeviceChoice(true, devices.map { AudioChoice(it.id, it.productName.toString()) })
    }
    override fun selectDevice(choice: DeviceChoice, id: Int) {
        deviceChoice = null
        if (choice.output) ui.launch { repository.outputDevice(id) }
        else { repository.inputDevice(id); toast(getString(R.string.input_selected)) }
    }
    override fun dismissDeviceChoice() { deviceChoice = null }

    override fun setChannelGain(id: Int, gain: Float) = repository.setChannelGain(id, gain)
    override fun setChannelMuted(id: Int, muted: Boolean) = repository.setChannelMuted(id, muted)
    override fun setChannelEq(id: Int, bass: Float, treble: Float) = repository.setChannelEq(id, bass, treble)
    override fun setChannelReverb(id: Int, send: Float) = repository.setChannelReverb(id, send)
    override fun setChannelEcho(id: Int, send: Float) = repository.setChannelEcho(id, send)
    override fun setChannelDuck(id: Int, enabled: Boolean) = repository.setChannelDuck(id, enabled)
    override fun setChannelTalkover(id: Int, enabled: Boolean) = repository.setChannelTalkover(id, enabled)
    override fun setChannelVocalRemoval(id: Int, enabled: Boolean) = repository.setChannelVocalRemoval(id, enabled)
    override fun setChannelPitch(id: Int, semitones: Int) = repository.setChannelPitch(id, semitones)
    override fun setChannelBufferMode(id: Int, mode: BufferMode) = repository.setChannelBufferMode(id, mode)
    override fun setChannelPopFilter(id: Int, enabled: Boolean) = repository.setChannelPopFilter(id, enabled)
    override fun setChannelFeedback(id: Int, enabled: Boolean) = repository.setChannelFeedback(id, enabled)
    override fun setChannelAutoLevel(id: Int, mode: AutoLevel) = repository.setChannelAutoLevel(id, mode)
    override fun setChannelName(id: Int, name: String?) = repository.setChannelName(id, name)
    override fun resetChannel(id: Int) = repository.resetChannel(id)
    override fun forgetDevice(deviceId: String) = repository.forgetDevice(deviceId)
    override fun rememberedDevices(): List<RememberedDevice> = repository.rememberedDevices()
    override fun disconnectChannel(id: Int, seconds: Int) = repository.disconnectChannel(id, seconds)
    override fun allowBack(cooldownId: Int) = repository.allowBack(cooldownId)
    override fun setDeviceBanned(deviceId: String, banned: Boolean) = repository.setDeviceBanned(deviceId, banned)
    override fun measureLatency(id: Int) = repository.measureLatency(id)
    override fun cancelLatency() = repository.cancelLatency()
    override fun startRecording() = repository.startRecording()
    override fun stopRecording() = repository.stopRecording()
    override fun setSenderName(name: String?) = repository.setSenderName(name)
    override fun setMasterVolume(value: Float) {
        masterGain = value; SessionSettings.masterVolume = value; repository.hostMix(value, delayMs)
    }
    override fun setDelay(ms: Int) {
        delayMs = ms; SessionSettings.delayMs = ms; repository.hostMix(masterGain, ms)
    }
    override fun setLowLatency(enabled: Boolean) {
        lowLatencyOn = enabled
        preferences.edit().putBoolean("lowLatency", enabled).apply()
        repository.lowLatency(enabled)
    }
    override fun setTransport(mode: com.karaokelink.core.network.TransportMode, quality: com.karaokelink.core.network.MusicQuality) {
        transportMode = mode; musicQuality = quality
        preferences.edit().putString("transport", mode.key).putString("musicQuality", quality.key).apply()
        repository.setTransport(mode, quality)
    }
    override fun restartReceiver() { ui.launch { repository.select(Mode.HOST) } }

    override fun toggleHotspot() { if (hotspot.state.ssid != null) hotspot.stop() else startHotspot() }
    override fun setShareInternet(enabled: Boolean) {
        shareInternetOn = enabled
        preferences.edit().putBoolean("shareInternet", enabled).apply()
        // The app's own hotspot holds the Wi-Fi radio the system hotspot needs. The user's system
        // hotspot is never touched (only they can turn it off).
        if (enabled && (hotspot.state.ssid != null || hotspot.state.starting)) hotspot.stop()
        refreshNetwork()
    }
    private fun startHotspot() {
        if (repository.state.value.mode != Mode.HOST || shareInternetOn) return
        val permission = if (Build.VERSION.SDK_INT >= 33) Manifest.permission.NEARBY_WIFI_DEVICES else Manifest.permission.ACCESS_FINE_LOCATION
        if (!hasPermission(permission)) {
            hotspotPermissions.launch(if (Build.VERSION.SDK_INT >= 33) arrayOf(permission)
                else arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
        } else hotspot.start()
    }
    override fun openHotspotSettings() {
        // TETHER_SETTINGS is not a public constant and some OEMs lack or protect it.
        val pages = listOf(Intent("android.settings.TETHER_SETTINGS"), Intent(Settings.ACTION_WIRELESS_SETTINGS), Intent(Settings.ACTION_SETTINGS))
        if (pages.none { page -> runCatching { startActivity(page) }.isSuccess }) toast(getString(R.string.wifi_settings))
    }
    override fun copyIp(ip: String) {
        getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("Host IP", ip))
        toast(getString(R.string.ip_copied))
    }
    override fun openLink(url: String) = AppInfo.open(this, url)
    override fun selectLanguage(tag: String) = AppLanguage.select(this, tag)
    override fun guideCompleted() { preferences.edit().putBoolean("welcomeComplete", true).apply() }
    override fun hostSetupPending() = automaticHostSetup()
    override fun hostSetupDone() { preferences.edit().putBoolean("hostSetupDone", true).apply() }
    override fun checkUpdate() = updater.check()
    override fun downloadUpdate() = updater.download()
    override fun cancelUpdate() = updater.cancel()
    override fun retryUpdate() = updater.retry()

    /** Hands the verified APK to Android's package installer, asking for "Install unknown apps" first if needed. */
    override fun installUpdate() {
        // Installing replaces the running app: never while a session is live.
        if (repository.continuesInBackground) return
        val file = updater.readyFile() ?: return
        if (!packageManager.canRequestPackageInstalls()) {
            installAfterPermission = true
            updater.permissionNeeded()
            runCatching { startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName"))) }
                .onFailure { installAfterPermission = false; toast(getString(R.string.update_error_installer)) }
            return
        }
        val uri = updateUri(file)
        val intent = Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        try { startActivity(intent) } catch (_: ActivityNotFoundException) { toast(getString(R.string.update_error_installer)) }
    }

    // ---- helpers ----
    private fun hasPermission(permission: String) = checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED
    private fun isWired(d: AudioDeviceInfo) = d.type in listOf(AudioDeviceInfo.TYPE_WIRED_HEADPHONES,
        AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_USB_DEVICE, AudioDeviceInfo.TYPE_USB_HEADSET)
    private fun isBluetooth(d: AudioDeviceInfo) = d.type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP ||
        (Build.VERSION.SDK_INT >= 31 && d.type in listOf(AudioDeviceInfo.TYPE_BLE_HEADSET, AudioDeviceInfo.TYPE_BLE_SPEAKER))
    private fun localIps(): String = runCatching {
        Collections.list(NetworkInterface.getNetworkInterfaces()).flatMap { Collections.list(it.inetAddresses) }
            .filter { !it.isLoopbackAddress && it is java.net.Inet4Address }.joinToString { it.hostAddress ?: "" }
    }.getOrDefault("").ifBlank { getString(R.string.wifi_settings) }
    private fun toast(message: String) = Toast.makeText(this, message, Toast.LENGTH_LONG).show()

    override fun onSaveInstanceState(outState: Bundle) {
        outState.putString("mode", repository.state.value.mode.name)
        outState.putString("senderKind", senderKind.name)
        pendingCaptureIp?.let { outState.putString("pendingCaptureIp", it) }
        outState.putBoolean("captureDenied", captureDenied)
        outState.putBoolean("installAfterPermission", installAfterPermission)
        super.onSaveInstanceState(outState)
    }
    override fun onStop() {
        networkWatch?.cancel(); networkWatch = null
        // Active main-device and sender sessions are owned by their foreground services.
        if (!repository.continuesInBackground && !isChangingConfigurations) ui.launch { repository.pause() }
        super.onStop()
    }
    override fun onDestroy() {
        val repository = repository
        if (repository is AndroidSessionRepository) SessionRuntime.release(repository)
        else if (!repository.continuesInBackground) repository.destroy()
        hotspot.onChanged = {}
        if (!repository.continuesInBackground) hotspot.stop()
        ui.cancel(); super.onDestroy()
    }
}
