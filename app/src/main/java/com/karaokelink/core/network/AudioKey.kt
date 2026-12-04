package com.karaokelink.core.network

import java.util.Base64

/**
 * Encrypted audio (0.9.1, docs/PROTOCOL.md "KEY: encrypted audio"). After ACCEPT the sender offers a
 * fresh X25519 public key, `KL1 KEY <session> <base64url(32 bytes)>`, at once and with every PING
 * until the main device answers with its own public key in the same message. Both sides then derive
 * the session's audio key natively (app/src/main/cpp/PacketCrypto.h) and every audio packet is
 * encrypted (KLE1). Older main devices ignore the word (neither PING nor BYE): after
 * [SenderKey.MAX_OFFERS] offers the sender stops asking and its audio stays plain, as before.
 */
object KeyMessage {
    const val KEY_BYTES = 32
    /** Unpadded base64url of 32 bytes. */
    private const val KEY_CHARS = 43
    fun of(session: Int, publicKey: ByteArray) =
        "KL1 KEY $session " + Base64.getUrlEncoder().withoutPadding().encodeToString(publicKey)
    /** The public key of `KL1 KEY <session> <key>` (exactly 4 parts, 32 bytes) for [session], else null. */
    fun parse(parts: List<String>, session: Int): ByteArray? {
        if (parts.size != 4 || parts[0] != "KL1" || parts[1] != "KEY" || session == 0 || parts[2].toIntOrNull() != session) return null
        if (parts[3].length != KEY_CHARS) return null
        val key = try { Base64.getUrlDecoder().decode(parts[3]) } catch (_: IllegalArgumentException) { return null }
        return key.takeIf { it.size == KEY_BYTES }
    }
}

/** Sender: this session's key pair and its offer to the main device. [fill] writes random bytes. */
internal class SenderKey(private val fill: (ByteArray) -> Unit) {
    companion object {
        /** Offers per session (one with ACCEPT, then one per 500 ms PING: about 10 s). */
        const val MAX_OFFERS = 20
    }
    enum class State {
        /** No session. */
        NONE,
        /** Offered, no answer yet (the native sender holds its audio back for up to 1 s, then sends plain). */
        OFFERED,
        /** The main device answered: every packet is encrypted. */
        ENCRYPTED,
        /** No answer after [MAX_OFFERS] offers: an older main device, the audio stays plain. */
        PLAIN
    }
    var state = State.NONE
        private set
    /** For the sender screen: null while unknown, then whether the audio is encrypted. */
    val encrypted: Boolean? get() = when (state) { State.ENCRYPTED -> true; State.PLAIN -> false; else -> null }
    private var session = 0
    private var secret: ByteArray? = null
    private var offer: String? = null
    private var offers = 0

    /** A new [session]: a fresh secret, whose public key [publicKey] computes (native). The first offer. */
    fun start(session: Int, publicKey: (ByteArray) -> ByteArray?): String? {
        reset()
        val own = ByteArray(KeyMessage.KEY_BYTES).also(fill)
        val public = publicKey(own)?.takeIf { it.size == KeyMessage.KEY_BYTES }
        if (session == 0 || public == null) { own.fill(0); state = State.PLAIN; return null }
        this.session = session; secret = own; offer = KeyMessage.of(session, public); state = State.OFFERED
        return tick()
    }
    /** The offer again (with each PING) until answered; after [MAX_OFFERS] the session stays plain. */
    fun tick(): String? {
        if (state != State.OFFERED) return null
        if (offers >= MAX_OFFERS) { wipe(); state = State.PLAIN; return null }
        offers++
        return offer
    }
    /**
     * `KL1 KEY` from the chosen main device: [install] derives and installs the audio key from this
     * session's secret and the main device's public key (native). The first answer that installs
     * counts (a bad key is ignored and the offer goes on); true when the state changed.
     */
    fun receive(parts: List<String>, install: (ByteArray, ByteArray) -> Boolean): Boolean {
        if (state != State.OFFERED) return false
        val host = KeyMessage.parse(parts, session) ?: return false
        val own = secret ?: return false
        if (!install(own, host)) return false
        wipe(); state = State.ENCRYPTED
        return true
    }
    fun reset() { wipe(); state = State.NONE; session = 0; offer = null; offers = 0 }
    private fun wipe() { secret?.fill(0); secret = null }
}
