package com.karaokelink.core.network

import com.karaokelink.domain.ChannelKind
import org.junit.Assert.*
import org.junit.Test
import java.net.InetAddress

/** Sender CONNECT/ACCEPT against fake transports: a current host and a 0.5.0 one. */
class SenderHandshakeTest {
    private val sender = InetAddress.getByName("192.168.1.30")
    private var nonces = 0
    private fun handshake(kind: ChannelKind, start: Long = 0) = SenderHandshake(kind, start) { "n${++nonces}" }

    /** The 0.5.0 host parser: 3-part microphone or 4-part MUSIC, answers `KL1 ACCEPT <nonce> <id>`. */
    private class OldHost {
        val sessions = mutableMapOf<String, Int>()
        fun receive(message: String): String? {
            val parts = message.split(' ')
            if (parts.size < 3 || parts[0] != "KL1" || parts[1] != "CONNECT") return null
            val ok = parts.size == 3 || (parts.size == 4 && parts[3] == "MUSIC")
            if (!ok) return null
            val id = sessions.getOrPut(parts[2]) { 1000 + sessions.size }
            return "KL1 ACCEPT ${parts[2]} $id"
        }
    }
    /** The current host table behind a fake UDP link that can drop its first replies. */
    private class NewHost(var dropReplies: Int = 0) {
        val replies = mutableListOf<String>()
        val table = HostSessions({ 0L }, { _, _, _ -> true }, {}) { message, _, _ ->
            if (dropReplies > 0) dropReplies-- else replies += message
        }
    }

    /** Sends a CONNECT every 500 ms like the repository; returns (time, accept, messages sent). */
    private fun run(handshake: SenderHandshake, host: (String) -> String?): Triple<Long, SenderHandshake.Accept?, List<String>> {
        val sent = mutableListOf<String>()
        var time = 0L
        while (time <= 5000) {
            val message = handshake.message(time)
            sent += message
            host(message)?.let { reply -> handshake.accept(reply.split(' '))?.let { return Triple(time, it, sent) } }
            time += 500
        }
        return Triple(time, null, sent)
    }

    @Test fun newHostAcceptsStereoOnTheFirstAttempt() {
        val host = NewHost()
        val (time, accept, sent) = run(handshake(ChannelKind.MUSIC)) { message ->
            host.table.receive(message.split(' '), sender, 40000); host.replies.lastOrNull()
        }
        assertEquals(0L, time)
        assertEquals(listOf("KL1 CONNECT n1 MUSIC STEREO"), sent)
        assertTrue(accept!!.stereo)
        assertTrue(host.table.sessions.single().stereo)
    }

    @Test fun oldHostIgnoresStereoAndTheSenderFallsBackToMono() {
        val host = OldHost()
        val shake = handshake(ChannelKind.MUSIC)
        val (time, accept, sent) = run(shake) { host.receive(it) }
        // Three stereo attempts (0, 500, 1000 ms) are ignored, then a fresh nonce asks the 0.5.0 way.
        assertEquals(SenderHandshake.STEREO_WAIT_MS, time)
        assertEquals(List(3) { "KL1 CONNECT n1 MUSIC STEREO" } + "KL1 CONNECT n2 MUSIC", sent)
        assertFalse(accept!!.stereo)
        assertTrue(shake.fellBack)
        assertEquals(mapOf("n2" to 1000), host.sessions)
    }

    @Test fun lostStereoAnswersFallBackAndALateStereoAcceptIsStillRecognised() {
        val host = NewHost(dropReplies = 3)
        val shake = handshake(ChannelKind.MUSIC)
        val (time, accept, sent) = run(shake) { message ->
            val before = host.replies.size
            host.table.receive(message.split(' '), sender, 40000)
            host.replies.drop(before).lastOrNull()
        }
        assertEquals(1500L, time)
        assertEquals("KL1 CONNECT n2 MUSIC", sent.last())
        assertFalse("The mono fallback is answered without STEREO", accept!!.stereo)
        // The host also holds the stereo session from the first requests; its answer, if it
        // arrives late, still parses, so the repository can BYE the extra slot.
        val stereo = host.table.sessions.first { it.stereo }
        assertEquals(SenderHandshake.Accept(stereo.id, true), shake.accept("KL1 ACCEPT n1 ${stereo.id} STEREO".split(' ')))
        assertEquals(2, host.table.size)
        assertTrue(shake.owns("n1") && shake.owns("n2") && !shake.owns("n3"))
    }

    @Test fun microphoneKeepsTheOldMessageAndNeverTakesStereo() {
        val shake = handshake(ChannelKind.MIC)
        assertEquals("KL1 CONNECT n1", shake.message(0))
        assertEquals("KL1 CONNECT n1", shake.message(5000))
        assertFalse(shake.fellBack)
        assertNull(shake.accept("KL1 ACCEPT n1 5 STEREO".split(' ')))
        assertEquals(SenderHandshake.Accept(5, false), shake.accept("KL1 ACCEPT n1 5".split(' ')))
        // Against a 0.5.0 host a microphone connects at once.
        assertFalse(run(handshake(ChannelKind.MIC)) { OldHost().receive(it) }.second!!.stereo)
    }

    @Test fun foreignOrMalformedAcceptsAreIgnored() {
        val shake = handshake(ChannelKind.MUSIC)
        shake.message(0)
        for (reply in listOf("KL1 ACCEPT other 5 STEREO", "KL1 ACCEPT n1 0 STEREO", "KL1 ACCEPT n1 x STEREO",
                "KL1 ACCEPT n1 5 MONO", "KL1 ACCEPT n1 5 STEREO extra", "KL1 FULL n1", "KL2 ACCEPT n1 5 STEREO"))
            assertNull(reply, shake.accept(reply.split(' ')))
        // A host that answers a stereo request without STEREO gets mono, never stereo.
        assertEquals(SenderHandshake.Accept(5, false), shake.accept("KL1 ACCEPT n1 5".split(' ')))
        // STEREO is honoured only for the stereo nonce, not for the mono fallback's.
        shake.message(SenderHandshake.STEREO_WAIT_MS)
        assertNull(shake.accept("KL1 ACCEPT n2 6 STEREO".split(' ')))
    }
}
