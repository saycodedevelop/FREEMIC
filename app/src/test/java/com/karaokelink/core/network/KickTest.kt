package com.karaokelink.core.network

import com.karaokelink.domain.ChannelKind
import org.junit.Assert.*
import org.junit.Test
import java.net.InetAddress

/** Disconnect with a cooldown (docs/PROTOCOL.md "KICK and cooldowns"): main device and sender. */
class KickTest {
    private var time = 1_000L
    private val active = mutableMapOf<Int, String>()
    private val replies = mutableListOf<Triple<String, InetAddress, Int>>()
    private val cooldowns = Cooldowns { time }
    private val host = HostSessions({ time }, { id, ip, _ -> active[id] = ip; true }, { active.remove(it) }, cooldowns) { m, ip, port -> replies += Triple(m, ip, port) }
    private val phone = InetAddress.getByName("192.168.1.31")
    private val other = InetAddress.getByName("192.168.1.32")
    private val device = "0123456789abcdef0123456789abcdef"
    private fun command(text: String, ip: InetAddress = phone, port: Int = 50001) = host.receive(text.split(' '), ip, port)
    private fun connect(nonce: String, ip: InetAddress = phone, port: Int = 50001): Int {
        command("KL1 CONNECT $nonce", ip, port)
        return replies.last().first.removePrefix("KL1 ACCEPT $nonce ").toInt()
    }
    private fun hello(id: Int, ip: InetAddress = phone, port: Int = 50001) =
        command(Hello.message(id, device, "Nok"), ip, port)

    @Test fun kickRemovesTheSessionAndTellsTheSenderTwice() {
        val id = connect("a"); hello(id)
        replies.clear()
        assertTrue(host.kick(id, 30, "Nok"))
        assertEquals(0, host.size); assertTrue(active.isEmpty())
        assertEquals(List(2) { Triple("KL1 KICK $id 30", phone, 50001) }, replies)
        assertFalse(host.kick(id, 30))
        // The cooldown is listed with the channel's name and device key.
        val listed = cooldowns.list().single()
        assertEquals("Nok", listed.name); assertEquals(Hello.deviceKey(device), listed.deviceId)
        assertEquals("192.168.1.31", listed.address); assertEquals(ChannelKind.MIC, listed.kind); assertEquals(30, listed.secondsLeft)
    }

    @Test fun aLostKickIsRepeatedForEveryMessageOfTheOldSession() {
        val id = connect("a")
        host.kick(id, 10)
        replies.clear()
        time += 2_500
        command("KL1 PING $id 99")
        assertEquals(Triple("KL1 KICK $id 8", phone, 50001), replies.single())
        command("KL1 SET $id 1 muted=1"); command(Hello.message(id, device, "Nok"))
        assertEquals(listOf("KL1 KICK $id 8", "KL1 KICK $id 8"), replies.drop(1).map { it.first })
        // Nobody else gets an answer for that session; BYE is not answered.
        replies.clear()
        command("KL1 PING $id 1", other); command("KL1 PING $id 1", phone, 50002); command("KL1 BYE $id")
        assertTrue(replies.isEmpty())
    }

    @Test fun nowLetsTheDeviceRejoinAtOnceAndStillAnswersItsOldSession() {
        val id = connect("a")
        host.kick(id, 0)
        assertEquals("KL1 KICK $id 0", replies.last().first)
        assertTrue(cooldowns.list().isEmpty())
        val again = connect("b")
        assertNotEquals(id, again); assertEquals(1, host.size)
        command("KL1 PING $id 5")
        assertEquals("KL1 KICK $id 0", replies.last().first)
        // After 10 s the old session is forgotten.
        time += HostSessions.KICK_ANSWER_MS + 1; command("KL1 PING $again 1")
        replies.clear(); command("KL1 PING $id 6")
        assertTrue(replies.isEmpty())
    }

    @Test fun aBlockedAddressIsRefusedWithTheTimeLeftThenAcceptedAfterTheCooldown() {
        val id = connect("a")
        host.kick(id, 5)
        time += 1_200
        command("KL1 CONNECT n2")
        assertEquals(Triple("KL1 FULL n2 BLOCKED 4", phone, 50001), replies.last())
        command("KL1 CONNECT st MUSIC STEREO", phone, 50009)
        assertEquals("KL1 FULL st BLOCKED 4", replies.last().first)
        assertEquals(0, host.size)
        // Another phone is not affected.
        assertTrue(connect("x", other) > 0)
        time += 3_900
        assertTrue(connect("n3") > 0)
        assertEquals(2, host.size)
    }

    @Test fun allowBackEndsACooldownEarly() {
        host.kick(connect("a"), 60)
        command("KL1 CONNECT b")
        assertTrue(replies.last().first.startsWith("KL1 FULL b BLOCKED "))
        assertTrue(cooldowns.allow(cooldowns.list().single().id))
        assertFalse(cooldowns.allow(12345))
        assertTrue(connect("c") > 0)
    }

    @Test fun aBlockedDeviceOnANewAddressIsKickedAtItsHello() {
        val id = connect("a"); hello(id)
        host.kick(id, 30)
        time += 5_000
        // The phone came back on another address: accepted (only its address is known)...
        val again = connect("b", other)
        replies.clear()
        hello(again, other)
        // ...and dropped as soon as its HELLO shows the blocked device.
        assertEquals(0, host.size); assertTrue(active.isEmpty())
        assertEquals(List(2) { Triple("KL1 KICK $again 25", other, 50001) }, replies)
        // Its new address is refused too.
        command("KL1 CONNECT c", other)
        assertEquals("KL1 FULL c BLOCKED 25", replies.last().first)
        assertEquals(1, cooldowns.list().size)
    }

    @Test fun cooldownsExpireAndAreListedSoonestFirst() {
        host.kick(connect("a"), 60)
        host.kick(connect("b", other), 5)
        assertEquals(listOf(5, 60), cooldowns.list().map { it.secondsLeft })
        time += 5_000
        assertEquals(listOf(55), cooldowns.list().map { it.secondsLeft })
        time += 55_000
        assertTrue(cooldowns.list().isEmpty())
    }

    /**
     * Senders 0.2–0.7.x parse FULL by its word and nonce only (git history of
     * AndroidSessionRepository: `"FULL" -> if (p[2] == nonce)` / `handshake?.owns(p[2])`), so the
     * extended refusal still reads as FULL to them; after the cooldown they are accepted.
     */
    @Test fun anOldSenderReadsTheRefusalAsFullAndIsAcceptedAfterTheCooldown() {
        fun oldSenderSaysFull(message: String, nonce: String): Boolean {
            val p = message.split(' ')
            if (p.size < 3 || p[0] != "KL1") return false
            return p[1] == "FULL" && p[2] == nonce
        }
        host.kick(connect("a"), 10)
        command("KL1 CONNECT old1")
        assertTrue(oldSenderSaysFull(replies.last().first, "old1"))
        // An old sender ignores KICK (unknown word): its pings are only answered with KICK, so it
        // times out as before.
        assertFalse(replies.any { it.first.startsWith("KL1 PONG") })
        time += 10_000
        command("KL1 CONNECT old2")
        assertTrue(replies.last().first.startsWith("KL1 ACCEPT old2 "))
    }

    @Test fun senderParsesKickAndBlockedStrictly() {
        assertEquals(30, SenderRejoin.parseKick("KL1 KICK 77 30".split(' '), 77))
        assertEquals(0, SenderRejoin.parseKick("KL1 KICK 77 0".split(' '), 77))
        assertEquals(3600, SenderRejoin.parseKick("KL1 KICK 77 3600".split(' '), 77))
        for (bad in listOf("KL1 KICK 78 30", "KL1 KICK 77", "KL1 KICK 77 30 x", "KL1 KICK 77 -1", "KL1 KICK 77 3601",
            "KL1 KICK 77 1e3", "KL1 KICK 77 ", "KL1 kick 77 30", "KL2 KICK 77 30"))
            assertNull(bad, SenderRejoin.parseKick(bad.split(' '), 77))
        assertNull(SenderRejoin.parseKick("KL1 KICK 0 30".split(' '), 0))
        val owns = { nonce: String -> nonce == "n1" }
        assertEquals(23, SenderRejoin.parseBlocked("KL1 FULL n1 BLOCKED 23".split(' '), owns))
        for (bad in listOf("KL1 FULL n1", "KL1 FULL n2 BLOCKED 23", "KL1 FULL n1 WAIT 23", "KL1 FULL n1 BLOCKED",
            "KL1 FULL n1 BLOCKED 23 x", "KL1 FULL n1 BLOCKED x"))
            assertNull(bad, SenderRejoin.parseBlocked(bad.split(' '), owns))
        assertEquals(HostSessions.blockedMessage("n1", 23), "KL1 FULL n1 BLOCKED 23")
        assertEquals(HostSessions.kickMessage(9, 5), "KL1 KICK 9 5")
    }

    @Test fun senderCountsDownProbesEveryTwoSecondsAndRejoinsAtZero() {
        val rejoin = SenderRejoin()
        assertFalse(rejoin.waiting); assertEquals(SenderRejoin.Step.WAIT, rejoin.tick(0))
        rejoin.start(10_000, 5)
        assertTrue(rejoin.waiting); assertEquals(5, rejoin.secondsLeft(10_000))
        assertEquals(SenderRejoin.Step.WAIT, rejoin.tick(10_500)); assertEquals(5, rejoin.secondsLeft(10_500))
        assertEquals(4, rejoin.secondsLeft(11_000))
        assertEquals(SenderRejoin.Step.PROBE, rejoin.tick(12_000))
        assertEquals(SenderRejoin.Step.WAIT, rejoin.tick(13_500))
        assertEquals(SenderRejoin.Step.PROBE, rejoin.tick(14_000))
        // A refusal refreshes the countdown (and the probe timer).
        rejoin.start(14_100, 3)
        assertEquals(SenderRejoin.Step.WAIT, rejoin.tick(15_000))
        assertEquals(SenderRejoin.Step.PROBE, rejoin.tick(16_100))
        assertEquals(SenderRejoin.Step.REJOIN, rejoin.tick(17_100))
        assertFalse(rejoin.waiting); assertEquals(0, rejoin.secondsLeft(17_100))
        rejoin.start(0, 9); rejoin.reset()
        assertFalse(rejoin.waiting)
    }

    /** The whole exchange: a 0.8 sender kicked for 4 s rejoins by itself, refused while blocked. */
    @Test fun aKickedSenderRejoinsByItselfAfterTheCooldown() {
        val id = connect("a")
        host.kick(id, 4)
        val rejoin = SenderRejoin()
        rejoin.start(time, SenderRejoin.parseKick(replies.last().first.split(' '), id)!!)
        var nonce = 0
        var session = 0
        while (session == 0 && time < 20_000) {
            time += 500
            val step = rejoin.tick(time)
            if (step == SenderRejoin.Step.WAIT) continue
            val n = "r${nonce++}"
            command("KL1 CONNECT $n")
            val reply = replies.last().first.split(' ')
            SenderRejoin.parseBlocked(reply) { it == n }?.let { rejoin.start(time, it) }
            if (reply[1] == "ACCEPT") session = reply[3].toInt()
        }
        assertTrue(session > 0)
        assertEquals(5_000L, time) // kicked at 1 s for 4 s: back exactly when it ended
        assertEquals(1, host.size)
    }
}
