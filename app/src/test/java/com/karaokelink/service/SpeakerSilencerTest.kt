package com.karaokelink.service

import com.karaokelink.domain.SpeakerSilence
import com.karaokelink.service.SpeakerSilencer.Verdict
import org.junit.Assert.*
import org.junit.Test

class SpeakerSilencerTest {
    class FakeVolume(var value: Int = 9, var refuse: Boolean = false) : SpeakerSilencer.Volume {
        val sets = mutableListOf<Int>()
        override fun current() = value
        override fun set(value: Int): Boolean {
            if (refuse) return false
            sets += value; this.value = value; return true
        }
    }
    class FakeStore : SpeakerSilencer.Store {
        override var enabled = true
        override var savedVolume = -1
        override var verdict = Verdict.UNKNOWN
    }
    private val volume = FakeVolume()
    private val store = FakeStore()
    private val states = mutableListOf<SpeakerSilence>()
    private val silencer = SpeakerSilencer(volume, store) { states += it }
    private var time = 1000L
    private val music = 0.1f
    private val silence = 0f

    /** Feeds [ms] of capture level in 100 ms steps, like the service ticker. */
    private fun feed(level: Float, ms: Long, levelAtZero: Float = level) {
        repeat((ms / 100).toInt()) {
            time += 100
            silencer.sample(if (volume.value == 0) levelAtZero else level, time)
        }
    }

    @Test fun audibleAfterMutingKeepsThePhoneSilent() {
        silencer.start(time)
        assertEquals(SpeakerSilence.CHECKING, silencer.state)
        // No music yet: nothing is muted while there is nothing to compare.
        feed(silence, 2000)
        assertEquals(9, volume.value); assertTrue(volume.sets.isEmpty())
        // Music audible for the "before" window, then muted and still audible at volume 0.
        feed(music, SpeakerSilencer.BEFORE_MS + 100)
        assertEquals(0, volume.value)
        assertEquals(9, store.savedVolume)
        assertEquals(SpeakerSilence.CHECKING, silencer.state)
        feed(music, 600)
        assertEquals(SpeakerSilence.SILENCED, silencer.state)
        assertEquals(Verdict.WORKS, store.verdict)
        assertEquals(0, volume.value)
        feed(music, 5000)
        assertEquals(0, volume.value)
        // Stopping gives the saved volume back and forgets it.
        silencer.stop()
        assertEquals(9, volume.value); assertEquals(-1, store.savedVolume)
        assertEquals(SpeakerSilence.OFF, silencer.state)
        assertEquals(listOf(SpeakerSilence.CHECKING, SpeakerSilence.SILENCED, SpeakerSilence.OFF), states)
    }

    @Test fun silentAfterMutingRestoresAtOnceAndRemembersIt() {
        silencer.start(time)
        feed(music, SpeakerSilencer.BEFORE_MS + 100, levelAtZero = 0f)
        assertEquals(0, volume.value)
        feed(music, SpeakerSilencer.SETTLE_MS + SpeakerSilencer.VERIFY_MS + 100, levelAtZero = 0f)
        assertEquals("Volume restored as soon as the capture went silent", 9, volume.value)
        assertEquals(SpeakerSilence.CAPTURE_MUTED, silencer.state)
        assertEquals(Verdict.CAPTURE_MUTED, store.verdict)
        assertEquals(-1, store.savedVolume)
        silencer.stop()
        // The next session on this phone does not mute or check again, it shows the hint.
        volume.sets.clear()
        val next = SpeakerSilencer(volume, store) {}
        next.start(time)
        next.sample(music, time + 5000)
        assertEquals(SpeakerSilence.CAPTURE_MUTED, next.state)
        assertTrue(volume.sets.isEmpty())
        // Switching the setting off and on forgets the verdict and checks again.
        store.enabled = false; next.settingChanged(time)
        assertEquals(SpeakerSilence.OFF, next.state)
        store.enabled = true; store.verdict = Verdict.UNKNOWN; next.settingChanged(time)
        assertEquals(SpeakerSilence.CHECKING, next.state)
    }

    @Test fun silenceThatEndsTheCheckOnlyAfterTheWholeWindow() {
        silencer.start(time)
        feed(music, SpeakerSilencer.BEFORE_MS + 100, levelAtZero = 0f)
        // Still inside the window: undecided and still muted.
        feed(music, SpeakerSilencer.SETTLE_MS + SpeakerSilencer.VERIFY_MS - 200, levelAtZero = 0f)
        assertEquals(0, volume.value)
        assertEquals(SpeakerSilence.CHECKING, silencer.state)
        // Quiet but not digitally silent music still proves capture survives volume 0.
        feed(music, 200, levelAtZero = SpeakerSilencer.SILENT * 4)
        assertEquals(SpeakerSilence.SILENCED, silencer.state)
    }

    @Test fun aKnownGoodPhoneMutesAsSoonAsItIsLive() {
        store.verdict = Verdict.WORKS
        silencer.start(time)
        assertEquals(0, volume.value); assertEquals(9, store.savedVolume)
        assertEquals(SpeakerSilence.SILENCED, silencer.state)
        silencer.stop()
        assertEquals(9, volume.value)
    }

    @Test fun aManualVolumeChangeEndsTheManagement() {
        store.verdict = Verdict.WORKS
        silencer.start(time)
        volume.value = 4 // The user pressed volume up.
        feed(music, 200)
        assertEquals(SpeakerSilence.MANUAL, silencer.state)
        assertEquals(-1, store.savedVolume)
        silencer.stop()
        assertEquals("Never overrides the user's choice", 4, volume.value)
        assertEquals(listOf(0), volume.sets)
    }

    @Test fun aManualChangeDuringTheCheckAlsoWins() {
        silencer.start(time)
        feed(music, SpeakerSilencer.BEFORE_MS + 100)
        volume.value = 2
        feed(music, 300)
        assertEquals(SpeakerSilence.MANUAL, silencer.state)
        silencer.stop()
        assertEquals(2, volume.value)
    }

    @Test fun refusedVolumeChangeIsReportedAndNothingIsSaved() {
        volume.refuse = true
        store.verdict = Verdict.WORKS
        silencer.start(time)
        assertEquals(SpeakerSilence.UNAVAILABLE, silencer.state)
        assertEquals(-1, store.savedVolume)
        assertEquals(9, volume.value)
    }

    @Test fun disabledOrAlreadySilentPhonesAreLeftAlone() {
        store.enabled = false
        silencer.start(time)
        feed(music, 3000)
        assertEquals(SpeakerSilence.OFF, silencer.state); assertEquals(9, volume.value)
        // Switching it on while live starts the check.
        store.enabled = true
        silencer.settingChanged(time)
        assertEquals(SpeakerSilence.CHECKING, silencer.state)
        // Switching it off while muted restores at once.
        feed(music, SpeakerSilencer.BEFORE_MS + 100)
        assertEquals(0, volume.value)
        store.enabled = false
        silencer.settingChanged(time)
        assertEquals(9, volume.value); assertEquals(SpeakerSilence.OFF, silencer.state)
        silencer.stop()
        // Volume already 0 by the user's choice: nothing to manage or restore.
        volume.value = 0; store.enabled = true; volume.sets.clear()
        val quiet = SpeakerSilencer(volume, store) {}
        quiet.start(time); quiet.sample(music, time + 1000); quiet.stop()
        assertEquals(SpeakerSilence.OFF, quiet.state); assertTrue(volume.sets.isEmpty())
    }

    @Test fun aSessionKilledWhileMutedIsRepairedOnTheNextStart() {
        store.verdict = Verdict.WORKS
        silencer.start(time)
        assertEquals(0, volume.value)
        // Process killed here: no stop(). The saved volume survived in the store.
        SpeakerSilencer.restoreAfterCrash(volume, store)
        assertEquals(9, volume.value); assertEquals(-1, store.savedVolume)
        // Nothing saved, or the user already changed it: untouched.
        volume.sets.clear()
        SpeakerSilencer.restoreAfterCrash(volume, store)
        store.savedVolume = 7; volume.value = 3
        SpeakerSilencer.restoreAfterCrash(volume, store)
        assertEquals(3, volume.value); assertEquals(-1, store.savedVolume)
        assertTrue(volume.sets.isEmpty())
    }

    @Test fun samplesOutsideASessionDoNothing() {
        silencer.sample(music, time)
        silencer.stop()
        assertTrue(volume.sets.isEmpty())
        assertEquals(SpeakerSilence.OFF, silencer.state)
    }
}
