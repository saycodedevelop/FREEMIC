package com.karaokelink.core.network

import com.karaokelink.domain.ChannelKind
import org.junit.Assert.*
import org.junit.Test
import java.net.InetAddress
import kotlin.random.Random

/** Shared channel settings, KL1 STATE / SET (docs/PROTOCOL.md): wire format, host and sender
 *  state machines, convergence under loss, no feedback loops, older peers. */
class ChannelSyncTest {
    private fun parts(text: String) = text.split(' ')

    @Test fun messagesRoundTripAndRejectMalformedOnes() {
        val s = SharedState(true, 1.234f, -3.3f, 12f, 0.2f)
        val state = SyncMessage.state(42, 7, 3, s)
        assertEquals("KL1 STATE 42 7 3 muted=1 gain=1.23 bass=-3.3 treble=12.0 reverb=0.20", state)
        assertEquals(SyncMessage.State(7, 3, s.normalized()), SyncMessage.parseState(parts(state), 42))
        assertNull(SyncMessage.parseState(parts(state), 43))
        assertNull(SyncMessage.parseState(parts(state), 0))
        assertEquals("KL1 SET 42 5 gain=0.80 reverb=1.00", SyncMessage.set(42, 5, SharedChanges(gain = 0.8f, reverb = 1f)))
        assertEquals(SyncMessage.Set(42, 0, SharedChanges()), SyncMessage.parseSet(parts("KL1 SET 42 0")))
        assertEquals(SharedChanges(muted = false, bass = 6f), SyncMessage.parseSet(parts("KL1 SET 9 2 muted=0 bass=6.0 future=x"))?.changes)
        for (bad in listOf("KL1 SET 42", "KL1 SET 0 1", "KL1 SET 42 -1", "KL1 SET 42 x", "KL1 SET 42 1 gain=3", "KL1 SET 42 1 gain=NaN",
                "KL1 SET 42 1 gain=1e1", "KL1 SET 42 1 muted=2", "KL1 SET 42 1 gain=1 gain=1", "KL1 SET 42 1 gain", "KL1 SET 42 1 =1",
                "KL1 SET 42 1 reverb=-0.1", "KL1 SET 42 1 bass=13", "KL1 SET 42 99999999999"))
            assertNull(bad, SyncMessage.parseSet(parts(bad)))
        // 0.8: the echo send, optional (a 0.7 main device leaves it out: null, the phone hides its slider).
        val withEcho = SyncMessage.state(42, 8, 3, s.copy(echo = 0.456f))
        assertEquals("KL1 STATE 42 8 3 muted=1 gain=1.23 bass=-3.3 treble=12.0 reverb=0.20 echo=0.46", withEcho)
        assertEquals(0.46f, SyncMessage.parseState(parts(withEcho), 42)!!.state.echo)
        assertNull(SyncMessage.parseState(parts(state), 42)!!.state.echo)
        assertEquals("KL1 SET 42 6 echo=0.30", SyncMessage.set(42, 6, SharedChanges(echo = 0.3f)))
        assertEquals(SharedChanges(echo = 0.3f), SyncMessage.parseSet(parts("KL1 SET 42 6 echo=0.30"))?.changes)
        for (bad in listOf("KL1 SET 42 1 echo=1.5", "KL1 SET 42 1 echo=-0.1", "KL1 SET 42 1 echo=x"))
            assertNull(bad, SyncMessage.parseSet(parts(bad)))
        // Without echo in the request the main device's echo is kept.
        assertEquals(0.5f, SharedChanges(gain = 1f).applyTo(SharedState(echo = 0.5f)).echo)
        assertEquals(SharedChanges(echo = 0.2f), SharedChanges.between(SharedState(echo = 0.1f), SharedState(echo = 0.2f)))
        // A STATE must carry all five values.
        assertNull(SyncMessage.parseState(parts("KL1 STATE 42 1 0 muted=0 gain=1.00 bass=0.0 treble=0.0"), 42))
        assertNull(SyncMessage.parseState(parts("KL1 STATE 42 1 0 muted=0 gain=1.00 bass=0.0 treble=0.0 reverb=x"), 42))
    }

    @Test fun hostSendsOnChangeAtMostTenPerSecondPlusASlowSnapshot() {
        val sync = ChannelSync()
        assertNull(sync.outgoing(5, SharedState(), 0)) // not taking part yet: never sends
        assertNull(sync.receive(0, SharedChanges())) // the announcement
        assertTrue(sync.synced)
        assertEquals("KL1 STATE 5 1 0 muted=0 gain=1.00 bass=0.0 treble=0.0 reverb=0.00", sync.outgoing(5, SharedState(), 10))
        assertNull(sync.outgoing(5, SharedState(), 20)) // nothing new
        // A drag on the main device: 100 ms apart at most, the last value always goes out.
        var sent = 0
        for (t in 30L..1000L step 10) if (sync.outgoing(5, SharedState(gain = 1f + t / 2000f), t) != null) sent++
        assertTrue("$sent", sent in 9..10)
        assertTrue(sync.waiting(SharedState(gain = 1.6f)))
        assertNotNull(sync.outgoing(5, SharedState(gain = 1.6f), 1200))
        // Idle: one snapshot every 3 s.
        assertNull(sync.outgoing(5, SharedState(gain = 1.6f), 4000))
        assertTrue(sync.outgoing(5, SharedState(gain = 1.6f), 4300)!!.startsWith("KL1 STATE 5 "))
    }

    @Test fun hostAppliesEachSetOnceAndConfirmsRepeats() {
        val sync = ChannelSync()
        assertEquals(SharedChanges(muted = true), sync.receive(1, SharedChanges(muted = true)))
        assertTrue(sync.mutedBySender)
        assertNull(sync.receive(1, SharedChanges(muted = true))) // a repeat
        assertNull(sync.receive(0, SharedChanges())) // late, older
        val state = sync.outgoing(5, SharedState(muted = true), 0)!!
        assertEquals(1, SyncMessage.parseState(parts(state), 5)!!.ack)
        // The main device's own mute button: no longer "by the sender".
        sync.hostMuted(); assertFalse(sync.mutedBySender)
        sync.receive(2, SharedChanges(muted = true)); assertTrue(sync.mutedBySender)
        sync.outgoing(5, SharedState(muted = false), 200) // unmuted on the main device
        assertFalse(sync.mutedBySender)
    }

    @Test fun senderShowsItsRequestUntilConfirmedThenTheHostWins() {
        val sender = SenderSync()
        assertEquals("KL1 SET 7 0", sender.outgoing(7, 0)) // announcement
        assertNull(sender.outgoing(7, 50))
        assertEquals("KL1 SET 7 0", sender.outgoing(7, 500, repeat = true)) // until a STATE arrives
        assertFalse(sender.supported)
        sender.receive(SyncMessage.State(1, 0, SharedState(gain = 1.2f)))
        assertTrue(sender.supported)
        assertEquals(1.2f, sender.state.gain)
        assertNull(sender.outgoing(7, 1000, repeat = true)) // confirmed: silence
        // A drag: at most one SET per 100 ms, values shown at once.
        sender.request(SharedChanges(gain = 1.5f))
        assertEquals("KL1 SET 7 1 gain=1.50", sender.outgoing(7, 1010))
        sender.request(SharedChanges(gain = 1.7f))
        assertNull(sender.outgoing(7, 1050)); assertTrue(sender.waiting)
        assertEquals(1.7f, sender.state.gain)
        // A snapshot from before the request does not pull the slider back (no jitter).
        assertFalse(sender.receive(SyncMessage.State(1, 0, SharedState(gain = 1.2f))))
        assertEquals(1.7f, sender.state.gain)
        assertEquals("KL1 SET 7 2 gain=1.70", sender.outgoing(7, 1110))
        // Older (reordered) snapshots are ignored; the confirmation clears the request.
        assertFalse(sender.receive(SyncMessage.State(0, 0, SharedState())))
        sender.receive(SyncMessage.State(3, 2, SharedState(gain = 1.7f, bass = 4f)))
        assertEquals(SharedState(gain = 1.7f, bass = 4f), sender.state)
        // The host changes it later: the host's value wins on the phone.
        sender.receive(SyncMessage.State(4, 2, SharedState(gain = 0.5f, bass = 4f)))
        assertEquals(0.5f, sender.state.gain)
        assertNull(sender.outgoing(7, 3000, repeat = true)) // never echoed back
    }

    /** Both sides change things over a link that drops 40 % and reorders: they end up equal,
     *  with a bounded number of messages and no ping-pong once idle. */
    @Test fun convergesUnderLossWithoutFeedbackLoops() {
        val random = Random(7)
        repeat(20) { round ->
            val host = ChannelSync()
            var mixer = SharedState()
            val sender = SenderSync()
            val toHost = mutableListOf<String>(); val toSender = mutableListOf<String>()
            var messages = 0
            fun deliver(now: Long) {
                toHost.shuffle(random); toSender.shuffle(random)
                for (m in toHost.toList()) { toHost.remove(m); if (random.nextFloat() < 0.4f) continue
                    val set = SyncMessage.parseSet(parts(m))!!
                    host.receive(set.id, set.changes)?.let { mixer = it.applyTo(mixer) } }
                for (m in toSender.toList()) { toSender.remove(m); if (random.nextFloat() < 0.4f) continue
                    sender.receive(SyncMessage.parseState(parts(m), 7)!!) }
            }
            for (t in 0L..20_000L step 50) {
                // Random edits on both sides during the first 8 s.
                if (t < 8000 && random.nextFloat() < 0.05f) sender.request(SharedChanges(gain = random.nextInt(0, 200) / 100f, muted = random.nextBoolean()))
                if (t < 8000 && random.nextFloat() < 0.05f) mixer = mixer.copy(bass = random.nextInt(-12, 12).toFloat(), muted = random.nextBoolean())
                sender.outgoing(7, t, repeat = t % 500 == 0L)?.let { toHost += it; messages++ }
                host.outgoing(7, mixer, t)?.let { toSender += it; messages++ }
                deliver(t)
            }
            assertEquals("round $round", mixer.normalized(), sender.state)
            assertTrue("round $round: $messages messages", messages < 600)
            // Idle afterwards: only the 3 s snapshot, nothing from the sender.
            var idle = 0
            for (t in 20_050L..30_000L step 50) {
                if (sender.outgoing(7, t, repeat = t % 500 == 0L) != null) idle += 100
                if (host.outgoing(7, mixer, t) != null) idle++
            }
            assertTrue("round $round: $idle", idle in 3..4)
        }
    }

    @Test fun hostSessionsTakeSetOnlyFromTheMicrophonesOwnAddress() {
        val host = HostSessions({ 0L }, { _, _, _ -> true }, {}) { _, _, _ -> }
        val ip = InetAddress.getByName("192.168.1.30")
        host.receive(parts("KL1 CONNECT n1"), ip, 50123)
        host.receive(parts("KL1 CONNECT n2 MUSIC"), ip, 50124)
        val (mic, music) = host.sessions.map { it.id }
        host.receive(parts("KL1 SET $mic 1 muted=1"), ip, 50123)
        host.receive(parts("KL1 SET $mic 1 muted=1"), ip, 50999) // wrong port
        host.receive(parts("KL1 SET $mic 1 muted=1"), InetAddress.getByName("192.168.1.31"), 50123)
        host.receive(parts("KL1 SET $music 1 gain=1.00"), ip, 50124) // music senders do not share
        host.receive(parts("KL1 SET $mic 2 gain=9"), ip, 50123)
        assertEquals(listOf(SyncMessage.Set(mic, 1, SharedChanges(muted = true))), host.takeSetRequests())
        assertTrue(host.takeSetRequests().isEmpty())
        assertEquals(2, host.size)
        assertEquals(ChannelKind.MIC, host.sessions.first().kind)
    }

    /** The 0.7.4 sender control handler on STATE: only ACCEPT/FULL/MEASURE/PONG act; the 0.7.4
     *  host (HostSessions before SET) drops SET in its PING/BYE branch. */
    @Test fun olderPeersIgnoreTheNewMessages() {
        var acted = false
        fun oldSender(p: List<String>) { when (p[1]) { "ACCEPT", "FULL", "MEASURE", "PONG" -> acted = true } }
        oldSender(parts(SyncMessage.state(5, 1, 0, SharedState())))
        assertFalse(acted)
        fun oldHost(p: List<String>): String? = if (p[1] == "PING" && p.size == 4) "PONG" else null
        assertNull(oldHost(parts(SyncMessage.set(5, 1, SharedChanges(gain = 1f)))))
    }
}
