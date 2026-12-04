package com.karaokelink.core.network

import org.junit.Assert.*
import org.junit.Test
import java.net.InetAddress
import java.util.Base64

/** Encrypted audio (0.9.1): `KL1 KEY` on the sender and on the main device. The cryptography itself
 *  is native (tests/packet_crypto_test.cpp); here fakes stand in for it. */
class AudioKeyTest {
    private val senderPublic = ByteArray(32) { (it + 1).toByte() }
    private val hostPublic = ByteArray(32) { (100 + it).toByte() }
    private val senderPublicText = Base64.getUrlEncoder().withoutPadding().encodeToString(senderPublic)

    @Test fun keyMessagesRoundTripAndMalformedOnesAreIgnored() {
        val message = KeyMessage.of(1234, senderPublic)
        assertEquals("KL1 KEY 1234 $senderPublicText", message)
        assertEquals(43, senderPublicText.length)
        assertArrayEquals(senderPublic, KeyMessage.parse(message.split(' '), 1234))
        assertNull(KeyMessage.parse(message.split(' '), 1235))
        assertNull(KeyMessage.parse(message.split(' '), 0))
        for (bad in listOf("KL1 KEY 1234", "$message extra", "KL1 KEY 1234 ${senderPublicText.dropLast(1)}", "KL1 KEY 1234 $senderPublicText=",
            "KL1 KEY 1234 ${senderPublicText.replace('_', '/').replace('-', '+').let { if (it == senderPublicText) "!" + it.drop(1) else it }}",
            "KL1 KEYS 1234 $senderPublicText", "KL2 KEY 1234 $senderPublicText"))
            assertNull(bad, KeyMessage.parse(bad.split(' '), 1234))
        // The same text as the PC (desktop/src-tauri/src/secure.rs) for the libsodium test key.
        val pcKey = byteArrayOf(0x07, 0xa3.toByte(), 0x7c, 0xbc.toByte(), 0x14, 0x20, 0x93.toByte(), 0xc8.toByte(), 0xb7.toByte(), 0x55,
            0xdc.toByte(), 0x1b, 0x10, 0xe8.toByte(), 0x6c, 0xb4.toByte(), 0x26, 0x37, 0x4a, 0xd1.toByte(), 0x6a, 0xa8.toByte(), 0x53,
            0xed.toByte(), 0x0b, 0xdf.toByte(), 0xc0.toByte(), 0xb2.toByte(), 0xb8.toByte(), 0x6d, 0x1c, 0x7c)
        assertEquals("KL1 KEY 305419896 B6N8vBQgk8i3VdwbEOhstCY3StFqqFPtC9_AsrhtHHw", KeyMessage.of(0x12345678, pcKey))
    }

    @Test fun senderOffersUntilAnsweredThenInstallsTheKeyOnce() {
        val filled = mutableListOf<ByteArray>()
        val key = SenderKey { filled += it; it.fill(9) }
        assertNull(key.encrypted)
        val first = key.start(77) { secret -> assertTrue(secret.all { it == 9.toByte() }); senderPublic }
        assertEquals(KeyMessage.of(77, senderPublic), first)
        assertEquals(SenderKey.State.OFFERED, key.state)
        assertNull(key.encrypted)
        assertEquals(first, key.tick())
        // Answers for another session, malformed, or refused by the native side are ignored.
        val installs = mutableListOf<Pair<ByteArray, ByteArray>>()
        assertFalse(key.receive(KeyMessage.of(78, hostPublic).split(' ')) { s, h -> installs += s.copyOf() to h; true })
        assertFalse(key.receive("KL1 KEY 77 short".split(' ')) { _, _ -> true })
        assertFalse(key.receive(KeyMessage.of(77, hostPublic).split(' ')) { _, _ -> false })
        assertEquals(SenderKey.State.OFFERED, key.state)
        // The main device's answer: the secret and its public key are installed, the secret wiped.
        assertTrue(key.receive(KeyMessage.of(77, hostPublic).split(' ')) { s, h -> installs += s.copyOf() to h; true })
        assertEquals(SenderKey.State.ENCRYPTED, key.state)
        assertEquals(true, key.encrypted)
        assertTrue(installs.single().first.all { it == 9.toByte() })
        assertArrayEquals(hostPublic, installs.single().second)
        assertTrue("the secret is wiped", filled.single().all { it == 0.toByte() })
        assertNull(key.tick())
        assertFalse(key.receive(KeyMessage.of(77, hostPublic).split(' ')) { _, _ -> true })
        assertEquals(1, installs.size)
    }

    @Test fun anOlderMainDeviceNeverAnswersAndTheSessionStaysPlain() {
        val key = SenderKey { it.fill(1) }
        var offers = if (key.start(5) { senderPublic } != null) 1 else 0
        while (key.tick() != null) offers++
        assertEquals(SenderKey.MAX_OFFERS, offers)
        assertEquals(SenderKey.State.PLAIN, key.state)
        assertEquals(false, key.encrypted)
        assertFalse(key.receive(KeyMessage.of(5, hostPublic).split(' ')) { _, _ -> true })
        // A new session asks again; no public key (native refused) means plain at once.
        assertNotNull(key.start(6) { senderPublic })
        assertNull(key.encrypted)
        assertNull(key.start(7) { null })
        assertEquals(false, key.encrypted)
        key.reset()
        assertEquals(SenderKey.State.NONE, key.state)
        assertNull(key.encrypted)
    }

    @Test fun mainDeviceAnswersEachSessionsFirstKeyAndRepeatsTheSameAnswer() {
        val replies = mutableListOf<Triple<String, InetAddress, Int>>()
        val agreed = mutableListOf<Pair<Int, ByteArray>>()
        var refuse = false
        val host = HostSessions({ 0L }, { _, _, _ -> true }, {}, agree = { id, key ->
            if (refuse) null else hostPublic.also { agreed += id to key }
        }) { m, ip, port -> replies += Triple(m, ip, port) }
        val phone = InetAddress.getByName("192.168.1.30")
        fun command(text: String, ip: InetAddress = phone, port: Int = 50000) = host.receive(text.split(' '), ip, port)
        command("KL1 CONNECT n1")
        val id = replies.last().first.removePrefix("KL1 ACCEPT n1 ").toInt()
        replies.clear()
        command(KeyMessage.of(id, senderPublic))
        assertEquals(Triple(KeyMessage.of(id, hostPublic), phone, 50000), replies.single())
        assertEquals(id, agreed.single().first); assertArrayEquals(senderPublic, agreed.single().second)
        // A repeat (the answer was lost) gets the same answer without a new agreement.
        command(KeyMessage.of(id, senderPublic))
        assertEquals(2, replies.size); assertEquals(KeyMessage.of(id, hostPublic), replies.last().first)
        assertEquals(1, agreed.size)
        // Another key for the session, another address or port, an unknown session, malformed: nothing.
        command(KeyMessage.of(id, hostPublic))
        command(KeyMessage.of(id, senderPublic), port = 50001)
        command(KeyMessage.of(id, senderPublic), InetAddress.getByName("192.168.1.31"))
        command(KeyMessage.of(id + 1, senderPublic))
        command("KL1 KEY $id nonsense")
        assertEquals(2, replies.size); assertEquals(1, agreed.size)
        // A session whose agreement is refused (bad key) gets no answer and may offer again.
        command("KL1 CONNECT n2")
        val other = replies.last().first.removePrefix("KL1 ACCEPT n2 ").toInt()
        refuse = true
        command(KeyMessage.of(other, senderPublic))
        assertTrue(replies.last().first.startsWith("KL1 ACCEPT"))
        refuse = false
        command(KeyMessage.of(other, senderPublic))
        assertEquals(KeyMessage.of(other, hostPublic), replies.last().first)
    }

    @Test fun olderMainDevicesIgnoreTheOffer() {
        // Without an agreement (the default), a KEY is like any unknown word: no reply, the session lives on.
        val replies = mutableListOf<String>()
        val host = HostSessions({ 0L }, { _, _, _ -> true }, {}) { m, _, _ -> replies += m }
        val phone = InetAddress.getByName("192.168.1.40")
        host.receive("KL1 CONNECT x".split(' '), phone, 1)
        val id = replies.last().removePrefix("KL1 ACCEPT x ").toInt()
        host.receive(KeyMessage.of(id, senderPublic).split(' '), phone, 1)
        assertEquals(1, replies.size); assertEquals(1, host.size)
    }
}
