package com.karaokelink.data

import com.karaokelink.core.network.Hello
import com.karaokelink.domain.AutoLevel
import com.karaokelink.domain.BufferMode
import com.karaokelink.domain.RememberedDevice
import java.util.Base64

/**
 * Settings the main device remembers per sender device ([Hello.deviceKey]): custom name, fader,
 * bass/treble, reverb and echo sends, vocal removal, key change, buffer mode, pop & wind filter, feedback
 * suppression and auto level (never the mute), and (0.8) whether the device is banned. At most
 * [MAX_DEVICES], most recently used first; banned devices are never dropped for space. Changes are kept in memory and written by [flush] (the repository calls
 * it on its 500 ms tick and when the host stops), so dragging a slider does not write a file per
 * step. Serialized as a small versioned text format (one tab-separated line per device); the
 * Android store is SharedPreferences. Main thread only; pure, so it is unit-tested.
 */
internal class DeviceMemory(
    private val load: () -> String? = { null },
    private val save: (String) -> Unit = {}
) {
    companion object {
        const val MAX_DEVICES = 64
        private const val HEADER = "KLDEV1"
        fun validKey(key: String) = key.length == Hello.KEY_CHARS && key.all { it in '0'..'9' || it in 'a'..'f' }
        /** Clamped copy, or null for an invalid key or non-finite values. */
        fun sanitize(device: RememberedDevice): RememberedDevice? {
            if (!validKey(device.deviceId)) return null
            if (listOf(device.gain, device.bass, device.treble, device.reverb).any { !it.isFinite() }) return null
            return device.copy(name = device.name?.let(Hello::cleanName), gain = device.gain.coerceIn(0f, 2f),
                bass = device.bass.coerceIn(-12f, 12f), treble = device.treble.coerceIn(-12f, 12f),
                reverb = device.reverb.coerceIn(0f, 1f), pitch = device.pitch.coerceIn(-6, 6),
                echo = if (device.echo.isFinite()) device.echo.coerceIn(0f, 1f) else 0f)
        }
        fun encode(devices: List<RememberedDevice>): String = buildString {
            append(HEADER)
            for (d in devices) {
                val name = d.name?.let { Base64.getUrlEncoder().withoutPadding().encodeToString(it.toByteArray(Charsets.UTF_8)) } ?: ""
                append('\n').append(listOf(d.deviceId, d.gain, d.bass, d.treble, d.reverb, if (d.vocalRemoval) 1 else 0, name, d.pitch, d.bufferModeMic.key, d.bufferModeMusic.key, if (d.popFilter) 1 else 0,
                    if (d.feedback) 1 else 0, d.autoLevel.key).joinToString("\t"))
                // Only banned devices get field 14, only an echo field 15, only "Lower under
                // voices" field 16 and only the MC's microphone (0.8.8) field 17, so other lines
                // stay readable by older apps.
                val later = d.echo > 0f || d.duck || d.talkover
                if (d.banned || later) append("\t").append(if (d.banned) 1 else 0)
                if (later) append("\t").append(d.echo)
                if (d.duck || d.talkover) append("\t").append(if (d.duck) 1 else 0)
                if (d.talkover) append("\t1")
            }
        }
        /** Damaged lines are skipped; an unknown header reads as empty. 0.6 lines have no 8th
         *  field (key change): they read as the original key. Fields 9/10 (0.7) are the buffer
         *  mode as a microphone / as music; missing ones or unknown words read as auto, and a 9-field
         *  line (one mode for both kinds, a 0.7 pre-release) applies its mode to both. Field 11 is the
         *  pop & wind filter as a microphone ("0" = off); older lines without it read as on. Fields
         *  12/13 (0.8) are feedback suppression ("0" = off, anything else or missing = on) and auto
         *  level ("off" / "light" / "medium"; missing or unknown = light), both as a microphone. Field 14
         *  (0.8, only written for banned devices or with field 15) is "1" for a banned device; missing = not
         *  banned. Field 15 (0.8, only written when it is on or with field 16) is the echo send; missing or
         *  damaged = 0. Field 16 (0.8, only written when on or with field 17) is "1" for "Lower under voices" as music.
         *  Field 17 (0.8.8, only written when on) is "1" for the MC's microphone (talk-over). */
        fun decode(text: String?): List<RememberedDevice> {
            val lines = text?.split('\n') ?: return emptyList()
            if (lines.firstOrNull() != HEADER) return emptyList()
            val out = mutableListOf<RememberedDevice>()
            for (line in lines.drop(1)) {
                val f = line.split('\t')
                if (f.size !in 7..17) continue
                val name = if (f[6].isEmpty()) null else runCatching { String(Base64.getUrlDecoder().decode(f[6]), Charsets.UTF_8) }.getOrNull() ?: continue
                val pitch = if (f.size >= 8) f[7].toIntOrNull() ?: continue else 0
                val bufferMic = BufferMode.parse(f.getOrNull(8))
                val bufferMusic = if (f.size == 9) bufferMic else BufferMode.parse(f.getOrNull(9))
                val device = RememberedDevice(f[0], name, f[1].toFloatOrNull() ?: continue, f[2].toFloatOrNull() ?: continue,
                    f[3].toFloatOrNull() ?: continue, f[4].toFloatOrNull() ?: continue, f[5] == "1", pitch, bufferMic, bufferMusic,
                    popFilter = f.getOrNull(10) != "0", feedback = f.getOrNull(11) != "0",
                    autoLevel = AutoLevel.parse(f.getOrNull(12)), banned = f.getOrNull(13) == "1",
                    echo = f.getOrNull(14)?.toFloatOrNull()?.takeIf { it.isFinite() } ?: 0f, duck = f.getOrNull(15) == "1",
                    talkover = f.getOrNull(16) == "1")
                val clean = sanitize(device) ?: continue
                if (out.none { it.deviceId == clean.deviceId } && out.size < MAX_DEVICES) out += clean
            }
            return out
        }
    }
    private val entries: MutableList<RememberedDevice> = decode(runCatching(load).getOrNull()).toMutableList()
    private var dirty = false
    val devices: List<RememberedDevice> get() = entries.toList()
    fun get(device: String): RememberedDevice? = entries.find { it.deviceId == device }
    /** Moves a device to the front (just used). */
    fun touch(device: String) {
        val index = entries.indexOfFirst { it.deviceId == device }
        if (index > 0) { entries.add(0, entries.removeAt(index)); dirty = true }
    }
    fun remember(device: RememberedDevice) {
        val clean = sanitize(device) ?: return
        if (entries.firstOrNull() == clean) return
        entries.removeAll { it.deviceId == clean.deviceId }
        entries.add(0, clean)
        trim()
        dirty = true
    }
    /** Over [MAX_DEVICES]: the least recently used device that is not banned goes first. */
    private fun trim() {
        while (entries.size > MAX_DEVICES) {
            val index = entries.indexOfLast { !it.banned }.takeIf { it >= 0 } ?: entries.lastIndex
            entries.removeAt(index)
        }
    }
    fun isBanned(device: String) = get(device)?.banned == true
    /** Bans (a device without settings gets the defaults) or unbans [device]. True when it changed. */
    fun setBanned(device: String, banned: Boolean): Boolean {
        if (!validKey(device) || isBanned(device) == banned) return false
        val index = entries.indexOfFirst { it.deviceId == device }
        if (index >= 0) entries[index] = entries[index].copy(banned = banned)
        else { entries.add(0, RememberedDevice(device, null, banned = true)); trim() }
        dirty = true
        return true
    }
    fun forget(device: String): Boolean = entries.removeAll { it.deviceId == device }.also { if (it) dirty = true }
    fun flush() { if (dirty) { dirty = false; save(encode(entries)) } }
}
