package com.karaokelink.core.network

import com.karaokelink.domain.ChannelKind
import org.junit.Assert.*
import org.junit.Test
import java.net.InetAddress
import java.util.Base64

/** HELLO: format, limits, and the sender -> host flow over a fake transport. */
class HelloTest {
    private val id = "0123456789abcdef0123456789abcdef"
    private fun b64(text: String) = Base64.getUrlEncoder().withoutPadding().encodeToString(text.toByteArray(Charsets.UTF_8))

    @Test fun keyMatchesTheDesktopHost() {
        // Same vector as desktop/src-tauri/src/devices.rs.
        assertEquals("3eb1bd439947", Hello.deviceKey(id))
        assertNotEquals(Hello.deviceKey(id), Hello.deviceKey("0123456789abcdef0123456789abcdee"))
    }
    @Test fun messageRoundTripsThaiAndEmojiNames() {
        val message = Hello.message(77, id, "น้อง Mic 🎤")
        assertEquals("KL1 HELLO 77 $id 4LiZ4LmJ4Lit4LiHIE1pYyDwn46k", message)
        assertEquals(Hello.Parsed(77, "3eb1bd439947", "น้อง Mic 🎤"), Hello.parse(message.split(' ')))
        // An empty name still makes a valid message that reads as "no name".
        val empty = Hello.message(5, id, " \n ")
        assertEquals(Hello.Parsed(5, "3eb1bd439947", null), Hello.parse(empty.split(' ')))
        assertTrue(message.toByteArray().size < 512)
        // The longest name (32 four-byte characters) still fits the 512-byte control limit.
        val longest = Hello.message(Int.MAX_VALUE, "a".repeat(64), "🎤".repeat(40))
        assertTrue(longest.toByteArray().size < 512)
        assertEquals(Hello.MAX_NAME_CHARS, Hello.parse(longest.split(' '))!!.name!!.codePointCount(0, 64))
    }
    @Test fun namesAreCleanedAndCut() {
        assertEquals("ab c", Hello.cleanName("a‮b\n\t c\u0000"))
        assertEquals("Karaoke PC", Hello.cleanName("  Karaoke   PC  "))
        assertNull(Hello.cleanName(" \u0007​ "))
        assertEquals(32, Hello.cleanName("ก".repeat(40))!!.length)
        // A cut never ends in a space.
        assertEquals("a".repeat(31), Hello.cleanName("a".repeat(31) + " bcd"))
        // Padding is optional when parsing.
        val padded = Base64.getUrlEncoder().encodeToString("x\u0001y".toByteArray())
        assertEquals("xy", Hello.parse(listOf("KL1", "HELLO", "5", id, padded))!!.name)
    }
    @Test fun malformedHellosAreRejected() {
        val name = b64("name")
        val tooLong = b64("x".repeat(130))
        assertTrue(tooLong.length > Hello.MAX_NAME_FIELD)
        for (bad in listOf(
            listOf("KL1", "HELLO", "5", id), listOf("KL1", "HELLO", "5", id, name, "extra"),
            listOf("KL1", "HELLO", "0", id, name), listOf("KL1", "HELLO", "-3", id, name), listOf("KL1", "HELLO", "x", id, name),
            listOf("KL1", "HELLO", "5", "short", name), listOf("KL1", "HELLO", "5", "0123456789abcdef!", name),
            listOf("KL1", "HELLO", "5", "a".repeat(65), name), listOf("KL1", "HELLO", "5", id, "not base64!"),
            listOf("KL1", "HELLO", "5", id, "bmFtZQ+/"), listOf("KL1", "HELLO", "5", id, ""),
            listOf("KL1", "HELLO", "5", id, tooLong), listOf("KL1", "HELLO", "5", id, "_w"),
            listOf("KL2", "HELLO", "5", id, name)))
            assertNull(bad.toString(), Hello.parse(bad))
    }
    @Test fun senderSendsHelloAfterAcceptAndTheHostNamesTheSession() {
        val sent = mutableListOf<String>()
        val host = HostSessions({ 0L }, { _, _, _ -> true }, {}) { message, _, _ -> sent += message }
        val phone = InetAddress.getByName("192.168.1.40")
        var nonces = 0
        val shake = SenderHandshake(ChannelKind.MIC, 0) { "n${++nonces}" }
        var name = "Phone of Nok"
        val hello = SenderHello(id) { name }
        assertNull("nothing before ACCEPT", hello.tick())
        host.receive(shake.message(0).split(' '), phone, 50000)
        val accept = shake.accept(sent.last().split(' '))!!
        // The repository sends HELLO with ACCEPT, then repeats it on the next two ticks only.
        val first = hello.accepted(accept.id)
        assertEquals(Hello.message(accept.id, id, "Phone of Nok"), first)
        host.receive(first.split(' '), phone, 50000)
        assertEquals(HostSessions.Session(accept.id, ChannelKind.MIC, "192.168.1.40", false, "3eb1bd439947", "Phone of Nok"),
            host.sessions.single())
        assertNotNull(hello.tick()); assertNotNull(hello.tick()); assertNull(hello.tick())
        // No reply is ever sent for HELLO (ACCEPT was the last message).
        assertEquals(1, sent.size)
        // A rename goes out at once and updates the name; another device id is ignored.
        name = "Nok"
        host.receive(hello.renamed()!!.split(' '), phone, 50000)
        assertEquals("Nok", host.sessions.single().name)
        host.receive(Hello.message(accept.id, "ffffffffffffffff", "Other").split(' '), phone, 50000)
        assertEquals("3eb1bd439947", host.sessions.single().device)
        assertEquals("Nok", host.sessions.single().name)
        // Someone else (another port) cannot name this session.
        host.receive(Hello.message(accept.id, id, "Spoof").split(' '), phone, 50001)
        assertEquals("Nok", host.sessions.single().name)
        hello.reset()
        assertNull(hello.tick()); assertNull(hello.renamed())
    }
    /** The 0.5 Android host table: HELLO parses its id, matches neither PING nor BYE, no reply. */
    @Test fun a05HostIgnoresHello() {
        val replies = mutableListOf<String>()
        val removed = mutableListOf<Int>()
        val old = object {
            val peers = mutableMapOf(7 to InetAddress.getByName("192.168.1.2"))
            fun receive(parts: List<String>, ip: InetAddress) {
                if (parts.size < 3 || parts[0] != "KL1" || parts[1] == "CONNECT") return
                val id = parts[2].toIntOrNull() ?: return
                if (peers[id] != ip) return
                if (parts[1] == "PING" && parts.size == 4 && parts[3].length < 24) replies += "KL1 PONG $id ${parts[3]}"
                else if (parts[1] == "BYE" && parts.size == 3) { removed += id; peers.remove(id) }
            }
        }
        old.receive(Hello.message(7, id, "Nok").split(' '), InetAddress.getByName("192.168.1.2"))
        assertTrue(replies.isEmpty() && removed.isEmpty() && old.peers.size == 1)
    }
}
