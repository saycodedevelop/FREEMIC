package com.karaokelink.core.network

import org.junit.Assert.*
import org.junit.Test
import java.net.InetAddress

/** KL1 MEASURE (docs/PROTOCOL.md): host resend/OFF schedule, sender parsing and safety timeout. */
class MeasureTest {
    private fun parts(text: String) = text.split(' ')

    @Test fun messagesRoundTripAndOnlyMatchTheirSession() {
        assertEquals("KL1 MEASURE 42 ON", MeasureMessage.of(42, true))
        assertEquals("KL1 MEASURE 42 OFF", MeasureMessage.of(42, false))
        assertEquals(true, MeasureMessage.parse(parts(MeasureMessage.of(42, true)), 42))
        assertEquals(false, MeasureMessage.parse(parts(MeasureMessage.of(42, false)), 42))
        for (bad in listOf("KL1 MEASURE 43 ON", "KL1 MEASURE 42", "KL1 MEASURE 42 on", "KL1 MEASURE 42 ON X",
                "KL2 MEASURE 42 ON", "KL1 PONG 42 ON", "KL1 MEASURE x ON"))
            assertNull(bad, MeasureMessage.parse(parts(bad), 42))
        assertNull(MeasureMessage.parse(parts("KL1 MEASURE 0 ON"), 0)) // not connected
    }

    @Test fun hostSendsOnAtOnceResendsEveryTwoSecondsAndOffTwiceAtTheEnd() {
        val sent = mutableListOf<Pair<Int, Boolean>>()
        val signal = MeasureSignal { id, on -> sent += id to on }
        signal.start(7)
        assertEquals(listOf(7 to true), sent)
        repeat(8) { signal.tick(true) } // 4 s running
        assertEquals(listOf(7 to true, 7 to true, 7 to true), sent)
        sent.clear()
        signal.tick(false) // finished (done / failed): OFF on two consecutive ticks
        signal.tick(false)
        signal.tick(false)
        assertEquals(listOf(7 to false, 7 to false), sent)
        assertFalse(signal.active)
        // Cancel: stop() then the ticks send OFF; a new channel switches over.
        sent.clear()
        signal.start(8); signal.stop(); signal.tick(false); signal.tick(false); signal.tick(false)
        assertEquals(listOf(8 to true, 8 to false, 8 to false), sent)
        sent.clear()
        signal.start(9); signal.start(10); signal.tick(true)
        assertEquals(listOf(9 to true, 10 to true, 9 to false), sent)
        signal.clear(); sent.clear(); signal.tick(false)
        assertTrue(sent.isEmpty())
    }

    @Test fun hostSessionsSendToTheSendersControlAddress() {
        val replies = mutableListOf<Triple<String, InetAddress, Int>>()
        val host = HostSessions({ 0L }, { _, _, _ -> true }, {}) { m, ip, port -> replies += Triple(m, ip, port) }
        val ip = InetAddress.getByName("192.168.1.30")
        host.receive(parts("KL1 CONNECT n1"), ip, 50123)
        val id = replies.last().first.removePrefix("KL1 ACCEPT n1 ").toInt()
        assertTrue(host.sendTo(id, MeasureMessage.of(id, true)))
        assertEquals(Triple("KL1 MEASURE $id ON", ip, 50123), replies.last())
        assertFalse(host.sendTo(id + 1, "x"))
    }

    @Test fun senderBypassesUntilOffOrTwentySecondsAfterTheLastOn() {
        val applied = mutableListOf<Boolean>()
        val measure = SenderMeasure { applied += it }
        assertFalse(measure.receive(parts("KL1 MEASURE 5 ON"), 6, 0)) // another session
        assertFalse(measure.receive(parts("KL1 PONG 6 123"), 6, 0))
        assertTrue(applied.isEmpty())
        assertTrue(measure.receive(parts("KL1 MEASURE 6 ON"), 6, 1000))
        assertTrue(measure.on)
        measure.receive(parts("KL1 MEASURE 6 ON"), 6, 3000) // resend: no second apply
        measure.tick(22_000)
        assertTrue(measure.on)
        measure.tick(23_001) // OFF lost: the safety timeout restores the effects
        assertFalse(measure.on)
        assertEquals(listOf(true, false), applied)
        measure.receive(parts("KL1 MEASURE 6 ON"), 6, 30_000)
        measure.receive(parts("KL1 MEASURE 6 OFF"), 6, 31_000)
        assertEquals(listOf(true, false, true, false), applied)
        measure.receive(parts("KL1 MEASURE 6 ON"), 6, 40_000)
        measure.reset() // disconnect
        assertFalse(measure.on)
        measure.tick(100_000) // nothing more without a host asking (old hosts never send MEASURE)
        assertEquals(listOf(true, false, true, false, true, false), applied)
    }
}
