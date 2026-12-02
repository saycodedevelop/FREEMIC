package com.karaokelink.core.network

import com.karaokelink.domain.ChannelKind
import org.junit.Assert.*
import org.junit.Test
import java.net.InetAddress

/** 0.8.4: a sender whose live session stops answering asks the same main device again by itself. */
class ReconnectTest {
    private var time = 1_000L
    private val replies = mutableListOf<String>()
    /** The Wi-Fi between the phone and the main device: false drops every packet both ways. */
    private var wifi = true
    private val host = HostSessions({ time }, { _, _, _ -> true }, {}) { message, _, _ -> if (wifi) replies += message }
    private val phone = InetAddress.getByName("192.168.1.31")
    private fun send(text: String, port: Int = 50001) { if (wifi) host.receive(text.split(' '), phone, port) }

    @Test fun itKeepsTryingForTwoMinutesAndNamesTheOldSession() {
        val reconnect = SenderReconnect()
        assertFalse(reconnect.active); assertFalse(reconnect.expired(0))
        reconnect.start(10_000, 77, stereo = true)
        assertTrue(reconnect.active); assertEquals(77, reconnect.stale); assertTrue(reconnect.stereo)
        assertFalse(reconnect.expired(10_000 + SenderReconnect.LIMIT_MS - 1))
        assertTrue(reconnect.expired(10_000 + SenderReconnect.LIMIT_MS))
        // A new session: the old one gets a BYE (none when the main device gave the same id back).
        assertEquals(77, reconnect.accepted(78))
        assertFalse(reconnect.active); assertEquals(0, reconnect.stale); assertFalse(reconnect.stereo)
        reconnect.start(0, 5, stereo = false)
        assertEquals(0, reconnect.accepted(5))
        reconnect.start(0, 5, stereo = false); reconnect.reset()
        assertFalse(reconnect.active)
    }

    /** The whole exchange: the Wi-Fi drops for 20 s; the phone is back on its own with one slot used. */
    @Test fun aDroppedPhoneComesBackAfterTheWifiReturns() {
        send("KL1 CONNECT a")
        val old = replies.last().split(' ')[3].toInt()
        // The Wi-Fi drops: no PONG for 4 s; the main device lets the session expire too.
        wifi = false
        time += 4_500
        host.expire()
        assertEquals(0, host.size)
        val reconnect = SenderReconnect()
        reconnect.start(time, old, stereo = false)
        var nonces = 0
        val handshake = SenderHandshake(ChannelKind.MIC, time) { "r${++nonces}" }
        var session = 0
        val back = time + 20_000
        while (session == 0 && !reconnect.expired(time)) {
            time += 500
            if (time >= back) wifi = true
            replies.clear()
            send(handshake.message(time))
            val accept = replies.lastOrNull()?.let { handshake.accept(it.split(' ')) } ?: continue
            session = accept.id
            reconnect.accepted(session).takeIf { it != 0 }?.let { send("KL1 BYE $it") }
        }
        assertTrue(session > 0); assertNotEquals(old, session)
        assertEquals(back, time)
        assertEquals(1, host.size)
        assertEquals(1, nonces) // one nonce throughout
    }

    /** A lost ACCEPT: the next CONNECT (same nonce) gets the same session, not a second slot. */
    @Test fun aLostAcceptIsAnsweredWithTheSameSession() {
        val handshake = SenderHandshake(ChannelKind.MIC, time) { "same" }
        send(handshake.message(time))
        val first = replies.removeAt(replies.lastIndex)
        time += 500
        send(handshake.message(time))
        assertEquals(first, replies.last())
        assertEquals(1, host.size)
    }

    /** Only the answers were lost: the phone's BYE frees the old slot right away. */
    @Test fun theOldSessionIsFreedWithBye() {
        send("KL1 CONNECT a")
        val old = replies.last().split(' ')[3].toInt()
        send("KL1 BYE $old")
        assertEquals(0, host.size)
        // A BYE for a session that is already gone is harmless (and not answered).
        replies.clear()
        send("KL1 BYE $old")
        assertTrue(replies.isEmpty())
    }

    /** A stereo music session that dropped asks for stereo again, however long the Wi-Fi takes. */
    @Test fun aStereoReconnectNeverFallsBackToMono() {
        val handshake = SenderHandshake(ChannelKind.MUSIC, 0, stereoOnly = true) { "s" }
        for (time in listOf(0L, 1_500L, 60_000L)) assertEquals("KL1 CONNECT s MUSIC STEREO", handshake.message(time))
        assertFalse(handshake.fellBack)
        val normal = SenderHandshake(ChannelKind.MUSIC, 0) { "n" }
        normal.message(1_500)
        assertTrue(normal.fellBack)
    }
}
