package com.karaokelink.data.recording

import android.content.ContentValues
import android.content.Context
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.media.MediaMuxer
import android.os.Build
import android.os.Environment
import android.os.StatFs
import android.provider.MediaStore
import java.io.File
import java.io.FileDescriptor
import java.io.IOException
import java.io.RandomAccessFile
import java.nio.ByteBuffer

/**
 * AAC-LC (192 kbit/s, 48 kHz stereo) in an MPEG-4 (.m4a) file: MediaCodec's AAC encoder and
 * MediaMuxer writing to [output] (seekable, read-write). [closed] runs once with true when the
 * file is complete, false when it must be removed. Encoder thread only.
 */
internal class AacFileSink(output: FileDescriptor, private val closed: (Boolean) -> Unit) : AudioSink {
    private companion object {
        const val RATE = 48_000
        const val TIMEOUT_US = 10_000L
    }
    private val codec: MediaCodec
    private val muxer: MediaMuxer
    private val info = MediaCodec.BufferInfo()
    private var track = -1
    private var muxing = false
    private var queuedFrames = 0L
    private var done = false

    init {
        val format = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, RATE, 2).apply {
            setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC)
            setInteger(MediaFormat.KEY_BIT_RATE, 192_000)
            setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16_384)
        }
        val encoder = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC)
        try {
            encoder.configure(format, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
            encoder.start()
            muxer = MediaMuxer(output, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
        } catch (e: Exception) {
            encoder.release(); throw e
        }
        codec = encoder
    }
    private fun pts(frames: Long) = frames * 1_000_000L / RATE

    override fun write(pcm: ByteBuffer, frames: Int) {
        val bytes = frames * 4
        var offset = 0
        while (offset < bytes) {
            val index = codec.dequeueInputBuffer(TIMEOUT_US)
            if (index < 0) { drain(false); continue }
            val input = codec.getInputBuffer(index) ?: throw IllegalStateException("no input buffer")
            input.clear()
            val count = minOf(input.remaining() / 4 * 4, bytes - offset)
            val slice = pcm.duplicate()
            slice.position(offset); slice.limit(offset + count)
            input.put(slice)
            codec.queueInputBuffer(index, 0, count, pts(queuedFrames), 0)
            queuedFrames += count / 4
            offset += count
            drain(false)
        }
    }
    /** Moves encoded frames to the muxer; with [end], until the end of stream (bounded wait). */
    private fun drain(end: Boolean) {
        var idle = 0
        while (true) {
            val index = codec.dequeueOutputBuffer(info, if (end) TIMEOUT_US else 0)
            when {
                index == MediaCodec.INFO_TRY_AGAIN_LATER -> {
                    if (!end || ++idle > 200) return // 2 s without output at the end: give up
                }
                index == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
                    track = muxer.addTrack(codec.outputFormat)
                    muxer.start()
                    muxing = true
                }
                index >= 0 -> {
                    val output = codec.getOutputBuffer(index)
                    if (info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG != 0) info.size = 0
                    if (output != null && info.size > 0 && muxing) {
                        output.position(info.offset); output.limit(info.offset + info.size)
                        muxer.writeSampleData(track, output, info)
                    }
                    codec.releaseOutputBuffer(index, false)
                    if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) return
                }
            }
        }
    }
    override fun finish() {
        if (done) return
        var index = -1
        for (attempt in 0 until 200) {
            index = codec.dequeueInputBuffer(TIMEOUT_US)
            if (index >= 0) break
            drain(false)
        }
        check(index >= 0) { "encoder did not accept the end of stream" }
        codec.queueInputBuffer(index, 0, 0, pts(queuedFrames), MediaCodec.BUFFER_FLAG_END_OF_STREAM)
        drain(true)
        check(muxing) { "no audio was encoded" }
        done = true
        var ok = false
        try {
            muxer.stop() // writes the MP4 index; throws when the file could not be written
            ok = true
        } finally {
            release()
            closed(ok)
        }
    }
    override fun abort() {
        if (done) return
        done = true
        release()
        closed(false)
    }
    private fun release() {
        runCatching { codec.stop() }; runCatching { codec.release() }
        runCatching { muxer.release() }
    }
}

/**
 * Takes go to the shared Music/KaraokeLink folder through MediaStore on Android 10+ (no storage
 * permission needed to add media; the entry stays pending, hidden from other apps, until the file
 * is complete, and is removed if the take fails). Android 9 (minSdk 28) has no MediaStore
 * RELATIVE_PATH and writing to shared storage would need WRITE_EXTERNAL_STORAGE, so takes go to
 * this app's own external Music folder instead: Android/data/com.karaokelink/files/Music/KaraokeLink
 * (no permission; visible over USB and to file managers, removed when the app is uninstalled).
 */
internal class AndroidRecordingTarget(context: Context) : RecordingTarget {
    private val context = context.applicationContext
    companion object {
        const val FOLDER = "KaraokeLink"
        const val MIME = "audio/mp4"
    }
    override fun open(fileName: String): RecordingTarget.Opened =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) openMediaStore(fileName) else openAppFolder(fileName)

    private fun openMediaStore(fileName: String): RecordingTarget.Opened {
        val resolver = context.contentResolver
        val collection = MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
        val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, fileName)
            put(MediaStore.MediaColumns.MIME_TYPE, MIME)
            put(MediaStore.MediaColumns.RELATIVE_PATH, "${Environment.DIRECTORY_MUSIC}/$FOLDER")
            put(MediaStore.MediaColumns.IS_PENDING, 1)
        }
        val uri = resolver.insert(collection, values) ?: throw IOException("MediaStore refused $fileName")
        val sink = try {
            val descriptor = resolver.openFileDescriptor(uri, "rw") ?: throw IOException("cannot open $uri")
            try {
                AacFileSink(descriptor.fileDescriptor) { complete ->
                    runCatching { descriptor.close() }
                    if (complete) {
                        resolver.update(uri, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
                    } else {
                        runCatching { resolver.delete(uri, null, null) }
                    }
                }
            } catch (e: Exception) {
                runCatching { descriptor.close() }; throw e
            }
        } catch (e: Exception) {
            runCatching { resolver.delete(uri, null, null) }; throw e
        }
        // MediaStore renames a duplicate ("name (1).m4a"): report the real name.
        val actual = runCatching {
            resolver.query(uri, arrayOf(MediaStore.MediaColumns.DISPLAY_NAME), null, null, null)?.use {
                if (it.moveToFirst()) it.getString(0) else null
            }
        }.getOrNull() ?: fileName
        return RecordingTarget.Opened(sink, actual)
    }
    private fun openAppFolder(fileName: String): RecordingTarget.Opened {
        val music = context.getExternalFilesDir(Environment.DIRECTORY_MUSIC) ?: throw IOException("no external storage")
        val folder = File(music, FOLDER)
        if (!folder.isDirectory && !folder.mkdirs()) throw IOException("cannot create $folder")
        val stem = fileName.removeSuffix(".m4a")
        val file = generateSequence(1) { it + 1 }.map { if (it == 1) File(folder, fileName) else File(folder, "$stem-$it.m4a") }
            .first { !it.exists() }
        val access = RandomAccessFile(file, "rw")
        val sink = try {
            AacFileSink(access.fd) { complete -> runCatching { access.close() }; if (!complete) file.delete() }
        } catch (e: Exception) {
            runCatching { access.close() }; file.delete(); throw e
        }
        return RecordingTarget.Opened(sink, file.name)
    }
    override fun freeBytes(): Long? = runCatching {
        // The app's external folder is on the same (primary shared) volume as Music.
        context.getExternalFilesDir(null)?.let { StatFs(it.path).availableBytes }
    }.getOrNull()
}
