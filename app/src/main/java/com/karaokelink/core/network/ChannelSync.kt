package com.karaokelink.core.network

import java.util.Locale

/**
 * Shared channel settings (docs/PROTOCOL.md "STATE / SET"): the main device is the authority and
 * does all the processing; a sender only asks for changes and shows what the main device reports.
 *
 * - Host -> sender `KL1 STATE <session> <version> <ack> muted=0|1 gain=1.00 bass=0.0 treble=0.0 reverb=0.00
 *   echo=0.00` (echo: 0.8 main devices; older ones leave it out) on every change (at most [ChannelSync.MIN_GAP_MS] apart) and every [ChannelSync.PERIOD_MS]
 *   as a snapshot. `<version>` counts the snapshots sent for the session, `<ack>` is the last SET
 *   applied.
 * - Sender -> host `KL1 SET <session> <id> [key=value ...]`: the keys the sender changed since
 *   the main device last confirmed them; `<id>` counts the sender's changes (0 = none yet: it
 *   only announces that it takes part). Repeated every 500 ms until a STATE has `ack >= id`.
 *
 * Senders that never send SET (older apps, music senders) keep local-only controls on the main
 * device; a main device that never answers with STATE (older ones) leaves the sender's sliders
 * hidden.
 */
data class SharedState(
    val muted: Boolean = false,
    /** Channel fader 0..2. */
    val gain: Float = 1f,
    /** dB, -12..12. */
    val bass: Float = 0f,
    val treble: Float = 0f,
    /** Reverb send 0..1. */
    val reverb: Float = 0f,
    /** Echo send 0..1; null when the main device does not have the echo (before 0.8). */
    val echo: Float? = null
) {
    /** The values as they go on the wire (clamped, fixed decimals), so equal states compare equal. */
    fun normalized() = SharedState(muted, round(gain.coerceIn(0f, 2f), 100f), round(bass.coerceIn(-12f, 12f), 10f),
        round(treble.coerceIn(-12f, 12f), 10f), round(reverb.coerceIn(0f, 1f), 100f), echo?.let { round(it.coerceIn(0f, 1f), 100f) })
    private fun round(value: Float, scale: Float) = Math.round(value * scale) / scale
}

/** Some of the [SharedState] keys (null = unchanged). */
data class SharedChanges(
    val muted: Boolean? = null,
    val gain: Float? = null,
    val bass: Float? = null,
    val treble: Float? = null,
    val reverb: Float? = null,
    val echo: Float? = null
) {
    val isEmpty get() = muted == null && gain == null && bass == null && treble == null && reverb == null && echo == null
    fun applyTo(state: SharedState) = SharedState(muted ?: state.muted, gain ?: state.gain, bass ?: state.bass,
        treble ?: state.treble, reverb ?: state.reverb, echo ?: state.echo).normalized()
    /** [other] wins where it has a value. */
    fun merge(other: SharedChanges) = SharedChanges(other.muted ?: muted, other.gain ?: gain, other.bass ?: bass,
        other.treble ?: treble, other.reverb ?: reverb, other.echo ?: echo)
    companion object {
        /** The keys that differ from [from] to [to]. */
        fun between(from: SharedState, to: SharedState): SharedChanges {
            val a = from.normalized(); val b = to.normalized()
            return SharedChanges(b.muted.takeIf { it != a.muted }, b.gain.takeIf { it != a.gain },
                b.bass.takeIf { it != a.bass }, b.treble.takeIf { it != a.treble }, b.reverb.takeIf { it != a.reverb },
                b.echo.takeIf { it != a.echo })
        }
    }
}

object SyncMessage {
    private const val MAX = Int.MAX_VALUE
    private fun f(value: Float, digits: Int) = String.format(Locale.ROOT, "%.${digits}f", value)
    fun state(session: Int, version: Int, ack: Int, s: SharedState): String {
        val n = s.normalized()
        return "KL1 STATE $session $version $ack muted=${if (n.muted) 1 else 0} gain=${f(n.gain, 2)} " +
            "bass=${f(n.bass, 1)} treble=${f(n.treble, 1)} reverb=${f(n.reverb, 2)}" + (n.echo?.let { " echo=${f(it, 2)}" } ?: "")
    }
    fun set(session: Int, id: Int, c: SharedChanges): String = buildString {
        append("KL1 SET $session $id")
        c.muted?.let { append(" muted=").append(if (it) 1 else 0) }
        c.gain?.let { append(" gain=").append(f(it.coerceIn(0f, 2f), 2)) }
        c.bass?.let { append(" bass=").append(f(it.coerceIn(-12f, 12f), 1)) }
        c.treble?.let { append(" treble=").append(f(it.coerceIn(-12f, 12f), 1)) }
        c.reverb?.let { append(" reverb=").append(f(it.coerceIn(0f, 1f), 2)) }
        c.echo?.let { append(" echo=").append(f(it.coerceIn(0f, 1f), 2)) }
    }
    private fun counter(text: String) = text.takeIf { it.length in 1..10 && it.all(Char::isDigit) }?.toIntOrNull()
        ?.takeIf { it in 0..MAX }
    /** key=value pairs; null when malformed, a key repeats or a number is out of range.
     *  Unknown keys are skipped (later versions may add some). */
    private fun changes(pairs: List<String>): SharedChanges? {
        var c = SharedChanges()
        val seen = mutableSetOf<String>()
        for (pair in pairs) {
            val eq = pair.indexOf('=')
            if (eq <= 0 || pair.length > 24) return null
            val key = pair.substring(0, eq); val text = pair.substring(eq + 1)
            if (!seen.add(key)) return null
            if (key == "muted") { c = c.copy(muted = when (text) { "1" -> true; "0" -> false; else -> return null }); continue }
            if (key !in setOf("gain", "bass", "treble", "reverb", "echo")) continue
            if (text.isEmpty() || text.any { !(it.isDigit() || it == '.' || it == '-') }) return null
            val value = text.toFloatOrNull()?.takeIf { it.isFinite() } ?: return null
            c = when (key) {
                "gain" -> if (value in 0f..2f) c.copy(gain = value) else return null
                "bass" -> if (value in -12f..12f) c.copy(bass = value) else return null
                "treble" -> if (value in -12f..12f) c.copy(treble = value) else return null
                "echo" -> if (value in 0f..1f) c.copy(echo = value) else return null
                else -> if (value in 0f..1f) c.copy(reverb = value) else return null
            }
        }
        return c
    }
    data class State(val version: Int, val ack: Int, val state: SharedState)
    data class Set(val session: Int, val id: Int, val changes: SharedChanges)
    /** A STATE for [session] with all five values (and the echo from 0.8 main devices). */
    fun parseState(parts: List<String>, session: Int): State? {
        if (parts.size < 10 || parts.size > 16 || parts[0] != "KL1" || parts[1] != "STATE" || session == 0) return null
        if (parts[2].toIntOrNull() != session) return null
        val version = counter(parts[3]) ?: return null
        val ack = counter(parts[4]) ?: return null
        val c = changes(parts.drop(5)) ?: return null
        if (c.muted == null || c.gain == null || c.bass == null || c.treble == null || c.reverb == null) return null
        return State(version, ack, c.applyTo(SharedState()))
    }
    /** A SET (any session; the caller checks it against the sender's address). */
    fun parseSet(parts: List<String>): Set? {
        if (parts.size < 4 || parts.size > 12 || parts[0] != "KL1" || parts[1] != "SET") return null
        val session = parts[2].toIntOrNull()?.takeIf { it > 0 } ?: return null
        val id = counter(parts[3]) ?: return null
        return Set(session, id, changes(parts.drop(4)) ?: return null)
    }
}

/**
 * Main device: the shared settings of one channel. The mixer values are the truth; [outgoing]
 * turns them into STATE messages, [receive] takes a sender's SET.
 */
internal class ChannelSync {
    companion object {
        /** At most 10 STATE per second while the main device's slider moves. */
        const val MIN_GAP_MS = 100L
        /** Snapshot for a sender that missed one. */
        const val PERIOD_MS = 3000L
    }
    /** The sender takes part (it sent SET at least once). */
    var synced = false
        private set
    /** The mute came from the sender's own button ("Mic off"). */
    var mutedBySender = false
        private set
    private var version = 0
    private var ack = 0
    private var sent: SharedState? = null
    private var sentAt = 0L
    /** A STATE is owed (a SET to confirm). */
    private var due = false

    /** A sender's SET: the changes to apply, or null for a repeat of one already applied. */
    fun receive(id: Int, changes: SharedChanges): SharedChanges? {
        synced = true; due = true
        if (id <= ack) return null
        ack = id
        changes.muted?.let { mutedBySender = it }
        return changes
    }
    /** A SET confirmed but not applied (a banned device): the next STATE acknowledges [id]. */
    fun acknowledge(id: Int) {
        synced = true; due = true
        if (id > ack) ack = id
    }
    /** The main device's own mute button. */
    fun hostMuted() { mutedBySender = false }
    /** The STATE to send now for [state] (the mixer's values), or null. */
    fun outgoing(session: Int, state: SharedState, now: Long): String? {
        if (!synced) return null
        val current = state.normalized()
        if (!current.muted) mutedBySender = false
        val changed = current != sent
        if (changed && sent != null && now - sentAt < MIN_GAP_MS) return null
        if (!changed && !due && now - sentAt < PERIOD_MS) return null
        if (changed) version = if (version < Int.MAX_VALUE) version + 1 else version
        sent = current; sentAt = now; due = false
        return SyncMessage.state(session, version, ack, current)
    }
    /** A change is waiting for [MIN_GAP_MS] to pass. */
    fun waiting(state: SharedState) = synced && state.normalized() != sent
}

/**
 * Sender: the main device's settings for this phone's channel, as shown on its screen, and the
 * changes the user asked for that the main device has not confirmed yet.
 */
internal class SenderSync {
    companion object {
        /** At most 10 SET per second while a slider moves (plus the final value). */
        const val MIN_GAP_MS = 100L
    }
    /** The main device sent STATE: it takes the requests (else the sliders stay hidden). */
    var supported = false
        private set
    /** What the screen shows: the host's state with this phone's unconfirmed requests on top. */
    var state = SharedState()
        private set
    private var host = SharedState()
    private var id = 0
    private var pending = SharedChanges()
    private var version = -1
    private var sentAt = Long.MIN_VALUE / 2
    private var sentId = -1

    /** The user moved a control. */
    fun request(changes: SharedChanges) {
        if (changes.isEmpty) return
        id = if (id < Int.MAX_VALUE) id + 1 else id
        pending = pending.merge(changes)
        state = pending.applyTo(host)
    }
    /** The SET to send now, or null: a new request at most every [MIN_GAP_MS]; [repeat] (every
     *  500 ms tick) also resends an unconfirmed one, or the announcement until a STATE came. */
    fun outgoing(session: Int, now: Long, repeat: Boolean = false): String? {
        val unconfirmed = !pending.isEmpty || !supported
        val fresh = id != sentId
        if (!(fresh && now - sentAt >= MIN_GAP_MS) && !(repeat && unconfirmed)) return null
        sentAt = now; sentId = id
        return SyncMessage.set(session, id, pending)
    }
    /** A request is waiting for [MIN_GAP_MS] to pass. */
    val waiting get() = id != sentId
    /** A STATE from the chosen main device; returns true when [state] changed. Older or
     *  reordered snapshots are ignored; requests not yet confirmed stay on screen. */
    fun receive(message: SyncMessage.State): Boolean {
        if (message.version < version) return false
        version = message.version; supported = true
        host = message.state
        if (message.ack >= id) pending = SharedChanges()
        val before = state
        state = pending.applyTo(host)
        return state != before
    }
    /** Host value without this phone's pending request (a mute the host applied). */
    val hostState get() = host
    fun reset() {
        supported = false; state = SharedState(); host = SharedState(); id = 0; pending = SharedChanges()
        version = -1; sentAt = Long.MIN_VALUE / 2; sentId = -1
    }
}
