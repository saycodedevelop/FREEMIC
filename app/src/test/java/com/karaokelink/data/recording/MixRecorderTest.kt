package com.karaokelink.data.recording

import com.karaokelink.domain.Recording
import com.karaokelink.domain.RecordingError
import com.karaokelink.domain.RecordingState
import org.junit.Assert.*
import org.junit.Test
import java.io.FileNotFoundException
import java.io.IOException
import java.nio.ByteBuffer
import java.time.LocalDateTime
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicLong

/** The recording pipeline with a fake native tap and a fake encoder (no Android classes). */
class MixRecorderTest {
    /** Hands out [total] frames whose left sample counts up; -1 after [endAfter] frames. */
    private class FakeTap(val total: Long, val endAfter: Long = Long.MAX_VALUE) : MixSource {
        val produced = AtomicLong()
        val armed = AtomicBoolean()
        val starts = AtomicInteger()
        @Volatile var token = 0
        override fun start(): Int { armed.set(true); starts.incrementAndGet(); token = 7; return 7 }
        override fun read(token: Int, pcm: ByteBuffer, maxFrames: Int): Int {
            assertEquals(7, token)
            val done = produced.get()
            if (done >= endAfter) return -1
            val n = minOf(maxFrames.toLong(), total - done, 1000L).toInt()
            for (i in 0 until n) {
                val v = ((done + i) % 30000).toInt().toShort()
                pcm.putShort(i * 4, v); pcm.putShort(i * 4 + 2, (-v).toShort())
            }
            produced.addAndGet(n.toLong())
            return n
        }
        override fun stop(token: Int) { armed.set(false) }
    }
    private class FakeSink(val failAfterFrames: Long = Long.MAX_VALUE, val failure: Exception = IOException("write failed"),
                           val keep: Boolean = true) : AudioSink {
        val samples = ArrayList<Short>()
        var frames = 0L
        var finished = false
        var aborted = false
        override fun write(pcm: ByteBuffer, frames: Int) {
            if (this.frames + frames > failAfterFrames) throw failure
            assertEquals(frames * 4, pcm.remaining())
            this.frames += frames
            if (keep) for (i in 0 until frames * 2) samples += pcm.getShort(i * 2)
        }
        override fun finish() { finished = true }
        override fun abort() { aborted = true }
    }
    private class FakeTarget(val sink: AudioSink = FakeSink(), var free: Long? = null, val openError: Exception? = null) : RecordingTarget {
        val names = mutableListOf<String>()
        override fun open(fileName: String): RecordingTarget.Opened {
            openError?.let { throw it }
            names += fileName
            return RecordingTarget.Opened(sink, fileName)
        }
        override fun freeBytes() = free
    }
    private val time = LocalDateTime.of(2026, 12, 1, 9, 5, 7)
    private fun recorder(tap: MixSource, target: RecordingTarget, clock: () -> Long = System::nanoTime) =
        MixRecorder(tap, target, now = { time }, sleep = { Thread.sleep(1) }, clock = clock)
    private fun waitFor(condition: () -> Boolean) {
        val deadline = System.currentTimeMillis() + 10_000
        while (!condition()) { assertTrue("timed out", System.currentTimeMillis() < deadline); Thread.sleep(2) }
    }

    @Test fun fileNamesUseLocalDateAndTime() {
        assertEquals("KaraokeLink-20261201-090507.m4a", MixRecorder.fileName(time))
        assertEquals("KaraokeLink-20270102-235900.m4a", MixRecorder.fileName(LocalDateTime.of(2027, 1, 2, 23, 59, 0)))
    }
    @Test fun everyFrameReachesTheEncoderInOrderAndStopSavesTheFile() {
        val tap = FakeTap(48_000L * 3 + 123)
        val sink = FakeSink()
        val target = FakeTarget(sink)
        val recorder = recorder(tap, target)
        assertEquals(Recording(), recorder.snapshot)
        assertTrue(recorder.start())
        assertFalse("one take at a time", recorder.start())
        waitFor { tap.produced.get() == 48_000L * 3 + 123 }
        waitFor { recorder.snapshot.seconds == 3 }
        assertEquals(Recording(RecordingState.RECORDING, "KaraokeLink-20261201-090507.m4a", 3), recorder.snapshot)
        recorder.stop(); recorder.join(5000)
        assertFalse(recorder.recording)
        assertTrue(sink.finished); assertFalse(sink.aborted); assertFalse(tap.armed.get())
        assertEquals((48_000 * 3 + 123) * 2, sink.samples.size)
        for (i in 0 until 48_000 * 3 + 123) {
            assertEquals((i % 30000).toShort(), sink.samples[i * 2])
            assertEquals((-(i % 30000)).toShort(), sink.samples[i * 2 + 1])
        }
        assertEquals(Recording(RecordingState.IDLE, "KaraokeLink-20261201-090507.m4a", 3), recorder.snapshot)
        assertEquals(1, tap.starts.get())
    }
    @Test fun theTakeEndsNormallyWhenTheHostStops() {
        val tap = FakeTap(Long.MAX_VALUE / 4, endAfter = 100_000)
        val sink = FakeSink()
        val recorder = recorder(tap, FakeTarget(sink))
        recorder.start()
        waitFor { !recorder.recording }
        assertTrue(sink.finished)
        assertEquals(Recording(RecordingState.IDLE, "KaraokeLink-20261201-090507.m4a", 2), recorder.snapshot)
    }
    @Test fun anEmptyTakeLeavesNoFile() {
        val tap = FakeTap(0)
        val sink = FakeSink()
        val recorder = recorder(tap, FakeTarget(sink))
        recorder.start(); recorder.stop(); recorder.join(5000)
        assertTrue(sink.aborted); assertFalse(sink.finished)
        assertEquals(Recording(RecordingState.IDLE, null, 0), recorder.snapshot)
    }
    @Test fun encoderAndDiskFullErrorsStopAndReport() {
        for ((failure, expected) in listOf(
            IllegalStateException("codec") to RecordingError.ENCODER,
            IOException("write failed: ENOSPC (No space left on device)") to RecordingError.NO_SPACE)) {
            val tap = FakeTap(1_000_000)
            val sink = FakeSink(failAfterFrames = 20_000, failure = failure)
            val recorder = recorder(tap, FakeTarget(sink))
            recorder.start()
            waitFor { !recorder.recording }
            assertEquals(RecordingState.ERROR, recorder.snapshot.state)
            assertEquals(expected, recorder.snapshot.error)
            assertTrue("what was written is still saved", sink.finished)
            assertEquals("KaraokeLink-20261201-090507.m4a", recorder.snapshot.fileName)
            assertFalse(tap.armed.get())
            // A new take can start after an error.
            assertTrue(recorder.start()); recorder.stop(); recorder.join(5000)
        }
    }
    @Test fun aFileThatCannotBeCreatedIsAStorageError() {
        val tap = FakeTap(10)
        val recorder = recorder(tap, FakeTarget(openError = FileNotFoundException("Music/KaraokeLink")))
        recorder.start(); recorder.join(5000)
        assertEquals(Recording(RecordingState.ERROR, null, 0, RecordingError.STORAGE), recorder.snapshot)
        assertFalse(tap.armed.get())
        assertEquals(RecordingError.NO_SPACE, MixRecorder.classify(IOException("x", IOException("ENOSPC")), opening = true))
        assertEquals(RecordingError.ENCODER, MixRecorder.classify(IllegalArgumentException("bad format"), opening = true))
    }
    @Test fun lowStorageStopsTheTakeWhileTheFileCanStillBeCompleted() {
        val tap = FakeTap(Long.MAX_VALUE / 4)
        val sink = FakeSink(keep = false)
        val target = FakeTarget(sink, free = Long.MAX_VALUE)
        val clock = AtomicLong()
        val recorder = recorder(tap, target) { clock.addAndGet(100_000_000L) } // 0.1 s per look
        recorder.start()
        waitFor { tap.produced.get() > 100_000 }
        target.free = MixRecorder.MIN_FREE_BYTES - 1
        waitFor { !recorder.recording }
        assertEquals(RecordingError.NO_SPACE, recorder.snapshot.error)
        assertTrue(sink.finished)
    }
    @Test fun noHostEngineMeansNoTake() {
        val tap = object : MixSource {
            override fun start() = 0
            override fun read(token: Int, pcm: ByteBuffer, maxFrames: Int) = -1
            override fun stop(token: Int) {}
        }
        val target = FakeTarget()
        val recorder = recorder(tap, target)
        recorder.start(); recorder.join(5000)
        assertEquals(Recording(), recorder.snapshot)
        assertTrue(target.names.isEmpty())
    }
}
