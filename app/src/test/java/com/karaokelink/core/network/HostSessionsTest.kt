package com.karaokelink.core.network

import com.karaokelink.domain.ChannelKind
import org.junit.Assert.*
import org.junit.Test
import java.net.InetAddress

class HostSessionsTest {
    private var time = 100L
    private val active = mutableMapOf<Int, String>()
    private val stereoSlots = mutableSetOf<Int>()
    private val replies = mutableListOf<Triple<String, InetAddress, Int>>()
    private val host = HostSessions({ time }, { id, ip, stereo -> active[id] = ip; if (stereo) stereoSlots += id; true }, { active.remove(it) }) { m, ip, port -> replies += Triple(m, ip, port) }
    private val first = InetAddress.getByName("192.168.1.11")
    private val second = InetAddress.getByName("192.168.1.12")
    private fun command(text: String, ip: InetAddress = first, port: Int = 50001) = host.receive(text.split(' '), ip, port)
    private fun connect(nonce: String, ip: InetAddress = first, port: Int = 50001): Int {
        command("KL1 CONNECT $nonce", ip, port)
        assertEquals(ip, replies.last().second); assertEquals(port, replies.last().third)
        return replies.last().first.removePrefix("KL1 ACCEPT $nonce ").toInt()
    }
    @Test fun twoMicrophonesHaveIndependentSessionsAndHeartbeats() {
        val a = connect("a"); val b = connect("b", second)
        assertNotEquals(a, b); assertEquals(2, host.size); assertEquals(2, active.size)
        command("KL1 PING $a 123")
        assertEquals("KL1 PONG $a 123", replies.last().first)
        command("KL1 PING $b 456", second)
        assertEquals("KL1 PONG $b 456", replies.last().first)
        command("KL1 BYE $a")
        assertEquals(setOf(b), active.keys); assertEquals(1, host.size)
        command("KL1 PING $b 789", second)
        assertEquals("KL1 PONG $b 789", replies.last().first)
    }
    @Test fun lostAcceptRetryDoesNotConsumeAnotherMicrophoneSlot() {
        val a = connect("a")
        assertEquals(a, connect("a")); assertEquals(1, active.size)
        connect("b", second); assertEquals(2, host.size)
        assertEquals(connect("b", second), connect("b", second)); assertEquals(2, host.size)
    }
    @Test fun eightMicrophonesConnectAndTheNinthIsFull() {
        assertEquals(8, HostSessions.MAX_MICROPHONES)
        val ids = (1..HostSessions.MAX_MICROPHONES).map { connect("m$it", InetAddress.getByName("192.168.1.${20 + it}")) }
        assertEquals(HostSessions.MAX_MICROPHONES, ids.toSet().size)
        assertEquals(HostSessions.MAX_MICROPHONES, host.size); assertEquals(HostSessions.MAX_MICROPHONES, active.size)
        val ninth = InetAddress.getByName("192.168.1.99")
        command("KL1 CONNECT n9", ninth)
        assertEquals(Triple("KL1 FULL n9", ninth, 50001), replies.last())
        assertEquals(HostSessions.MAX_MICROPHONES, host.size); assertEquals(HostSessions.MAX_MICROPHONES, active.size)
        // A retry from an already accepted microphone still succeeds while the player is full.
        assertEquals(ids.first(), connect("m1", InetAddress.getByName("192.168.1.21")))
        // Leaving frees exactly one slot for the waiting microphone.
        command("KL1 BYE ${ids[3]}", InetAddress.getByName("192.168.1.24"))
        assertEquals(HostSessions.MAX_MICROPHONES - 1, host.size)
        connect("n9", ninth)
        assertEquals(HostSessions.MAX_MICROPHONES, host.size)
        command("KL1 CONNECT n10", InetAddress.getByName("192.168.1.100"))
        assertEquals("KL1 FULL n10", replies.last().first)
    }
    @Test fun separatePortsOnSameAddressRemainIndependent() {
        assertNotEquals(connect("a"), connect("b", first, 50002))
        assertEquals(2, host.size)
    }
    @Test fun expiredSlotIsAvailableImmediatelyWithoutWaitingForTimer() {
        val a = connect("a"); val b = connect("b", second)
        time += 3500; command("KL1 PING $b 3500", second)
        time += 600
        val c = connect("c", InetAddress.getByName("192.168.1.13"))
        assertEquals(setOf(b, c), active.keys); assertFalse(active.containsKey(a))
    }
    @Test fun anotherMicrophoneCannotStopOrKeepAliveSomeoneElsesSession() {
        val a = connect("a"); connect("b", second)
        val count = replies.size
        command("KL1 BYE $a", second); command("KL1 PING $a 10", second)
        command("KL1 BYE $a", first, 50002)
        assertEquals(2, host.size); assertEquals(count, replies.size)
    }
    @Test fun musicKindIsAcceptedStoredAndRetried() {
        val mic = connect("m")
        command("KL1 CONNECT s MUSIC", second)
        val music = replies.last().first.removePrefix("KL1 ACCEPT s ").toInt()
        assertEquals(listOf(HostSessions.Session(mic, ChannelKind.MIC, "192.168.1.11"),
            HostSessions.Session(music, ChannelKind.MUSIC, "192.168.1.12")), host.sessions)
        command("KL1 CONNECT s MUSIC", second)
        assertEquals("KL1 ACCEPT s $music", replies.last().first)
        assertEquals(mic, connect("m"))
        assertEquals(2, host.size)
        command("KL1 PING $music 5", second)
        assertEquals("KL1 PONG $music 5", replies.last().first)
        command("KL1 BYE $music", second)
        assertEquals(listOf(mic), host.sessions.map { it.id })
    }
    @Test fun unknownConnectVariantsAreIgnored() {
        val count = replies.size
        command("KL1 CONNECT x STEREO"); command("KL1 CONNECT x MUSIC more"); command("KL1 CONNECT  MUSIC")
        command("KL1 CONNECT ${"n".repeat(33)} MUSIC")
        assertEquals(0, host.size); assertEquals(count, replies.size)
    }
    @Test fun ninthChannelIsFullRegardlessOfKind() {
        repeat(HostSessions.MAX_MICROPHONES) {
            command(if (it % 2 == 0) "KL1 CONNECT c$it MUSIC" else "KL1 CONNECT c$it", InetAddress.getByName("192.168.1.${30 + it}"))
            assertTrue(replies.last().first.startsWith("KL1 ACCEPT c$it "))
        }
        val ninth = InetAddress.getByName("192.168.1.99")
        command("KL1 CONNECT n9 MUSIC", ninth); assertEquals("KL1 FULL n9", replies.last().first)
        command("KL1 CONNECT n9", ninth); assertEquals("KL1 FULL n9", replies.last().first)
        assertEquals(4, host.sessions.count { it.kind == ChannelKind.MUSIC })
    }
    @Test fun senderConnectMessageKeepsTheOldMicrophoneFormat() {
        assertEquals("KL1 CONNECT ab12", HostSessions.connectMessage("ab12", ChannelKind.MIC))
        assertEquals("KL1 CONNECT ab12 MUSIC", HostSessions.connectMessage("ab12", ChannelKind.MUSIC))
        // Round trip through the host parser.
        command(HostSessions.connectMessage("z", ChannelKind.MUSIC))
        assertEquals(ChannelKind.MUSIC, host.sessions.single().kind)
    }
    @Test fun stereoIsAcceptedAndRepliedOnlyWhenAsked() {
        command("KL1 CONNECT st MUSIC STEREO", second)
        val stereo = host.sessions.single()
        assertEquals("KL1 ACCEPT st ${stereo.id} STEREO", replies.last().first)
        assertTrue(stereo.stereo); assertEquals(ChannelKind.MUSIC, stereo.kind)
        assertEquals(setOf(stereo.id), stereoSlots)
        // Retries keep the session and the answer.
        command("KL1 CONNECT st MUSIC STEREO", second)
        assertEquals("KL1 ACCEPT st ${stereo.id} STEREO", replies.last().first)
        assertEquals(1, host.size)
        // 4-part MUSIC (0.5.0 senders and the mono fallback) is mono and never hears STEREO,
        // even with the nonce of an earlier stereo request from the same socket.
        command("KL1 CONNECT mono MUSIC"); val mono = replies.last().first
        assertEquals(4, mono.split(' ').size); assertTrue(mono.startsWith("KL1 ACCEPT mono "))
        command("KL1 CONNECT st MUSIC", second); val reused = replies.last().first
        assertEquals(4, reused.split(' ').size)
        // 3-part microphone: mono.
        val mic = connect("mic", InetAddress.getByName("192.168.1.13"))
        assertEquals("KL1 ACCEPT mic $mic", replies.last().first)
        assertEquals(listOf(true, false, false, false), host.sessions.map { it.stereo })
        assertEquals(1, stereoSlots.size)
        // Microphones cannot ask for stereo; other 5-part variants are ignored.
        val count = replies.size
        for (message in listOf("KL1 CONNECT x STEREO", "KL1 CONNECT x MIC STEREO", "KL1 CONNECT x STEREO MUSIC",
                "KL1 CONNECT x MUSIC SURROUND", "KL1 CONNECT x MUSIC stereo", "KL1 CONNECT x MUSIC STEREO more"))
            command(message, InetAddress.getByName("192.168.1.40"))
        assertEquals(count, replies.size); assertEquals(4, host.size)
        assertEquals("KL1 CONNECT ab MUSIC STEREO", HostSessions.connectMessage("ab", ChannelKind.MUSIC, stereo = true))
        assertEquals("KL1 CONNECT ab", HostSessions.connectMessage("ab", ChannelKind.MIC, stereo = true))
    }
    @Test fun failedNativeSlotNeverCreatesPhantomPeer() {
        val failed = HostSessions({ time }, { _, _, _ -> false }, {}) { _, _, _ -> fail("Should not accept failed native slot") }
        failed.receive("KL1 CONNECT a".split(' '), first, 50001)
        assertEquals(0, failed.size)
    }
}
