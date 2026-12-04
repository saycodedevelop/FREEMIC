package com.karaokelink.core.network

import com.karaokelink.domain.ChannelKind
import java.net.InetAddress
import java.security.SecureRandom

/** Main-thread host control table; each microphone owns a distinct native mixer slot. */
internal class HostSessions(
    private val now: () -> Long,
    /** Reserves a native mixer slot: session id, sender IPv4, stereo music layout. */
    private val allow: (Int, String, Boolean) -> Boolean,
    private val remove: (Int) -> Unit,
    /** Devices refused for a while after a disconnect with a block (owned by the repository). */
    private val cooldowns: Cooldowns = Cooldowns(now),
    /** 0.9.1 (`KL1 KEY`): installs session [Int]'s audio key from the sender's public key (native, with a
     *  fresh secret of this side) and returns this side's public key; null when refused. */
    private val agree: (Int, ByteArray) -> ByteArray? = { _, _ -> null },
    private val send: (String, InetAddress, Int) -> Unit
) {
    companion object {
        /** Hard cap: every extra mic adds ~200 UDP packets/s on the Wi-Fi. Keep equal to Engine.cpp MaxPeers. */
        const val MAX_MICROPHONES = 8
        const val TIMEOUT_MS = 4000L
        /** Sender CONNECT. A microphone keeps the exact 0.4 message, so 0.4.x hosts accept it.
         *  [stereo] asks a 0.6+ host for 984-byte stereo music packets (docs/PROTOCOL.md). */
        fun connectMessage(nonce: String, kind: ChannelKind, stereo: Boolean = false) = when {
            kind != ChannelKind.MUSIC -> "KL1 CONNECT $nonce"
            stereo -> "KL1 CONNECT $nonce MUSIC STEREO"
            else -> "KL1 CONNECT $nonce MUSIC"
        }
        /** Longest block in seconds (docs/PROTOCOL.md "KICK and cooldowns"). */
        const val MAX_BLOCK_SECONDS = 3600
        /** A kicked session's PING/SET/HELLO is answered with KICK for at least this long. */
        const val KICK_ANSWER_MS = 10_000L
        /** 0.8+: the main device removed session [id]; it may rejoin in [seconds] (0: at once). */
        fun kickMessage(id: Int, seconds: Int) = "KL1 KICK $id $seconds"
        /** 0.8+: CONNECT refused during a cooldown. Every older sender reads it as FULL. */
        fun blockedMessage(nonce: String, seconds: Int) = "KL1 FULL $nonce BLOCKED $seconds"
    }
    private data class Peer(val id: Int, val ip: InetAddress, val port: Int, val nonce: String, val kind: ChannelKind,
                            val stereo: Boolean, var seen: Long, var device: String? = null, var name: String? = null,
                            var paused: Int = 0, var rssi: Int? = null,
                            /** 0.9.1: the public keys of the session's key agreement (the first KEY counts). */
                            var senderKey: ByteArray? = null, var hostKey: ByteArray? = null)
    /** A live channel as the mixer UI needs it. [stereo]: music that negotiated stereo.
     *  [device] ([Hello.deviceKey]) and [name] once the sender sent HELLO (0.6+). [paused] and [rssi]
     *  from its `KL1 HEALTH` (0.8.5): blocks missing from pauses in what it sent, its Wi-Fi signal. */
    data class Session(val id: Int, val kind: ChannelKind, val address: String, val stereo: Boolean = false,
                       val device: String? = null, val name: String? = null, val paused: Int = 0, val rssi: Int? = null)
    private val peers = mutableListOf<Peer>()
    /** Sessions removed with KICK: their PING/SET/HELLO is answered with KICK until [answerUntil]. */
    private data class Kicked(val id: Int, val ip: InetAddress, val port: Int, val device: String?, val answerUntil: Long)
    private val kicked = mutableListOf<Kicked>()
    private val random = SecureRandom()
    /** `KL1 SET` from microphone senders ([SyncMessage]), oldest first. */
    private val setRequests = mutableListOf<SyncMessage.Set>()
    /** Opus announcements (`KL1 CODECS <id> OPUS [RESEND] [RED]`, 0.8.3) since [takeCodecAnnouncements]. */
    private val codecAnnouncements = mutableListOf<CodecAnnouncement>()
    val size get() = peers.size
    /** Live channels in connection order. */
    val sessions: List<Session> get() = peers.map { Session(it.id, it.kind, it.ip.hostAddress ?: "", it.stereo, it.device, it.name, it.paused, it.rssi) }

    fun receive(parts: List<String>, ip: InetAddress, port: Int) {
        if (parts.size < 3 || parts[0] != "KL1") return
        expire()
        // STEREO is only answered to a sender that asked for it: 0.5.0 senders accept exactly
        // `KL1 ACCEPT <nonce> <id>` and never send the 5-part CONNECT.
        val stereo = parts.size == 5 && parts[3] == "MUSIC" && parts[4] == "STEREO"
        val kind = when {
            parts[1] != "CONNECT" -> null
            parts.size == 3 -> ChannelKind.MIC
            parts.size == 4 && parts[3] == "MUSIC" -> ChannelKind.MUSIC
            stereo -> ChannelKind.MUSIC
            else -> null
        }
        if (parts[1] == "CONNECT") {
            if (kind == null || parts[2].length !in 1..32) return
            // A retry (same address, port, nonce, kind and layout) gets the same session back.
            var peer = peers.find { it.ip == ip && it.port == port && it.nonce == parts[2] && it.kind == kind && it.stereo == stereo }
            if (peer == null) {
                // A device in a cooldown is refused, with the time left (old senders see FULL).
                cooldowns.remaining(ip)?.let { send(blockedMessage(parts[2], it), ip, port); return }
                if (peers.size >= MAX_MICROPHONES) { send("KL1 FULL ${parts[2]}", ip, port); return }
                var id: Int
                do { id = random.nextInt(Int.MAX_VALUE - 1) + 1 } while (peers.any { it.id == id })
                if (!allow(id, ip.hostAddress!!, stereo)) return
                peer = Peer(id, ip, port, parts[2], kind, stereo, now()); peers += peer
            }
            peer.seen = now()
            send("KL1 ACCEPT ${peer.nonce} ${peer.id}" + if (peer.stereo) " STEREO" else "", ip, port)
        } else if (parts[1] == "HELLO") {
            // `KL1 HELLO <id> <deviceId> <base64url(name)>` after ACCEPT. No reply. A session keeps
            // the first device it announced; repeats only refresh the name. (0.5 hosts drop it in
            // the branch below: neither PING nor BYE.)
            val hello = Hello.parse(parts) ?: return
            val peer = peers.find { it.id == hello.session && it.ip == ip && it.port == port }
                ?: return answerKicked(hello.session, ip, port)
            if (peer.device != null && peer.device != hello.device) return
            peer.device = hello.device; peer.name = hello.name
            // A blocked device came back (maybe on another address): drop it at once.
            cooldowns.remainingForDevice(hello.device)?.let { seconds ->
                cooldowns.addAddress(hello.device, ip)
                drop(peer, seconds)
            }
        } else {
            val id = parts[2].toIntOrNull() ?: return

            val peer = peers.find { it.id == id && it.ip == ip && it.port == port }
                ?: run { if (parts[1] != "BYE") answerKicked(id, ip, port); return }
            if (parts[1] == "PING" && parts.size == 4 && parts[3].length < 24) {
                peer.seen = now(); send("KL1 PONG $id ${parts[3]}", ip, port)
            } else if (parts[1] == "BYE" && parts.size == 3) { remove(id); peers.remove(peer) }
            else if (parts[1] == "CODECS" && parts.size in 4..8 && "OPUS" in parts.drop(3) && codecAnnouncements.size < 4 * MAX_MICROPHONES) {
                // The sender can send Opus (docs/PROTOCOL.md "CODECS / CODEC"); other names are skipped.
                val words = parts.drop(3)
                codecAnnouncements += CodecAnnouncement(id, resend = "RESEND" in words, red = "RED" in words)
            }
            else if (parts[1] == "KEY") {
                // 0.9.1: the sender's public key. The first one sets the session's audio key; a repeat
                // (our answer was lost) gets the same answer; another key is ignored.
                val key = KeyMessage.parse(parts, id) ?: return
                val answer = peer.hostKey?.takeIf { peer.senderKey.contentEquals(key) }
                    ?: if (peer.hostKey == null) agree(id, key)?.also { peer.senderKey = key; peer.hostKey = it } else null
                answer?.let { send(KeyMessage.of(id, it), ip, port) }
            }
            else if (parts[1] == "HEALTH") {
                // 0.8.5: pauses in what the sender sent and its Wi-Fi signal (the signal light's cause).
                val (paused, rssi) = HealthMessage.parse(parts.drop(3))
                paused?.let { peer.paused = it }
                peer.rssi = rssi
            }
            else if (parts[1] == "SET" && peer.kind == ChannelKind.MIC && setRequests.size < 4 * MAX_MICROPHONES) {
                // Shared channel settings (0.7.5+ microphones). Older hosts drop it here: neither PING nor BYE.
                SyncMessage.parseSet(parts)?.let { setRequests += it }
            }
        }
    }
    /**
     * The main device disconnects session [id] ("Disconnect"): removed at once (slot free), told with
     * `KL1 KICK <id> <seconds>` (twice; its later messages are answered with KICK), and with
     * [seconds] > 0 its device ([name] as shown) is refused for that long. False for an unknown id.
     */
    fun kick(id: Int, seconds: Int, name: String = ""): Boolean {
        val peer = peers.find { it.id == id } ?: return false
        val block = seconds.coerceIn(0, MAX_BLOCK_SECONDS)
        cooldowns.block(peer.device, peer.ip, name.ifBlank { peer.name ?: "" }, peer.kind, block)
        drop(peer, block)
        return true
    }
    private fun drop(peer: Peer, seconds: Int) {
        remove(peer.id); peers.remove(peer)
        kicked.removeAll { it.id == peer.id }
        kicked += Kicked(peer.id, peer.ip, peer.port, peer.device, now() + maxOf(KICK_ANSWER_MS, seconds * 1000L))
        val message = kickMessage(peer.id, seconds)
        send(message, peer.ip, peer.port); send(message, peer.ip, peer.port)
    }
    /** A message of a session this device kicked: KICK again with the time left (a lost KICK). */
    private fun answerKicked(id: Int, ip: InetAddress, port: Int) {
        val entry = kicked.find { it.id == id && it.ip == ip && it.port == port && it.answerUntil > now() } ?: return
        send(kickMessage(id, cooldowns.remaining(entry.device, ip) ?: 0), ip, port)
    }
    /** Opus announcements received since the previous call, oldest first. */
    fun takeCodecAnnouncements(): List<CodecAnnouncement> = codecAnnouncements.toList().also { codecAnnouncements.clear() }
    /** SET requests received since the previous call, oldest first. */
    fun takeSetRequests(): List<SyncMessage.Set> = setRequests.toList().also { setRequests.clear() }
    /** Sends [message] to the control address of session [id] (e.g. KL1 MEASURE); false if unknown. */
    fun sendTo(id: Int, message: String): Boolean {
        val peer = peers.find { it.id == id } ?: return false
        send(message, peer.ip, peer.port); return true
    }
    fun expire() {
        val time = now()
        peers.filter { time - it.seen > TIMEOUT_MS }.toList().forEach { remove(it.id); peers.remove(it) }
        kicked.removeAll { it.answerUntil <= time }
    }
    fun clear() { peers.clear(); setRequests.clear(); kicked.clear(); codecAnnouncements.clear() }
}
