package com.karaokelink.presentation

import com.karaokelink.core.network.HotspotState
import com.karaokelink.domain.AutoLevel
import com.karaokelink.domain.BufferMode
import com.karaokelink.domain.ChannelKind
import com.karaokelink.domain.MicEffects
import com.karaokelink.domain.RememberedDevice
import com.karaokelink.domain.SessionState
import com.karaokelink.update.UpdateState

/** An audio device the user can pick (input for a microphone, output for the main device). */
data class AudioChoice(val id: Int, val name: String)
/** A pending device picker; [output] picks the main device's speaker, otherwise the mic input. */
data class DeviceChoice(val output: Boolean, val options: List<AudioChoice>)

/** Everything the screens render, produced by [MainActivity] from the repository and settings. */
internal data class AppUiState(
    val session: SessionState,
    /** A foreground service owns the session (live sender or main device). */
    val background: Boolean = false,
    /** Source picked on the sender screen; the live source comes from [SessionState.kind]. */
    val senderKind: ChannelKind = ChannelKind.MIC,
    val hotspot: HotspotState = HotspotState(),
    /** Main device setting "Share internet" (remembered, default off): use the system hotspot
     *  instead of the app's own local-only one ([hotspot]). */
    val shareInternet: Boolean = false,
    /** Main device, [shareInternet] on: this phone's addresses on the detected system hotspot,
     *  best first (core/network/SystemHotspot); empty while none is detected. */
    val systemHotspot: List<String> = emptyList(),
    val lowLatency: Boolean = true,
    /** Main device (0.8.3): audio transport and the Opus quality of music. */
    val transportMode: com.karaokelink.core.network.TransportMode = com.karaokelink.core.network.TransportMode.AUTO,
    val musicQuality: com.karaokelink.core.network.MusicQuality = com.karaokelink.core.network.MusicQuality.STANDARD,
    val masterVolume: Float = 1f,
    val delayMs: Int = 0,
    val fx: MicEffects = MicEffects(),
    /** The user declined the MediaProjection (audio capture) consent for the last connect. */
    val captureDenied: Boolean = false,
    /** Music sender setting: keep this phone's own speaker at volume 0 while sending. */
    val silencePhone: Boolean = true,
    val musicSupported: Boolean = true,
    val androidRelease: String = "",
    val deviceName: String = "",
    val localIps: String = "",
    val deviceChoice: DeviceChoice? = null,
    /** Main device: QR text senders scan to connect (core/network/ConnectQr); null without a LAN address. */
    val connectQr: String? = null,
    /** Main device: recordings go to the shared Music/KaraokeLink folder (Android 10+); false on
     *  Android 9, where they are kept in the app's own Music folder (docs/MIXER.md "Recording"). */
    val sharedMusicFolder: Boolean = true,
    /** Sender: "Scan QR code" progress. */
    val qr: QrConnectState = QrConnectState.Idle,
    /** Sender: the camera QR scanner is open (full screen). */
    val scanning: Boolean = false,
    /** In-app APK update (shown on the start screen and in About only). */
    val update: UpdateState = UpdateState.Idle
) {
    /** The source this sender screen is about: the live one while a session exists. */
    val activeKind: ChannelKind get() =
        if (background || session.peers > 0 || session.captureIssue != null) session.kind else senderKind
}

/** User intents from the screens; implemented by [MainActivity]. */
internal interface AppActions {
    fun startMain()
    fun chooseSource(kind: ChannelKind)
    fun connect(ip: String)
    fun searchAgain()
    /** Sender: scan a main device's QR code (or a PC's web-mic QR) and connect to it. */
    fun scanQr()
    fun cancelQr()
    /** The scanner screen closed with [result]. */
    fun finishScan(result: QrScan)
    /** Android's settings page for this app (camera access turned off for good). */
    fun openAppSettings()
    fun disconnect()
    fun toggleMute()
    /** Sender: this phone's channel on the main device (null = unchanged). */
    fun setOwnChannel(gain: Float? = null, bass: Float? = null, treble: Float? = null, reverb: Float? = null, echo: Float? = null)
    fun setSilencePhone(enabled: Boolean)
    fun goHome()
    fun effects(value: MicEffects)
    fun pickInput()
    fun pickOutput(bluetooth: Boolean)
    fun selectDevice(choice: DeviceChoice, id: Int)
    fun dismissDeviceChoice()
    fun setChannelGain(id: Int, gain: Float)
    fun setChannelMuted(id: Int, muted: Boolean)
    fun setChannelEq(id: Int, bass: Float, treble: Float)
    fun setChannelReverb(id: Int, send: Float)
    fun setChannelEcho(id: Int, send: Float)
    fun setChannelDuck(id: Int, enabled: Boolean)
    /** Microphones (0.8.8): the MC's microphone lowers every music channel while it talks. */
    fun setChannelTalkover(id: Int, enabled: Boolean)
    fun setChannelVocalRemoval(id: Int, enabled: Boolean)
    /** Music channels: key change in semitones (-6..6). */
    fun setChannelPitch(id: Int, semitones: Int)
    fun setChannelBufferMode(id: Int, mode: BufferMode)
    /** Microphones: pop & wind filter on/off. */
    fun setChannelPopFilter(id: Int, enabled: Boolean)
    /** Microphones: feedback suppression on/off. */
    fun setChannelFeedback(id: Int, enabled: Boolean)
    /** Microphones: auto level off / light / medium. */
    fun setChannelAutoLevel(id: Int, mode: AutoLevel)
    /** null restores the sender's own name. */
    fun setChannelName(id: Int, name: String?)
    fun resetChannel(id: Int)
    fun forgetDevice(deviceId: String)
    fun rememberedDevices(): List<RememberedDevice>
    /** Main device: remove channel [id] now; [seconds] > 0 refuses its device that long (0: may rejoin). */
    fun disconnectChannel(id: Int, seconds: Int)
    /** Main device: end a cooldown early ("Allow back now"). */
    fun allowBack(cooldownId: Int)
    /** Main device: ban or unban a sender device (remembered). */
    fun setDeviceBanned(deviceId: String, banned: Boolean)
    fun measureLatency(id: Int)
    /** Stops the running latency measurement (preparation or test sounds). */
    fun cancelLatency()
    /** Main device: record the final mix ([SessionState.recording]). */
    fun startRecording()
    fun stopRecording()
    /** Sender role: the name shown on main devices; null restores the phone's name. */
    fun setSenderName(name: String?)
    fun setMasterVolume(value: Float)
    fun setDelay(ms: Int)
    fun setLowLatency(enabled: Boolean)
    fun setTransport(mode: com.karaokelink.core.network.TransportMode, quality: com.karaokelink.core.network.MusicQuality)
    fun restartReceiver()
    fun toggleHotspot()
    /** Main device: "Share internet" for the main device's Wi-Fi (see [AppUiState.shareInternet]). */
    fun setShareInternet(enabled: Boolean)
    fun openHotspotSettings()
    fun copyIp(ip: String)
    fun openLink(url: String)
    fun selectLanguage(tag: String)
    fun guideCompleted()
    /** Main device (0.8.1): the "Get started" card is still to show (a fresh install, not finished or skipped). */
    fun hostSetupPending(): Boolean
    /** Finished (the first phone connected) or skipped: never shown again. */
    fun hostSetupDone()
    fun checkUpdate()
    fun downloadUpdate()
    fun cancelUpdate()
    fun retryUpdate()
    fun installUpdate()
}
