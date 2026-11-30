package com.karaokelink.presentation

import androidx.compose.foundation.layout.size
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.unit.dp
import com.google.zxing.BinaryBitmap
import com.google.zxing.RGBLuminanceSource
import com.google.zxing.client.result.ResultParser
import com.google.zxing.client.result.WifiParsedResult
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class WifiQrTest {
    @get:Rule val rule = createComposeRule()

    private fun read(): WifiParsedResult {
        rule.waitForIdle()
        val bitmap = renderWindow()
        val pixels = IntArray(bitmap.width * bitmap.height)
        bitmap.getPixels(pixels, 0, bitmap.width, 0, 0, bitmap.width, bitmap.height)
        val result = QRCodeReader().decode(BinaryBitmap(HybridBinarizer(RGBLuminanceSource(bitmap.width, bitmap.height, pixels))))
        return ResultParser.parseResult(result) as WifiParsedResult
    }

    @Test fun renderedQrScansAndReplacesOldHotspotCredentials() {
        val credentials = mutableStateOf("Vivo-hotspot" to "oldpassword")
        rule.setContent {
            WifiQr(credentials.value.first, credentials.value.second, "qr", Modifier.size(260.dp).testTag("qr"))
        }
        assertEquals("oldpassword", read().password)
        credentials.value = "Vivo-new" to "newpassword"
        rule.waitForIdle()
        val updated = read()
        assertEquals("Vivo-new", updated.ssid)
        assertEquals("newpassword", updated.password)
    }
}
