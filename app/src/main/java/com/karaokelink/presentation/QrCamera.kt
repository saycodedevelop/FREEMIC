package com.karaokelink.presentation

import android.content.Context
import android.graphics.Matrix
import android.graphics.SurfaceTexture
import android.util.Size
import android.view.Surface
import android.view.TextureView
import androidx.activity.compose.BackHandler
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.google.zxing.BarcodeFormat
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.NotFoundException
import com.google.zxing.PlanarYUVLuminanceSource
import com.google.zxing.ReaderException
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import com.karaokelink.R
import com.karaokelink.presentation.ui.*
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.max

/**
 * Offline QR decoding of camera frames with zxing core: only the luminance (Y) plane is read, in
 * memory, on the analysis thread. Nothing is stored or sent anywhere.
 */
internal object QrDecoder {
    private val hints = mapOf(DecodeHintType.POSSIBLE_FORMATS to listOf(BarcodeFormat.QR_CODE), DecodeHintType.TRY_HARDER to true)

    /** Decodes a QR code from [width] x [height] luminance bytes laid out with [rowStride]; null if none. */
    fun decode(luminance: ByteArray, rowStride: Int, width: Int, height: Int): String? {
        if (width <= 0 || height <= 0 || rowStride < width || luminance.size < rowStride * (height - 1) + width) return null
        val data = if (luminance.size >= rowStride * height) luminance else luminance.copyOf(rowStride * height)
        val source = PlanarYUVLuminanceSource(data, rowStride, height, 0, 0, width, height, false)
        return try {
            QRCodeReader().decode(BinaryBitmap(HybridBinarizer(source)), hints).text
        } catch (_: NotFoundException) { null } catch (_: ReaderException) { null } catch (_: RuntimeException) { null }
    }

    /** The Y plane of a camera frame (YUV_420_888: pixel stride 1). */
    fun decode(image: ImageProxy): String? {
        val plane = image.planes.firstOrNull() ?: return null
        if (plane.pixelStride != 1) return null
        val buffer = plane.buffer.duplicate().apply { rewind() }
        val bytes = ByteArray(buffer.remaining()).also { buffer.get(it) }
        return decode(bytes, plane.rowStride, image.width, image.height)
    }
}

/**
 * Center-crops a TextureView showing a [buffer]-sized camera stream (what PreviewView does, without
 * its AppCompat and camera-video dependencies).
 *
 * The SurfaceTexture transform already turns the camera image upright for the device's natural
 * orientation, so only the display rotation is left to undo. [rotationDegrees] (CameraX
 * TransformationInfo, relative to the target/display rotation) plus [displayDegrees] gives the
 * sensor orientation, which tells whether the upright content is the buffer turned on its side.
 */
internal fun previewTransform(viewWidth: Float, viewHeight: Float, buffer: Size, rotationDegrees: Int, displayDegrees: Int = 0): Matrix {
    val matrix = Matrix()
    if (viewWidth <= 0f || viewHeight <= 0f || buffer.width <= 0 || buffer.height <= 0) return matrix
    val cx = viewWidth / 2f; val cy = viewHeight / 2f
    val sensor = ((rotationDegrees + displayDegrees) % 360 + 360) % 360
    val sideways = sensor % 180 != 0
    val contentWidth = if (sideways) buffer.height else buffer.width
    val contentHeight = if (sideways) buffer.width else buffer.height
    // TextureView stretches the (already upright) content to the view: undo that, undo the display
    // rotation, then scale to cover.
    matrix.postScale(contentWidth / viewWidth, contentHeight / viewHeight, cx, cy)
    matrix.postRotate(-displayDegrees.toFloat(), cx, cy)
    val turned = displayDegrees % 180 != 0
    val width = if (turned) contentHeight else contentWidth
    val height = if (turned) contentWidth else contentHeight
    val scale = max(viewWidth / width, viewHeight / height)
    matrix.postScale(scale, scale, cx, cy)
    return matrix
}

/**
 * Full-screen scanner: back camera preview (front if there is none) and frame analysis until the
 * first QR code. The camera runs only while this screen is shown; [onResult] is called once.
 */
@Composable
internal fun QrScanScreen(onResult: (QrScan) -> Unit) {
    val done = remember { AtomicBoolean(false) }
    val finish = rememberUpdatedState { result: QrScan -> if (done.compareAndSet(false, true)) onResult(result) }
    BackHandler { finish.value(QrScan.Cancelled) }
    val title = stringResource(R.string.qr_scan_title)
    Box(Modifier.fillMaxSize().background(Color.Black).testTag("qr-scanner")) {
        CameraPreview(Modifier.fillMaxSize().semantics { contentDescription = title }) { finish.value(it) }
        // Viewfinder frame.
        Box(Modifier.align(Alignment.Center).fillMaxWidth(0.7f).aspectRatio(1f)
            .border(3.dp, Kl.foreground, RoundedCornerShape(Kl.radius)))
        Column(Modifier.align(Alignment.TopCenter).fillMaxWidth().background(Kl.background.copy(alpha = 0.78f)).safeDrawingPadding()
            .padding(horizontal = 20.dp, vertical = 16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(title, style = MaterialTheme.typography.titleMedium, color = Kl.foreground, textAlign = TextAlign.Center,
                modifier = Modifier.semantics { heading() })
            Text(stringResource(R.string.qr_scan_hint), style = MaterialTheme.typography.bodySmall, color = Kl.muted,
                textAlign = TextAlign.Center, modifier = Modifier.padding(top = 4.dp))
        }
        Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().safeDrawingPadding().padding(20.dp)) {
            KlButton(stringResource(R.string.cancel), { finish.value(QrScan.Cancelled) },
                Modifier.fillMaxWidth().testTag("qr-scanner-cancel"), ButtonVariant.SECONDARY)
        }
    }
}

@Composable
private fun CameraPreview(modifier: Modifier, onResult: (QrScan) -> Unit) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val report = rememberUpdatedState(onResult)
    val camera = remember { QrCameraSession(context) }
    DisposableEffect(camera) { onDispose { camera.close() } }
    AndroidView(factory = { viewContext ->
        TextureView(viewContext).also { view ->
            // Transparent until the first frame, so the black background shows instead of a blank surface.
            view.isOpaque = false
            view.surfaceTextureListener = object : TextureView.SurfaceTextureListener {
                override fun onSurfaceTextureAvailable(texture: SurfaceTexture, width: Int, height: Int) =
                    camera.open(view, lifecycleOwner) { report.value(it) }
                override fun onSurfaceTextureSizeChanged(texture: SurfaceTexture, width: Int, height: Int) = camera.relayout(view)
                override fun onSurfaceTextureDestroyed(texture: SurfaceTexture): Boolean { camera.close(); return true }
                override fun onSurfaceTextureUpdated(texture: SurfaceTexture) {}
            }
        }
    }, modifier = modifier)
}

/** Binds CameraX Preview + ImageAnalysis to the screen's lifecycle; [close] unbinds them. */
private class QrCameraSession(private val context: Context) {
    private val analysis = Executors.newSingleThreadExecutor()
    private var provider: ProcessCameraProvider? = null
    private var closed = false
    private var buffer: Size? = null
    private var rotation = 0
    private var display = 0

    fun open(view: TextureView, owner: androidx.lifecycle.LifecycleOwner, onResult: (QrScan) -> Unit) {
        val main = ContextCompat.getMainExecutor(context)
        val future = try { ProcessCameraProvider.getInstance(context) } catch (_: RuntimeException) { onResult(QrScan.Failed); return }
        future.addListener({
            if (closed) return@addListener
            try {
                val cameras = future.get().also { provider = it }
                val selector = when {
                    cameras.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA) -> CameraSelector.DEFAULT_BACK_CAMERA
                    cameras.hasCamera(CameraSelector.DEFAULT_FRONT_CAMERA) -> CameraSelector.DEFAULT_FRONT_CAMERA
                    else -> { onResult(QrScan.NoCamera); return@addListener }
                }
                val targetRotation = view.display?.rotation ?: Surface.ROTATION_0
                display = when (targetRotation) { Surface.ROTATION_90 -> 90; Surface.ROTATION_180 -> 180; Surface.ROTATION_270 -> 270; else -> 0 }
                val preview = Preview.Builder().setTargetRotation(targetRotation).build()
                preview.setSurfaceProvider(main) { request ->
                    val texture = view.surfaceTexture
                    if (texture == null || closed) { request.willNotProvideSurface(); return@setSurfaceProvider }
                    texture.setDefaultBufferSize(request.resolution.width, request.resolution.height)
                    buffer = request.resolution
                    val surface = Surface(texture)
                    request.setTransformationInfoListener(main) { info -> rotation = info.rotationDegrees; relayout(view) }
                    request.provideSurface(surface, main) { surface.release() }
                }
                // 1280x720 is plenty for a QR code on a screen and keeps decoding fast.
                val frames = ImageAnalysis.Builder()
                    .setResolutionSelector(ResolutionSelector.Builder().setResolutionStrategy(ResolutionStrategy(Size(1280, 720),
                        ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER)).build())
                    .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).setTargetRotation(targetRotation).build()
                frames.setAnalyzer(analysis) { image ->
                    val text = image.use { QrDecoder.decode(it) }
                    if (text != null) main.execute { if (!closed) onResult(QrScan.Code(text)) }
                }
                cameras.unbindAll()
                cameras.bindToLifecycle(owner, selector, preview, frames)
            } catch (_: Exception) {
                onResult(QrScan.Failed)
            }
        }, main)
    }

    fun relayout(view: TextureView) {
        val size = buffer ?: return
        view.setTransform(previewTransform(view.width.toFloat(), view.height.toFloat(), size, rotation, display))
    }

    fun close() {
        if (closed) return
        closed = true
        runCatching { provider?.unbindAll() }
        analysis.shutdown()
    }
}
