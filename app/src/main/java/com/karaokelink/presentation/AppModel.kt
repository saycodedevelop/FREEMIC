package com.karaokelink.presentation

import com.karaokelink.core.network.HotspotState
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
    val lowLatency: Boolean = true,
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
    fun disconnect()
    fun toggleMute()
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
    fun setChannelVocalRemoval(id: Int, enabled: Boolean)
    /** null restores the sender's own name. */
    fun setChannelName(id: Int, name: String?)
    fun resetChannel(id: Int)
    fun forgetDevice(deviceId: String)
    fun rememberedDevices(): List<RememberedDevice>
    fun measureLatency(id: Int)
    /** Sender role: the name shown on main devices; null restores the phone's name. */
    fun setSenderName(name: String?)
    fun setMasterVolume(value: Float)
    fun setDelay(ms: Int)
    fun setLowLatency(enabled: Boolean)
    fun restartReceiver()
    fun toggleHotspot()
    fun openHotspotSettings()
    fun copyIp(ip: String)
    fun openLink(url: String)
    fun selectLanguage(tag: String)
    fun guideCompleted()
    fun checkUpdate()
    fun downloadUpdate()
    fun cancelUpdate()
    fun retryUpdate()
    fun installUpdate()
}
