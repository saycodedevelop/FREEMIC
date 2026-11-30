package com.karaokelink.core.network

import java.nio.ByteBuffer
import java.nio.charset.CharacterCodingException
import java.nio.charset.CodingErrorAction
import java.security.MessageDigest
import java.util.Base64

/**
 * Sender identity after ACCEPT (0.6+, docs/PROTOCOL.md):
 * `KL1 HELLO <session> <deviceId> <base64url(utf8 name)>`. The device id is a stable random id
 * (8..64 of `A-Z a-z 0-9 - _`); a main device only keeps and shows [deviceKey] of it. Rules
 * match desktop/src-tauri/src/devices.rs. Pure: unit tested.
 */
internal object Hello {
    /** Longest display name in characters (code points); longer names are cut. */
    const val MAX_NAME_CHARS = 32
    /** Longest base64url name field accepted (128 bytes of UTF-8). */
    const val MAX_NAME_FIELD = 172
    /** Hex characters of the SHA-256 device key. */
    const val KEY_CHARS = 12
    /** How often a sender sends HELLO after ACCEPT (UDP may drop one): now and the next ticks. */
    const val REPEATS = 3

    data class Parsed(val session: Int, val device: String, val name: String?)

    fun validDeviceId(id: String) = id.length in 8..64 && id.all { it in 'a'..'z' || it in 'A'..'Z' || it in '0'..'9' || it == '-' || it == '_' }

    /** First [KEY_CHARS] hex characters of SHA-256(device id). */
    fun deviceKey(id: String): String = MessageDigest.getInstance("SHA-256").digest(id.toByteArray(Charsets.UTF_8))
        .take(KEY_CHARS / 2).joinToString("") { "%02x".format(it.toInt() and 0xff) }

    private fun invisible(cp: Int) = Character.getType(cp) == Character.CONTROL.toInt() ||
        cp in 0x200b..0x200f || cp in 0x202a..0x202e || cp in 0x2060..0x2069 || cp == 0xfeff
    private fun space(cp: Int) = Character.isWhitespace(cp) || Character.isSpaceChar(cp)

    /** Control and bidi/zero-width characters removed, whitespace collapsed, trimmed, cut to
     *  [MAX_NAME_CHARS] code points. Null when nothing is left. */
    fun cleanName(raw: String): String? {
        val out = StringBuilder()
        var pendingSpace = false
        var count = 0
        for (cp in raw.codePoints()) {
            if (space(cp)) { pendingSpace = out.isNotEmpty(); continue }
            if (invisible(cp)) continue
            if (count == MAX_NAME_CHARS) break
            if (pendingSpace) {
                if (count + 1 == MAX_NAME_CHARS) break
                out.append(' '); count++; pendingSpace = false
            }
            out.appendCodePoint(cp); count++
        }
        return out.toString().trimEnd().ifEmpty { null }
    }

    fun encodeName(name: String): String =
        Base64.getUrlEncoder().withoutPadding().encodeToString((cleanName(name) ?: "").toByteArray(Charsets.UTF_8))

    /** The sender's message; [deviceId] must be valid, the name is cleaned. An empty name is
     *  sent as one space ("IA"), which the main device reads as "no name". */
    fun message(session: Int, deviceId: String, name: String) =
        "KL1 HELLO $session $deviceId ${encodeName(name).ifEmpty { "IA" }}"

    /** Null when malformed (the whole message is ignored). */
    fun parse(parts: List<String>): Parsed? {
        if (parts.size != 5 || parts[0] != "KL1" || parts[1] != "HELLO") return null
        val session = parts[2].toIntOrNull()?.takeIf { it > 0 } ?: return null
        if (!validDeviceId(parts[3])) return null
        val field = parts[4]
        if (field.isEmpty() || field.length > MAX_NAME_FIELD) return null
        val bytes = try { Base64.getUrlDecoder().decode(field) } catch (_: IllegalArgumentException) { return null }
        val text = try {
            Charsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT)
                .onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(bytes)).toString()
        } catch (_: CharacterCodingException) { return null }
        return Parsed(session, deviceKey(parts[3]), cleanName(text))
    }
}
