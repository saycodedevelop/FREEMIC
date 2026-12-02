package com.karaokelink.core.network

/**
 * Audio transport (0.8.3, docs/PROTOCOL.md "CODECS / CODEC"). A sender that can encode Opus
 * announces `KL1 CODECS <session> OPUS` after it was accepted; the main device chooses the format
 * of the channel and answers `KL1 CODEC <session> PCM` or `KL1 CODEC <session> OPUS <ms> <kbps>`.
 * Every audio packet names its own format, so a switch needs no further handshake. Older senders
 * (and the web microphone) never announce and stay on PCM; older main devices never answer, so the
 * sender keeps sending PCM. A 0.8.7 sender also announces `RED` and is asked for
 * `OPUS <ms> <kbps> RED`: every packet carries the previous one too (format 3). The same rules as
 * the PC (desktop/src-tauri/src/codec.rs).
 */
enum class TransportMode(val key: String) {
    /** PCM; a channel with frequent dropouts (in [HostCodec.BAD_WINDOWS] of the last
     *  [HostCodec.RECENT_WINDOWS] 5 s windows) switches to Opus 10 ms for the rest of its session. */
    AUTO("auto"),
    /** PCM for everyone: the lowest delay. */
    LOW("low"),
    /** Opus 10 ms for every sender that can: ~1/6 of the bytes, half the packets, ~7.5 ms more delay. */
    SAVE("save");
    companion object { fun parse(value: String?) = entries.find { it.key == value } ?: AUTO }
}
enum class MusicQuality(val key: String) {
    STANDARD("standard"), HIGH("high");
    companion object { fun parse(value: String?) = entries.find { it.key == value } ?: STANDARD }
}
/** [kbps] 0 = PCM, else Opus at that bitrate in packets of [ms] (5 or 10); [red] (0.8.7): every
 *  packet carries the previous one too (format 3). */
data class Codec(val kbps: Int, val ms: Int = 5, val red: Boolean = false) {
    val opus get() = kbps > 0
    /** Byte 23 of the channel's packets in this format. */
    val format get() = if (!opus) 1 else if (red) 3 else 2
    fun message(session: Int) =
        if (opus) "KL1 CODEC $session OPUS $ms $kbps" + (if (red) " RED" else "") else "KL1 CODEC $session PCM"
    companion object { val PCM = Codec(0) }
}
/** `KL1 CODECS <id> OPUS [RESEND] [RED]` from a sender: RESEND (0.8.5) resends missing PCM packets
 *  on request; RED (0.8.7) attaches the previous packet when asked, and its resend covers Opus too. */
data class CodecAnnouncement(val id: Int, val resend: Boolean = false, val red: Boolean = false)
object CodecMessage {
    /** 0.8.5 adds RESEND: this sender sends missing PCM packets again on request; 0.8.7 adds RED:
     *  it attaches the previous packet when asked, and resends Opus packets too (older main devices
     *  skip the words). */
    fun announce(session: Int) = "KL1 CODECS $session OPUS RESEND RED"
    /** `KL1 CODEC <session> PCM` or `KL1 CODEC <session> OPUS <ms> <kbps> [RED]` for [session]; null otherwise. */
    fun parse(parts: List<String>, session: Int): Codec? {
        if (parts.size < 4 || parts[0] != "KL1" || parts[1] != "CODEC" || session == 0 || parts[2].toIntOrNull() != session) return null
        return when {
            parts[3] == "PCM" && parts.size == 4 -> Codec.PCM
            parts[3] == "OPUS" && (parts.size == 6 || parts.size == 7 && parts[6] == "RED") -> {
                val ms = parts[4].toIntOrNull()?.takeIf { it == 5 || it == 10 } ?: return null
                val kbps = parts[5].toIntOrNull()?.takeIf { it in 16..510 } ?: return null
                Codec(kbps, ms, red = parts.size == 7)
            }
            else -> null
        }
    }
    /** Opus bitrate in kbit/s: microphones 64; music 96 / 128 mono, 160 / 256 stereo (Standard / High). */
    fun bitrate(music: Boolean, stereo: Boolean, quality: MusicQuality) = when {
        !music -> 64
        !stereo -> if (quality == MusicQuality.HIGH) 128 else 96
        else -> if (quality == MusicQuality.HIGH) 256 else 160
    }
}

/** Sender: announces Opus every [ANNOUNCE_MS] until the main device answers, at most [MAX_ANNOUNCE] times. */
internal class SenderCodec {
    companion object {
        const val ANNOUNCE_MS = 2000L
        const val MAX_ANNOUNCE = 10
    }
    private var heard = false
    private var sent = 0
    private var sentAt = Long.MIN_VALUE / 2
    fun reset() { heard = false; sent = 0; sentAt = Long.MIN_VALUE / 2 }
    /** The announcement due at [now], or null. */
    fun tick(session: Int, now: Long): String? {
        if (heard || session == 0 || sent >= MAX_ANNOUNCE || now - sentAt < ANNOUNCE_MS) return null
        sent++; sentAt = now
        return CodecMessage.announce(session)
    }
    /** A CODEC for [session]: the format to send from now on. */
    fun receive(parts: List<String>, session: Int): Codec? = CodecMessage.parse(parts, session)?.also { heard = true }
}

/** Main device: one session's transport (mirrors codec.rs CodecSync). */
internal class HostCodec {
    companion object {
        /** Resend interval while the channel's packets are not in the wanted format yet. */
        const val RETRY_MS = 500L
        const val MAX_TRIES = 20
        /** Auto: a window with at least [LOSS_LIMIT] concealed 5 ms blocks (1 %) is a bad window;
         *  [BAD_WINDOWS] of the last [RECENT_WINDOWS] (30 s, the current one included) switch the
         *  channel to Opus. 0.8.7: one bad window did before, so a single Wi-Fi stall switched it. */
        const val LOSS_WINDOW_MS = 5000L
        const val LOSS_LIMIT = 10
        const val RECENT_WINDOWS = 6
        const val BAD_WINDOWS = 3
    }
    var capable = false
        private set
    /** The sender also announced RED (0.8.7): Opus with the previous packet attached. */
    var red = false
        private set
    /** Auto: this session had frequent dropouts (stays on Opus until the sender reconnects). */
    var struggling = false
        private set
    private var due = false
    private var sent: Codec? = null
    private var sentAt = 0L
    private var tries = 0
    private var windowStart: Long? = null
    private var windowMissing = 0
    /** Bad windows among the last completed ones (newest in bit 0). */
    private var recent = 0
    private var lastMissing: Int? = null

    /** `KL1 CODECS <session> OPUS [RED]` from the session's sender. */
    fun announce(red: Boolean = false) { capable = true; this.red = red; due = true }
    /** Auto: the playout's running count of concealed blocks (it may start over). */
    fun observe(missing: Int, now: Long) {
        val added = lastMissing?.let { if (missing >= it) missing - it else 0 } ?: 0
        lastMissing = missing
        val start = windowStart ?: now.also { windowStart = it }
        if (now - start >= LOSS_WINDOW_MS) {
            val bad = if (windowMissing >= LOSS_LIMIT) 1 else 0
            recent = ((recent shl 1) or bad) and ((1 shl (RECENT_WINDOWS - 1)) - 1)
            windowStart = now; windowMissing = 0
        }
        windowMissing += added
        val current = if (windowMissing >= LOSS_LIMIT) 1 else 0
        if (Integer.bitCount(recent) + current >= BAD_WINDOWS) struggling = true
    }
    fun wanted(mode: TransportMode, quality: MusicQuality, music: Boolean, stereo: Boolean): Codec {
        val opus = Codec(CodecMessage.bitrate(music, stereo, quality), 10, red)
        return when {
            !capable || mode == TransportMode.LOW -> Codec.PCM
            mode == TransportMode.SAVE -> opus
            struggling -> opus
            else -> Codec.PCM
        }
    }
    /** The CODEC message due now: on a change, in answer to CODECS, and every [RETRY_MS] while the
     *  packets ([format]: byte 23 of the last one, 0 = none yet) are not in the wanted format. */
    fun outgoing(session: Int, wanted: Codec, format: Int, now: Long): String? {
        if (!capable) return null
        val retry = format != 0 && format != wanted.format && tries < MAX_TRIES && sent != null && now - sentAt >= RETRY_MS
        if (sent != wanted) tries = 0
        else if (!due && !retry) return null
        due = false; sent = wanted; sentAt = now; tries++
        return wanted.message(session)
    }
}
