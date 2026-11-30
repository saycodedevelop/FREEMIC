package com.karaokelink.presentation

import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Looper
import android.view.View
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.ComposeTestRule
import com.karaokelink.domain.*
import com.karaokelink.update.FakeHttp
import com.karaokelink.update.FakeVerifier
import com.karaokelink.update.Updater
import com.karaokelink.update.testUpdater
import java.io.File
import kotlinx.coroutines.flow.MutableStateFlow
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
    override fun setMicMuted(muted: Boolean) { if (state.value.mode == Mode.MIC) { mutes++; state.value = state.value.copy(micMuted = muted) } }
    override fun lowLatency(enabled: Boolean) { fast = enabled }
    override suspend fun select(mode: Mode) { selections++; background = mode == Mode.HOST; state.value = SessionState(mode = mode, status = "พร้อม") }
    override suspend fun connect(ip: String) = connect(ip, ChannelKind.MIC)
    override suspend fun connect(ip: String, kind: ChannelKind) { connects += ip to kind; state.value = state.value.copy(kind = kind) }
    override fun setChannelGain(id: Int, gain: Float) {
        gains += id to gain
        state.value = state.value.copy(channels = state.value.channels.map { if (it.id == id) it.copy(gain = gain) else it })
    }
    override fun setChannelMuted(id: Int, muted: Boolean) {
        channelMutes += id to muted
        state.value = state.value.copy(channels = state.value.channels.map { if (it.id == id) it.copy(muted = muted) else it })
    }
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
    override fun requestCaptureConsent(intent: Intent) { consentRequests++ }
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
