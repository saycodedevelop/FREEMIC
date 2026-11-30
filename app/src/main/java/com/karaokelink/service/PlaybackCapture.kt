package com.karaokelink.service

import android.Manifest
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioPlaybackCaptureConfiguration
import android.media.AudioRecord
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Handler
import android.os.Looper
import android.os.Process
import androidx.annotation.RequiresApi
import androidx.annotation.RequiresPermission
import com.karaokelink.core.audio.NativeAudio
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * AudioPlaybackCapture of media/game/unknown usages at 48 kHz stereo PCM16, fed to the native
 * sender in 10 ms reads (sent as L/R when the main device accepted stereo, otherwise downmixed). Apps that disallow capture (allowAudioPlaybackCapture=false or
 * ALLOW_CAPTURE_BY_NONE) are simply absent from the mix, which then stays silent.
 */
@RequiresApi(29)
internal class PlaybackCapture private constructor(
    private val projection: MediaProjection,
    private val record: AudioRecord
) : MusicCaptureService.Capture {
    companion object {
        const val RATE = 48_000
        private const val READ_FRAMES = 480
        /** Frames per published level (100 ms). */
        private const val LEVEL_SAMPLES = RATE / 10

        /** Returns null when the consent is no longer valid or capture cannot be opened. */
        fun open(context: Context, resultCode: Int, data: Intent): PlaybackCapture? {
            if (context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != android.content.pm.PackageManager.PERMISSION_GRANTED) return null
            val projection = runCatching {
                context.getSystemService(MediaProjectionManager::class.java).getMediaProjection(resultCode, data)
            }.getOrNull() ?: return null
            val record = runCatching { build(projection) }.getOrNull()
            if (record == null || record.state != AudioRecord.STATE_INITIALIZED) {
                record?.release(); projection.stop(); return null
            }
            return PlaybackCapture(projection, record)
        }

        @RequiresPermission(Manifest.permission.RECORD_AUDIO)
        private fun build(projection: MediaProjection): AudioRecord {
            val config = AudioPlaybackCaptureConfiguration.Builder(projection)
                .addMatchingUsage(AudioAttributes.USAGE_MEDIA)
                .addMatchingUsage(AudioAttributes.USAGE_GAME)
                .addMatchingUsage(AudioAttributes.USAGE_UNKNOWN)
                .build()
            val format = AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                .setSampleRate(RATE).setChannelMask(AudioFormat.CHANNEL_IN_STEREO).build()
            val minimum = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_STEREO, AudioFormat.ENCODING_PCM_16BIT)
            return AudioRecord.Builder().setAudioFormat(format)
                .setBufferSizeInBytes(maxOf(minimum, READ_FRAMES * 2 * 2 * 4))
                .setAudioPlaybackCaptureConfig(config).build()
        }
    }
    private val native = NativeAudio()
    @Volatile private var active = false
    /** RMS (0..1, all channels) of the latest ~100 ms of raw capture, before the sender's mute. */
    @Volatile private var rms = 0f
    override fun level(): Float = rms
    private var worker: Thread? = null
    private val callback = object : MediaProjection.Callback() {
        var ended: () -> Unit = {}
        override fun onStop() { if (active) ended() }
    }

    override fun start(ended: () -> Unit): Boolean {
        callback.ended = ended
        // Android 14+ requires a registered callback before capture starts.
        projection.registerCallback(callback, Handler(Looper.getMainLooper()))
        try { record.startRecording() } catch (_: IllegalStateException) { return false }
        if (record.recordingState != AudioRecord.RECORDSTATE_RECORDING) return false
        active = true
        val channels = record.channelCount.coerceAtLeast(1)
        worker = Thread({
            Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO)
            // Allocated once: the loop itself never allocates.
            val buffer = ByteBuffer.allocateDirect(READ_FRAMES * channels * 2).order(ByteOrder.nativeOrder())
            val frameBytes = channels * 2
            var squares = 0.0
            var counted = 0
            while (active) {
                buffer.clear()
                val bytes = record.read(buffer, buffer.capacity(), AudioRecord.READ_BLOCKING)
                if (bytes < 0) break
                if (bytes >= frameBytes) {
                    native.pushCapture(buffer, bytes / frameBytes, channels)
                    // Level for the speaker silencer: primitive math only, no allocation.
                    for (index in 0 until bytes / 2) {
                        val value = buffer.getShort(index * 2) / 32768.0
                        squares += value * value
                    }
                    counted += bytes / 2
                    if (counted >= LEVEL_SAMPLES * channels) {
                        rms = kotlin.math.sqrt(squares / counted).toFloat()
                        squares = 0.0; counted = 0
                    }
                }
            }
        }, "KaraokeLink-music-capture").apply { start() }
        return true
    }

    override fun stop() {
        if (!active && worker == null) { release(); return }
        active = false
        runCatching { record.stop() } // Unblocks the blocking read.
        worker?.join(500); worker = null
        release()
    }

    private fun release() {
        record.release()
        runCatching { projection.unregisterCallback(callback) }
        projection.stop()
    }
}
