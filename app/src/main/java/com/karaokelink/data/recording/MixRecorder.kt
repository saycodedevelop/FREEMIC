package com.karaokelink.data.recording

import com.karaokelink.domain.Recording
import com.karaokelink.domain.RecordingError
import com.karaokelink.domain.RecordingState
import java.io.IOException
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter

/** The native host's final-mix tap (kl::RecordTap, docs/MIXER.md "Recording"). Encoder thread only. */
internal interface MixSource {
    /** Arms the tap; returns the take's token, 0 when there is no host engine. */
    fun start(): Int
    /** Frames copied into [pcm] (interleaved stereo PCM16, native order), -1 when the take is
     *  over (the host stopped). */
    fun read(token: Int, pcm: ByteBuffer, maxFrames: Int): Int
    fun stop(token: Int)
}
/** Encodes 48 kHz stereo PCM16 into a file; encoder thread only. Failures throw. */
internal interface AudioSink {
    fun write(pcm: ByteBuffer, frames: Int)
    /** Completes the file. */
    fun finish()
    /** Releases everything and removes the file (nothing usable was written). */
    fun abort()
}
/** Where takes are stored. */
internal interface RecordingTarget {
    class Opened(val sink: AudioSink, val fileName: String)
    /** Creates the file [fileName] (the store may rename a duplicate) and its encoder. */
    fun open(fileName: String): Opened
    /** Bytes free where takes are written, null when unknown. */
    fun freeBytes(): Long?
}

/**
 * Records the main device's final mix: one encoder thread per take drains the native tap (the
 * audio callback only copies into a lock-free ring, never blocks) into an [AudioSink]. The take
 * ends when [stop] is called, when the host stops (the tap reports -1) or on an error: a full
 * storage (checked every 2 s; the take is finalized while at least [MIN_FREE_BYTES] remain, so the
 * file stays playable), a file that cannot be created ([RecordingError.STORAGE]) or an encoder
 * failure ([RecordingError.ENCODER]). [snapshot] is published for the repository's tick.
 */
internal class MixRecorder(
    private val source: MixSource,
    private val target: RecordingTarget,
    private val now: () -> LocalDateTime = LocalDateTime::now,
    private val sleep: (Long) -> Unit = Thread::sleep,
    private val clock: () -> Long = System::nanoTime
) {
    companion object {
        const val RATE = 48_000
        const val CHUNK_FRAMES = 4096
        const val MIN_FREE_BYTES = 64L * 1024 * 1024
        private val NAME = DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss")
        fun fileName(time: LocalDateTime) = "KaraokeLink-${NAME.format(time)}.m4a"
        fun classify(error: Throwable, opening: Boolean): RecordingError {
            val text = generateSequence(error) { it.cause }.joinToString(" ") { it.message ?: "" }
            return when {
                "ENOSPC" in text || "No space left" in text -> RecordingError.NO_SPACE
                opening && error is IOException -> RecordingError.STORAGE
                opening && error is SecurityException -> RecordingError.STORAGE
                else -> RecordingError.ENCODER
            }
        }
    }
    @Volatile var snapshot = Recording()
        private set
    @Volatile private var stopRequested = false
    private var thread: Thread? = null

    val recording: Boolean get() = thread?.isAlive == true

    /** Main thread: starts a take unless one runs. */
    fun start(): Boolean {
        if (recording) return false
        stopRequested = false
        snapshot = Recording(RecordingState.RECORDING, null, 0)
        thread = Thread({ run() }, "karaokelink-recorder").apply { start() }
        return true
    }
    /** Main thread: ends the take; the encoder thread finalizes the file on its own. */
    fun stop() { stopRequested = true }
    /** Tests / shutdown: waits for the take to end. */
    fun join(timeoutMs: Long) { thread?.join(timeoutMs) }

    private fun run() {
        val token = source.start()
        if (token == 0) { snapshot = Recording(); return }
        val opened = try {
            target.open(fileName(now()))
        } catch (e: Exception) {
            source.stop(token)
            snapshot = Recording(RecordingState.ERROR, null, 0, classify(e, opening = true))
            return
        }
        val name = opened.fileName
        val sink = opened.sink
        snapshot = Recording(RecordingState.RECORDING, name, 0)
        val buffer = ByteBuffer.allocateDirect(CHUNK_FRAMES * 4).order(ByteOrder.nativeOrder())
        var frames = 0L
        var error: RecordingError? = null
        var checked = clock()
        try {
            loop@ while (true) {
                val stopping = stopRequested
                if (stopping) source.stop(token) // what is already copied is still written below
                var wrote = false
                // Bounded per pass (16 chunks = 1.4 s) so the stop and storage checks always run.
                for (chunk in 0 until 16) {
                    buffer.clear()
                    val n = source.read(token, buffer, CHUNK_FRAMES)
                    if (n < 0) break@loop // host stopped: a normal end
                    if (n == 0) break
                    buffer.limit(n * 4)
                    sink.write(buffer, n)
                    frames += n
                    wrote = true
                }
                snapshot = Recording(RecordingState.RECORDING, name, (frames / RATE).toInt())
                if (stopping) break
                if (clock() - checked >= 2_000_000_000L) {
                    checked = clock()
                    val free = target.freeBytes()
                    if (free != null && free < MIN_FREE_BYTES) { error = RecordingError.NO_SPACE; break }
                }
                if (!wrote) sleep(10)
            }
        } catch (e: Exception) {
            error = classify(e, opening = false)
        }
        source.stop(token)
        var saved = false
        try {
            if (frames == 0L) sink.abort() else { sink.finish(); saved = true }
        } catch (e: Exception) {
            if (error == null) error = classify(e, opening = false)
            runCatching { sink.abort() }
        }
        // Nothing recorded (or the file could not be completed): no file is left behind.
        snapshot = Recording(if (error == null) RecordingState.IDLE else RecordingState.ERROR,
            if (saved) name else null, (frames / RATE).toInt(), error)
    }
}
