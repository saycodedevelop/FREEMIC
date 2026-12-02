package com.karaokelink.presentation

import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Looper
import android.view.View
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.text.TextLayoutResult
import com.karaokelink.domain.*
import com.karaokelink.update.FakeHttp
import com.karaokelink.update.FakeVerifier
import com.karaokelink.update.Updater
import com.karaokelink.update.testUpdater
import java.io.File
import kotlinx.coroutines.flow.MutableStateFlow
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.robolectric.Shadows.shadowOf

/** In-memory repository recording every call the UI makes. */
class FakeRepository : SessionRepository {
    override val state = MutableStateFlow(SessionState())
    var pauses = 0
    var background = false
    var selections = 0
    var destructions = 0
    var fast = true
    var mutes = 0
    var mix: Pair<Float, Int>? = null
    val connects = mutableListOf<Pair<String, ChannelKind>>()
    val gains = mutableListOf<Pair<Int, Float>>()
    val channelMutes = mutableListOf<Pair<Int, Boolean>>()
    val outputs = mutableListOf<Int>()
    override val continuesInBackground: Boolean get() = background
    override fun setMicMuted(muted: Boolean) { if (state.value.mode == Mode.MIC) { mutes++; state.value = state.value.copy(micMuted = muted, micMutedByHost = false) } }
    val ownChannel = mutableListOf<List<Float?>>()
    val ownEchoes = mutableListOf<Float>()
    /** Every request with all five values (null = unchanged). */
    val ownRequests = mutableListOf<List<Float?>>()
    override fun setOwnChannel(gain: Float?, bass: Float?, treble: Float?, reverb: Float?, echo: Float?) {
        ownRequests += listOf(gain, bass, treble, reverb, echo)
        if (echo != null) ownEchoes += echo else ownChannel += listOf(gain, bass, treble, reverb)
        state.value.ownChannel?.let { mix -> state.value = state.value.copy(ownChannel = mix.copy(gain = gain ?: mix.gain,
            bass = bass ?: mix.bass, treble = treble ?: mix.treble, reverb = reverb ?: mix.reverb, echo = echo ?: mix.echo)) }
    }
    override fun lowLatency(enabled: Boolean) { fast = enabled }
    override suspend fun select(mode: Mode) { selections++; background = mode == Mode.HOST; state.value = SessionState(mode = mode, status = "พร้อม") }
    override suspend fun connect(ip: String) = connect(ip, ChannelKind.MIC)
    override suspend fun connect(ip: String, kind: ChannelKind) { connects += ip to kind; state.value = state.value.copy(kind = kind) }
    val probes = mutableListOf<List<String>>()
    /** Main devices on the simulated LAN (ip to name): a probe of one of them lists it in hosts. */
    var answering = mapOf<String, String>()
    override suspend fun probeHosts(ips: List<String>) {
        probes += ips
        val found = ips.filter { it in answering }
        if (found.isNotEmpty()) state.value = state.value.copy(hosts = state.value.hosts.filterNot { it.ip in found } + found.map { Host(it, answering.getValue(it), 0) })
    }
    override fun setChannelGain(id: Int, gain: Float) {
        gains += id to gain
        state.value = state.value.copy(channels = state.value.channels.map { if (it.id == id) it.copy(gain = gain) else it })
    }
    override fun setChannelMuted(id: Int, muted: Boolean) {
        channelMutes += id to muted
        state.value = state.value.copy(channels = state.value.channels.map { if (it.id == id) it.copy(muted = muted, mutedBySender = false) else it })
    }
    val eqs = mutableListOf<Triple<Int, Float, Float>>()
    val reverbs = mutableListOf<Pair<Int, Float>>()
    val echoes = mutableListOf<Pair<Int, Float>>()
    val ducks = mutableListOf<Pair<Int, Boolean>>()
    override fun setChannelDuck(id: Int, enabled: Boolean) { ducks += id to enabled; channel(id) { it.copy(duck = enabled) } }
    val talkovers = mutableListOf<Pair<Int, Boolean>>()
    override fun setChannelTalkover(id: Int, enabled: Boolean) { talkovers += id to enabled; channel(id) { it.copy(talkover = enabled) } }
    override fun setChannelEcho(id: Int, send: Float) { echoes += id to send; channel(id) { it.copy(echo = send) } }
    val vocalRemovals = mutableListOf<Pair<Int, Boolean>>()
    val names = mutableListOf<Pair<Int, String?>>()
    val resets = mutableListOf<Int>()
    val forgotten = mutableListOf<String>()
    val latencyRequests = mutableListOf<Int>()
    val senderNames = mutableListOf<String?>()
    var remembered = listOf<RememberedDevice>()
    private fun channel(id: Int, change: (Channel) -> Channel) {
        state.value = state.value.copy(channels = state.value.channels.map { if (it.id == id) change(it) else it })
    }
    override fun setChannelEq(id: Int, bass: Float, treble: Float) { eqs += Triple(id, bass, treble); channel(id) { it.copy(bass = bass, treble = treble) } }
    override fun setChannelReverb(id: Int, send: Float) { reverbs += id to send; channel(id) { it.copy(reverb = send) } }
    override fun setChannelVocalRemoval(id: Int, enabled: Boolean) {
        vocalRemovals += id to enabled; channel(id) { if (it.stereo) it.copy(vocalRemoval = enabled) else it }
    }
    val pitches = mutableListOf<Pair<Int, Int>>()
    override fun setChannelPitch(id: Int, semitones: Int) {
        pitches += id to semitones; channel(id) { if (it.kind == ChannelKind.MUSIC) it.copy(pitch = semitones.coerceIn(-6, 6)) else it }
    }
    val bufferModes = mutableListOf<Pair<Int, BufferMode>>()
    override fun setChannelBufferMode(id: Int, mode: BufferMode) { bufferModes += id to mode; channel(id) { it.copy(bufferMode = mode) } }
    val popFilters = mutableListOf<Pair<Int, Boolean>>()
    override fun setChannelPopFilter(id: Int, enabled: Boolean) {
        popFilters += id to enabled; channel(id) { if (it.kind == ChannelKind.MIC) it.copy(popFilter = enabled) else it }
    }
    val feedbacks = mutableListOf<Pair<Int, Boolean>>()
    override fun setChannelFeedback(id: Int, enabled: Boolean) {
        feedbacks += id to enabled
        channel(id) { if (it.kind == ChannelKind.MIC) it.copy(feedback = enabled, feedbackActive = if (enabled) it.feedbackActive else 0) else it }
    }
    val autoLevels = mutableListOf<Pair<Int, AutoLevel>>()
    override fun setChannelAutoLevel(id: Int, mode: AutoLevel) {
        autoLevels += id to mode; channel(id) { if (it.kind == ChannelKind.MIC) it.copy(autoLevel = mode) else it }
    }
    var recordingStarts = 0
    var recordingStops = 0
    /** File name the next take gets. */
    var nextRecording = "KaraokeLink-20261201-203000.m4a"
    override fun startRecording() {
        recordingStarts++
        if (state.value.mode != Mode.HOST || state.value.recording.state == RecordingState.RECORDING) return
        state.value = state.value.copy(recording = Recording(RecordingState.RECORDING, nextRecording, 0))
    }
    override fun stopRecording() {
        recordingStops++
        val take = state.value.recording
        if (take.state == RecordingState.RECORDING) state.value = state.value.copy(recording = take.copy(state = RecordingState.IDLE))
    }
    override fun setChannelName(id: Int, name: String?) {
        names += id to name
        channel(id) { if (name.isNullOrBlank()) it.copy(name = "", customName = false) else it.copy(name = name.trim(), customName = true) }
    }
    override fun resetChannel(id: Int) {
        resets += id
        channel(id) { it.copy(gain = 1f, bass = 0f, treble = 0f, reverb = 0f, vocalRemoval = false, pitch = 0, bufferMode = BufferMode.AUTO, popFilter = it.kind == ChannelKind.MIC,
            feedback = it.kind == ChannelKind.MIC, autoLevel = if (it.kind == ChannelKind.MIC) AutoLevel.LIGHT else AutoLevel.OFF,
            name = "", customName = false) }
    }
    override fun forgetDevice(deviceId: String) { forgotten += deviceId; remembered = remembered.filterNot { it.deviceId == deviceId } }
    override fun rememberedDevices() = remembered
    val disconnects = mutableListOf<Pair<Int, Int>>()
    override fun disconnectChannel(id: Int, seconds: Int) {
        disconnects += id to seconds
        val channel = state.value.channels.find { it.id == id } ?: return
        state.value = state.value.copy(channels = state.value.channels - channel, cooldowns = if (seconds == 0) state.value.cooldowns
            else state.value.cooldowns + Cooldown(disconnects.size, channel.name, channel.deviceId, channel.address, channel.kind, seconds))
    }
    val allowed = mutableListOf<Int>()
    override fun allowBack(cooldownId: Int) { allowed += cooldownId; state.value = state.value.copy(cooldowns = state.value.cooldowns.filterNot { it.id == cooldownId }) }
    val bans = mutableListOf<Pair<String, Boolean>>()
    override fun setDeviceBanned(deviceId: String, banned: Boolean) {
        bans += deviceId to banned
        remembered = remembered.map { if (it.deviceId == deviceId) it.copy(banned = banned) else it }
        state.value = state.value.copy(channels = state.value.channels.map { if (it.deviceId == deviceId) it.copy(banned = banned) else it })
    }
    override fun measureLatency(id: Int) { latencyRequests += id; state.value = state.value.copy(latency = LatencyMeasurement(id, LatencyState.PREPARING, countdown = 5)) }
    var latencyCancels = 0
    override fun cancelLatency() { latencyCancels++; state.value = state.value.copy(latency = null) }
    override fun setSenderName(name: String?) { senderNames += name; state.value = state.value.copy(senderName = name?.trim()?.ifEmpty { null } ?: "Pixel 8") }
    override fun effects(value: MicEffects) {}
    override fun hostMix(gain: Float, delayMs: Int) { mix = gain to delayMs }
    override fun inputDevice(id: Int) {}
    override suspend fun outputDevice(id: Int) { outputs += id }
    override suspend fun close() { state.value = SessionState() }
    override suspend fun pause() { pauses++; state.value = state.value.copy(peers = 0) }
    override fun destroy() { destructions++ }
}

/** MainActivity with a fake repository, no automatic guide and a recorded capture consent. */
open class TestActivity : MainActivity() {
    open val fake: FakeRepository by lazy { FakeRepository() }
    var consentRequests = 0
    override fun createRepository(): SessionRepository = fake
    override fun automaticWelcome() = false
    /** The main device's "Get started" card: off unless a test turns it on. */
    var hostSetup = false
    override fun automaticHostSetup() = hostSetup && !preferences.getBoolean("hostSetupDone", false)
    override fun requestCaptureConsent(intent: Intent) { consentRequests++ }
    /** Fake "Scan QR code": every scan returns [nextScan]. */
    var scans = 0
    var nextScan: QrScan = QrScan.Cancelled
    /** true: the app's own camera scanner screen (for previews); otherwise every scan returns [nextScan]. */
    var realScanner = false
    override fun createQrScanner() = if (realScanner) super.createQrScanner() else QrScanner { _, onResult -> scans++; onResult(nextScan) }
    /** This device's interfaces: cellular, the router Wi-Fi (station wlan0) and a hotspot (ap0). */
    var addresses = listOf("rmnet_data0" to "10.71.3.9", "wlan0" to "192.168.1.20", "ap0" to "192.168.43.1")
    var stationInterfaces = setOf("wlan0")
    override fun networkAddresses() = addresses
    override fun stationWifiInterfaces() = stationInterfaces
    /** GitHub is offline unless a test scripts a release; the updater never touches the network. */
    val updateHttp by lazy { FakeHttp(null) }
    val updateVerifier by lazy { FakeVerifier() }
    val updates: Updater by lazy { testUpdater(updateHttp, File(cacheDir, "updates"), updateVerifier, current = AppInfo.version(this)) }
    override fun createUpdater(): Updater = updates
    // FileProvider matches roots with '/', so it cannot map Windows paths; Linux CI uses the real provider.
    override fun updateUri(file: File): android.net.Uri = if (File.separatorChar == '/') super.updateUri(file)
        else android.net.Uri.parse("content://$packageName.updates/updates/${file.name}")
}

/** Shares one repository across recreation, like the process-wide runtime does. */
class SharedActivity : TestActivity() {
    companion object { var shared = FakeRepository() }
    override val fake: FakeRepository get() = shared
}

/** Eight live channels: four microphones and four music senders. */
fun eightChannels() = (1..8).map { n ->
    Channel(id = 100 + n, kind = if (n % 2 == 0) ChannelKind.MUSIC else ChannelKind.MIC, address = "192.168.1.${20 + n}",
        level = 0.1f * n, bufferMs = 10 + n, gain = if (n == 3) 1.5f else 1f, muted = n == 5)
}

fun idle() = shadowOf(Looper.getMainLooper()).idle()

fun ComposeTestRule.clickText(text: String) {
    val node = onNode(hasText(text) and hasClickAction(), useUnmergedTree = false)
    runCatching { node.performScrollTo() }
    node.performClick()
    waitForIdle()
}
fun ComposeTestRule.clickTag(tag: String) {
    val node = onNodeWithTag(tag)
    runCatching { node.performScrollTo() }
    node.performClick()
    waitForIdle()
}
/** The text inside [tag] is shown whole: its layout has no visual overflow (not cut or ellipsized)
 *  and the tagged node lies within [container] horizontally. Meaningful with real text layout
 *  (GraphicsMode NATIVE, as in UiPreviewTest). */
fun ComposeTestRule.assertTextFits(tag: String, container: String) {
    val text = onNode(hasAnyAncestor(hasTestTag(tag)) and SemanticsMatcher.keyIsDefined(SemanticsActions.GetTextLayoutResult),
        useUnmergedTree = true).fetchSemanticsNode()
    val layouts = mutableListOf<TextLayoutResult>()
    text.config[SemanticsActions.GetTextLayoutResult].action?.invoke(layouts)
    assertTrue(tag, layouts.isNotEmpty())
    // The semantics layout keeps the paragraph at the full constraint width, so hasVisualOverflow
    // is not usable here: check the lines themselves against the node's own size instead (1.5 px
    // for rounding between the float line widths and the integer layout size).
    val layout = layouts.first()
    val paragraph = layout.multiParagraph
    val widest = (0 until paragraph.lineCount).maxOf { paragraph.getLineRight(it) - paragraph.getLineLeft(it) }
    val cut = paragraph.didExceedMaxLines || (0 until paragraph.lineCount).any { layout.isLineEllipsized(it) } ||
        widest > layout.size.width + 1.5f || paragraph.height > layout.size.height + 1.5f
    assertFalse("$tag: text is cut (size ${layout.size}, widest line $widest, height ${paragraph.height}, lines ${paragraph.lineCount})", cut)
    val outer = onNodeWithTag(container, useUnmergedTree = true).fetchSemanticsNode().boundsInRoot
    val inner = onNodeWithTag(tag, useUnmergedTree = true).fetchSemanticsNode().boundsInRoot
    assertTrue("$tag $inner outside $container $outer", inner.left >= outer.left - 0.5f && inner.right <= outer.right + 0.5f)
}
fun ComposeTestRule.shows(text: String, substring: Boolean = false) =
    onAllNodesWithText(text, substring = substring).fetchSemanticsNodes().isNotEmpty()

/** Software render of a window's root view (captureToImage cannot wait for a frame under Robolectric). */
fun renderWindow(index: Int = -1): Bitmap {
    idle()
    val global = org.robolectric.util.ReflectionHelpers.callStaticMethod<Any>(Class.forName("android.view.WindowManagerGlobal"), "getInstance")
    val views = org.robolectric.util.ReflectionHelpers.getField<List<View>>(global, "mViews").filter { it.isAttachedToWindow }
    val view: View = if (index < 0) views.last() else views[index]
    val bitmap = Bitmap.createBitmap(view.width.coerceAtLeast(1), view.height.coerceAtLeast(1), Bitmap.Config.ARGB_8888)
    view.draw(Canvas(bitmap))
    return bitmap
}
