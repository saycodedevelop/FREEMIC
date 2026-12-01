package com.karaokelink.presentation

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.google.zxing.common.BitMatrix
import com.karaokelink.core.network.ConnectQr
import com.karaokelink.core.network.WifiQrCode
import kotlin.math.min

/** Standard Wi-Fi QR drawn as whole modules on a white quiet zone so scaling never blurs edges. */
@Composable
internal fun WifiQr(ssid: String, password: String?, description: String, modifier: Modifier = Modifier) {
    val matrix = remember(ssid, password) { WifiQrCode.encode(ssid, password) }
    QrImage(matrix, description, modifier)
}

/** QR code for any text (the main device's "scan to connect" link), drawn like [WifiQr]. */
@Composable
internal fun TextQr(text: String, description: String, modifier: Modifier = Modifier) {
    val matrix = remember(text) { ConnectQr.matrix(text) }
    QrImage(matrix, description, modifier)
}

@Composable
private fun QrImage(matrix: BitMatrix, description: String, modifier: Modifier) {
    Canvas(modifier.widthIn(max = 280.dp).aspectRatio(1f).semantics { contentDescription = description }) {
        drawRect(Color.White)
        val scale = min(size.width / matrix.width, size.height / matrix.height).toInt()
        if (scale < 1) return@Canvas
        val left = ((size.width - scale * matrix.width) / 2).toInt().toFloat()
        val top = ((size.height - scale * matrix.height) / 2).toInt().toFloat()
        val module = Size(scale.toFloat(), scale.toFloat())
        for (y in 0 until matrix.height) for (x in 0 until matrix.width) {
            if (matrix[x, y]) drawRect(Color.Black, Offset(left + x * scale, top + y * scale), module)
        }
    }
}
