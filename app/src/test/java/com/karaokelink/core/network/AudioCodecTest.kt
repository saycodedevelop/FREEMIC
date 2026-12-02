package com.karaokelink.core.network

import com.karaokelink.domain.ChannelKind
import org.junit.Assert.*
import org.junit.Test
import java.net.InetAddress

/** Audio transport (0.8.3, docs/PROTOCOL.md "CODECS / CODEC"): the same rules as desktop codec.rs. */
class AudioCodecTest {
    private fun parts(text: String) = text.split(' ')

    @Test fun messagesRoundTripAndRejectMalformedOnes() {
        assertEquals("KL1 CODECS 42 OPUS RESEND", CodecMessage.announce(42))
        assertEquals(Codec.PCM, CodecMessage.parse(parts("KL1 CODEC 42 PCM"), 42))
        assertEquals(Codec(64, 10), CodecMessage.parse(parts("KL1 CODEC 42 OPUS 10 64"), 42))
        assertEquals("KL1 CODEC 42 OPUS 10 64", Codec(64, 10).message(42))
        assertEquals("KL1 CODEC 42 PCM", Codec.PCM.message(42))
        for (bad in listOf("KL1 CODEC 43 PCM", "KL1 CODEC 42 OPUS 7 64", "KL1 CODEC 42 OPUS 10 8", "KL1 CODEC 42 OPUS 10 999",
                "KL1 CODEC 42 OPUS 10", "KL1 CODEC 42 PCM extra", "KL1 CODEC 42 FLAC", "KL1 STATE 42 PCM"))
            assertNull(bad, CodecMessage.parse(parts(bad), 42))
        assertNull(CodecMessage.parse(parts("KL1 CODEC 0 PCM"), 0))
        assertEquals(64, CodecMessage.bitrate(false, false, MusicQuality.HIGH))
        assertEquals(96, CodecMessage.bitrate(true, false, MusicQuality.STANDARD))
        assertEquals(256, CodecMessage.bitrate(true, true, MusicQuality.HIGH))
        assertEquals(TransportMode.SAVE, TransportMode.parse("save"))
        assertEquals(TransportMode.AUTO, TransportMode.parse("turbo"))
        assertEquals(MusicQuality.STANDARD, MusicQuality.parse(null))
    }
    @Test fun senderAnnouncesUntilTheMainDeviceAnswersAtMostTenTimes() {
        val sender = SenderCodec()
        assertEquals("KL1 CODECS 7 OPUS RESEND", sender.tick(7, 0))
        assertNull(sender.tick(7, 1000))
        assertEquals("KL1 CODECS 7 OPUS RESEND", sender.tick(7, 2000))
        assertEquals(Codec(64, 10), sender.receive(parts("KL1 CODEC 7 OPUS 10 64"), 7))
        assertNull(sender.tick(7, 9000)) // answered: quiet
        // A 0.8.2 main device never answers: at most 10 announcements.
        val old = SenderCodec()
        assertEquals(SenderCodec.MAX_ANNOUNCE, (0 until 100).count { old.tick(7, it * 2000L) != null })
        old.reset()
        assertNotNull(old.tick(9, 1_000_000))
    }
    @Test fun mainDevicePicksTheCodecAnswersAndRetriesUntilThePacketsFollow() {
        val opus = Codec(64, 10)
        val silent = HostCodec()
        assertEquals(Codec.PCM, silent.wanted(TransportMode.SAVE, MusicQuality.STANDARD, false, false))
        assertNull(silent.outgoing(9, Codec.PCM, 1, 0)) // never announced: never told
        val host = HostCodec()
        host.announce()
        assertEquals(Codec.PCM, host.wanted(TransportMode.AUTO, MusicQuality.STANDARD, false, false))
        assertEquals(Codec.PCM, host.wanted(TransportMode.LOW, MusicQuality.HIGH, true, true))
        assertEquals(opus, host.wanted(TransportMode.SAVE, MusicQuality.STANDARD, false, false))
        assertEquals(Codec(160, 10), host.wanted(TransportMode.SAVE, MusicQuality.STANDARD, true, true))
        assertEquals("KL1 CODEC 9 PCM", host.outgoing(9, Codec.PCM, 1, 0))
        assertNull(host.outgoing(9, Codec.PCM, 1, 600))
        assertEquals("KL1 CODEC 9 OPUS 10 64", host.outgoing(9, opus, 1, 700))
        assertNull(host.outgoing(9, opus, 1, 900))
        assertNotNull(host.outgoing(9, opus, 1, 1200)) // PCM still arrives: again
        assertNull(host.outgoing(9, opus, 2, 2000))    // Opus arrives: quiet
        val stubborn = HostCodec().also { it.announce() }
        assertEquals(HostCodec.MAX_TRIES, (0 until 100).count { stubborn.outgoing(3, opus, 1, it * 600L) != null })
    }
    @Test fun autoSwitchesAChannelWithFrequentDropoutsForItsSession() {
        val host = HostCodec().also { it.announce() }
        for ((s, missing) in listOf(0 to 0, 2 to 4, 6 to 8, 12 to 3, 16 to 9)) host.observe(missing, s * 1000L)
        assertEquals(Codec.PCM, host.wanted(TransportMode.AUTO, MusicQuality.STANDARD, false, false))
        host.observe(14, 17_000); host.observe(19, 18_000)
        assertTrue(host.struggling)
        assertEquals(Codec(64, 10), host.wanted(TransportMode.AUTO, MusicQuality.STANDARD, false, false))
    }
    @Test fun hostSessionsTakeCodecsOnlyFromTheSessionsOwnAddress() {
        val sent = mutableListOf<String>()
        val sessions = HostSessions({ 0L }, { _, _, _ -> true }, {}) { message, _, _ -> sent += message }
        val phone = InetAddress.getByName("192.168.1.21")
        sessions.receive(parts("KL1 CONNECT n1"), phone, 5000)
        val id = sessions.sessions.single().id
        sessions.receive(parts("KL1 CODECS $id OPUS"), InetAddress.getByName("192.168.1.99"), 5000) // spoofed
        sessions.receive(parts("KL1 CODECS $id FLAC"), phone, 5000)                                  // unknown codec only
        sessions.receive(parts("KL1 CODECS $id FLAC OPUS"), phone, 5000)                             // later versions list more
        assertEquals(listOf(id), sessions.takeCodecAnnouncements())
        assertTrue(sessions.takeCodecAnnouncements().isEmpty())
        assertTrue(sessions.takeResendAnnouncements().isEmpty()) // 0.8.3/0.8.4 senders: no RESEND
        assertEquals(ChannelKind.MIC, sessions.sessions.single().kind)
        // 0.8.5 senders also resend missing packets; RESEND without OPUS is not an announcement.
        sessions.receive(parts("KL1 CODECS $id RESEND"), phone, 5000)
        assertTrue(sessions.takeResendAnnouncements().isEmpty())
        sessions.receive(parts(CodecMessage.announce(id)), phone, 5000)
        assertEquals(listOf(id), sessions.takeCodecAnnouncements())
        assertEquals(listOf(id), sessions.takeResendAnnouncements())
    }
    /** 0.8.5: KL1 HEALTH carries the sender's pauses and Wi-Fi signal to its session. */
    @Test fun healthReportsReachTheSession() {
        val sent = mutableListOf<String>()
        val sessions = HostSessions({ 0L }, { _, _, _ -> true }, {}) { message, _, _ -> sent += message }
        val phone = InetAddress.getByName("192.168.1.21")
        sessions.receive(parts("KL1 CONNECT n1"), phone, 5000)
        val id = sessions.sessions.single().id
        assertEquals("KL1 HEALTH $id paused=12 rssi=-71", HealthMessage.of(id, 12, -71))
        assertEquals("KL1 HEALTH $id paused=0", HealthMessage.of(id, -3, -127)) // no reading: no rssi
        sent.clear()
        sessions.receive(parts(HealthMessage.of(id, 12, -71)), phone, 5000)
        assertTrue(sent.isEmpty()) // no answer
        assertEquals(12 to -71, sessions.sessions.single().let { it.paused to it.rssi })
        sessions.receive(parts("KL1 HEALTH $id paused=x rssi=5 later=1"), phone, 5000) // bad values: pauses kept
        assertEquals(12 to null, sessions.sessions.single().let { it.paused to it.rssi })
        sessions.receive(parts("KL1 HEALTH $id paused=99"), InetAddress.getByName("192.168.1.99"), 5000) // spoofed
        assertEquals(12, sessions.sessions.single().paused)
        assertEquals(4 to null, HealthMessage.parse(listOf("rssi=-127", "paused=4")))
        assertEquals(null to -126, HealthMessage.parse(listOf("rssi=-126")))
    }
}
