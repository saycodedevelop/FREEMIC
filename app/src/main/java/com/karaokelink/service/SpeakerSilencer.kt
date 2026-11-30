package com.karaokelink.service

import android.content.Context
import android.media.AudioManager
import com.karaokelink.domain.SpeakerSilence

/**
 * Keeps a music sender's own speaker quiet while its playback is captured ("Silence this phone
 * while sending", default on). Main thread only; Android access goes through [Volume] and
 * [Store], so the logic is unit-tested with fakes.
 *
 * Android does not document whether AudioPlaybackCapture taps audio before or after the media
 * volume, so the silencer verifies it on this phone: once captured music is audible, it saves
 * STREAM_MUSIC, sets it to 0 and watches the capture level. Still audible -> keep it at 0
 * ([SpeakerSilence.SILENCED]). Digital silence for the whole check -> this phone captures after
 * the volume: restore it at once and show [SpeakerSilence.CAPTURE_MUTED]. The verdict is stored
 * per phone; switching the setting off and on again checks again.
 *
 * The saved volume is persisted before muting and cleared after restoring, so a session that
 * did not end cleanly (process killed) is repaired by [restoreAfterCrash] on the next start. A
 * volume change by the user during the session ends the management: nothing is restored then.
 */
class SpeakerSilencer(
    private val volume: Volume,
    private val store: Store,
    private val onState: (SpeakerSilence) -> Unit
) {
    /** STREAM_MUSIC access. [set] returns false when the phone refuses the change. */
    interface Volume {
        fun current(): Int
        fun set(value: Int): Boolean
    }
    /** Persistent settings and state (SharedPreferences in the app). */
    interface Store {
        var enabled: Boolean
        /** Volume to restore, or -1 when nothing is being managed. Must persist synchronously. */
        var savedVolume: Int
        var verdict: Verdict
    }
    enum class Verdict { UNKNOWN, WORKS, CAPTURE_MUTED }
    private enum class Phase { IDLE, WAIT_AUDIO, VERIFY, HOLD }
    companion object {
        /** RMS that counts as music playing (about -50 dBFS). */
        const val AUDIBLE = 0.003f
        /** RMS at or below which the capture counts as silenced (about -66 dBFS). */
        const val SILENT = 0.0005f
        /** Audible music needed before muting, so the check compares like with like. */
        const val BEFORE_MS = 300L
        /** Ignored after muting: capture buffers still hold audio from before. */
        const val SETTLE_MS = 300L
        /** Length of the check after muting. */
        const val VERIFY_MS = 1500L

        /** Restores a volume left at 0 by a session that did not end cleanly. */
        fun restoreAfterCrash(volume: Volume, store: Store) {
            val saved = store.savedVolume
            if (saved < 0) return
            // Only if it is still our 0: a later change by the user wins.
            if (volume.current() == 0) volume.set(saved)
            store.savedVolume = -1
        }
    }

    var state: SpeakerSilence = SpeakerSilence.OFF
        private set
    private var phase = Phase.IDLE
    private var live = false
    private var saved = -1
    private var audibleSince = -1L
    private var mutedAt = 0L

    /** The music session went live (connected to a main device). */
    fun start(now: Long) {
        live = true
        begin(now)
    }

    /** The session ended (stop, disconnect, consent revoked, service destroyed): restore. */
    fun stop() {
        live = false
        release(SpeakerSilence.OFF)
    }

    /** The setting changed (see [SpeakerPreferences.choose]): apply it to a live session. */
    fun settingChanged(now: Long) {
        if (!store.enabled) release(SpeakerSilence.OFF)
        else if (live && phase == Phase.IDLE) begin(now)
    }

    /** Every ~100 ms while live: RMS of the latest captured audio. */
    fun sample(level: Float, now: Long) {
        if (!live) return
        if ((phase == Phase.VERIFY || phase == Phase.HOLD) && volume.current() != 0) {
            // Changed by hand (buttons, settings, another app): leave it exactly as it is now.
            saved = -1; store.savedVolume = -1
            phase = Phase.IDLE; publish(SpeakerSilence.MANUAL)
            return
        }
        when (phase) {
            Phase.WAIT_AUDIO -> {
                if (level < AUDIBLE) { audibleSince = -1; return }
                if (audibleSince < 0) audibleSince = now
                if (now - audibleSince >= BEFORE_MS) mute(now, Phase.VERIFY)
            }
            Phase.VERIFY -> {
                if (now - mutedAt < SETTLE_MS) return
                if (level > SILENT) {
                    store.verdict = Verdict.WORKS
                    phase = Phase.HOLD; publish(SpeakerSilence.SILENCED)
                } else if (now - mutedAt >= SETTLE_MS + VERIFY_MS) {
                    // Silent at volume 0 while music was audible just before: capture follows
                    // the volume on this phone. Give the sound back now.
                    store.verdict = Verdict.CAPTURE_MUTED
                    release(SpeakerSilence.CAPTURE_MUTED)
                }
            }
            else -> Unit
        }
    }

    private fun begin(now: Long) {
        release(SpeakerSilence.OFF)
        if (!store.enabled) return
        when {
            store.verdict == Verdict.CAPTURE_MUTED -> publish(SpeakerSilence.CAPTURE_MUTED)
            // Already silent by the user's choice: nothing to manage or to restore.
            volume.current() == 0 -> Unit
            store.verdict == Verdict.WORKS -> mute(now, Phase.HOLD)
            else -> { phase = Phase.WAIT_AUDIO; audibleSince = -1; publish(SpeakerSilence.CHECKING) }
        }
    }

    private fun mute(now: Long, next: Phase) {
        val previous = volume.current()
        if (previous == 0) { phase = Phase.IDLE; publish(SpeakerSilence.OFF); return }
        // Persist first: if the process dies right after muting, the next start restores it.
        store.savedVolume = previous
        if (!volume.set(0) || volume.current() != 0) {
            if (volume.current() != previous) volume.set(previous)
            store.savedVolume = -1
            phase = Phase.IDLE; publish(SpeakerSilence.UNAVAILABLE)
            return
        }
        saved = previous; mutedAt = now
        phase = next
        publish(if (next == Phase.HOLD) SpeakerSilence.SILENCED else SpeakerSilence.CHECKING)
    }

    /** Gives the saved volume back (if still our 0) and stops managing. */
    private fun release(next: SpeakerSilence) {
        if (saved >= 0) {
            if (volume.current() == 0) volume.set(saved)
            saved = -1
            store.savedVolume = -1
        }
        phase = Phase.IDLE; audibleSince = -1
        publish(next)
    }

    private fun publish(value: SpeakerSilence) {
        if (state == value) return
        state = value
        onState(value)
    }
}

/** STREAM_MUSIC through AudioManager; no UI flag, refusals reported as false. */
class AndroidVolume(context: Context) : SpeakerSilencer.Volume {
    private val audio = context.getSystemService(AudioManager::class.java)
    override fun current(): Int = audio?.getStreamVolume(AudioManager.STREAM_MUSIC) ?: 0
    override fun set(value: Int): Boolean {
        val manager = audio ?: return false
        if (manager.isVolumeFixed) return false
        return try {
            manager.setStreamVolume(AudioManager.STREAM_MUSIC, value, 0); true
        } catch (_: SecurityException) { false } // Do Not Disturb policy, restricted profiles.
    }
}

/** The silencer's settings in SharedPreferences ("karaokelink-speaker"). */
class SpeakerPreferences(context: Context) : SpeakerSilencer.Store {
    companion object {
        const val FILE = "karaokelink-speaker"
        const val ENABLED = "silencePhone"
    }
    val preferences = context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)!!
    /** The toggle. Switching it on forgets this phone's verdict, so the next session checks again. */
    fun choose(value: Boolean) {
        val edit = preferences.edit().putBoolean(ENABLED, value)
        if (value) edit.putString("verdict", SpeakerSilencer.Verdict.UNKNOWN.name)
        edit.apply()
    }
    override var enabled: Boolean
        get() = preferences.getBoolean(ENABLED, true)
        set(value) { preferences.edit().putBoolean(ENABLED, value).apply() }
    override var savedVolume: Int
        get() = preferences.getInt("savedVolume", -1)
        // commit(): the value must be on disk before the volume changes.
        set(value) { preferences.edit().putInt("savedVolume", value).commit() }
    override var verdict: SpeakerSilencer.Verdict
        get() = runCatching { SpeakerSilencer.Verdict.valueOf(preferences.getString("verdict", null) ?: "") }
            .getOrDefault(SpeakerSilencer.Verdict.UNKNOWN)
        set(value) { preferences.edit().putString("verdict", value.name).apply() }
}
