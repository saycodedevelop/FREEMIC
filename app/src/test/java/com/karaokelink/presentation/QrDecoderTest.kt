package com.karaokelink.presentation

import android.util.Size
import com.karaokelink.core.network.ConnectQr
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import kotlin.math.abs

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class QrDecoderTest {
    private val text = "https://saycodedevelop.github.io/FREEMIC/#app&hosts=192.168.1.20,192.168.43.1&port=40100"

    /** A camera-like Y plane: grey background, the code drawn [scale] pixels per module at (x, y), row padding. */
    private fun frame(width: Int, height: Int, rowStride: Int, x: Int, y: Int, scale: Int, invert: Boolean = false): ByteArray {
        val matrix = ConnectQr.matrix(text)
        val bytes = ByteArray(rowStride * height) { 0x70 }
        for (row in 0 until matrix.height * scale) for (column in 0 until matrix.width * scale) {
            val dark = matrix[column / scale, row / scale] != invert
            bytes[(y + row) * rowStride + x + column] = if (dark) 0x18 else 0xE0.toByte()
        }
        return bytes
    }

    @Test fun decodesAQrCodeAnywhereInTheFrame() {
        assertEquals(text, QrDecoder.decode(frame(640, 480, 704, 120, 60, 7), 704, 640, 480))
        assertEquals(text, QrDecoder.decode(frame(1280, 720, 1280, 700, 200, 9), 1280, 1280, 720))
    }

    @Test fun aShortLastRowIsAccepted() {
        // Some devices end the Y plane right after the last pixel instead of a full row stride.
        val full = frame(640, 480, 768, 100, 100, 6)
        val trimmed = full.copyOf(768 * 479 + 640)
        assertEquals(text, QrDecoder.decode(trimmed, 768, 640, 480))
    }

    @Test fun nothingInFrameOrBadGeometryIsNull() {
        assertNull(QrDecoder.decode(ByteArray(640 * 480) { (it % 251).toByte() }, 640, 640, 480))
        assertNull(QrDecoder.decode(ByteArray(10), 640, 640, 480))
        assertNull(QrDecoder.decode(ByteArray(640 * 480), 320, 640, 480))
        assertNull(QrDecoder.decode(ByteArray(0), 0, 0, 0))
    }

    private fun mapped(width: Float, height: Float, buffer: Size, rotation: Int, x: Float, y: Float, display: Int = 0): Pair<Float, Float> {
        val point = floatArrayOf(x, y)
        previewTransform(width, height, buffer, rotation, display).mapPoints(point)
        return point[0] to point[1]
    }
    private fun assertNear(expected: Pair<Float, Float>, actual: Pair<Float, Float>) =
        assertTrue("$expected vs $actual", abs(expected.first - actual.first) < 0.5f && abs(expected.second - actual.second) < 0.5f)

    @Test fun portraitPreviewIsNotTurnedAgainAndCoversTheView() {
        // Portrait 1080x2340 view, 1280x960 buffer from a sensor mounted at 90 degrees. The
        // SurfaceTexture already shows it upright as 960x1280 content, so no extra rotation
        // (turning it again made the preview sideways on real phones).
        val buffer = Size(1280, 960)
        assertNear(540f to 1170f, mapped(1080f, 2340f, buffer, 90, 540f, 1170f))
        // Upright 960x1280 content scaled by max(1080/960, 2340/1280) = 1.828 -> 1755 x 2340:
        // the view's top-left stays top-left, cropped equally on both sides.
        assertNear((540f - 1755f / 2) to 0f, mapped(1080f, 2340f, buffer, 90, 0f, 0f))
        assertNear((540f + 1755f / 2) to 2340f, mapped(1080f, 2340f, buffer, 90, 1080f, 2340f))
        // No rotation: plain center crop of a 4:3 buffer into a 1:1 view.
        assertNear(-100f to 0f, mapped(600f, 600f, Size(800, 600), 0, 0f, 0f))
        // Degenerate sizes give the identity.
        assertNear(5f to 7f, mapped(0f, 0f, buffer, 90, 5f, 7f))
    }
    @Test fun landscapeDisplayUndoesOnlyTheDisplayRotation() {
        // Same phone turned to landscape (display 90): CameraX reports 0 relative to the display.
        val buffer = Size(1280, 960)
        assertNear(1170f to 540f, mapped(2340f, 1080f, buffer, 0, 1170f, 540f, display = 90))
        // Content 960x1280 turned -90 is 1280x960 on screen, scaled by max(2340/1280, 1080/960) = 1.828.
        val p = mapped(2340f, 1080f, buffer, 0, 0f, 0f, display = 90)
        assertTrue("$p", abs(abs(p.first - 1170f) - 2340f / 2) < 1f && abs(abs(p.second - 540f) - 1755f / 2) < 1f)
    }
}
