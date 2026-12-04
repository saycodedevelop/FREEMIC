package com.karaokelink.data

import com.karaokelink.core.audio.PeerStats
import com.karaokelink.core.audio.parsePeerStats
import com.karaokelink.core.network.HostSessions
import com.karaokelink.core.network.LinkCause
import com.karaokelink.core.network.LinkQuality
import com.karaokelink.core.network.LinkStats
import com.karaokelink.core.network.SharedChanges
import com.karaokelink.core.network.SyncMessage
import com.karaokelink.domain.AutoLevel
import com.karaokelink.domain.Channel
import com.karaokelink.domain.ChannelKind
import com.karaokelink.domain.DuckRole
import org.junit.Assert.*
import org.junit.Test

class HostChannelsTest {
    private val gains = mutableListOf<Pair<Int, Float>>()
    private val mutes = mutableListOf<Pair<Int, Boolean>>()
    private val channels = HostChannels({ id, gain -> gains += id to gain }, { id, muted -> mutes += id to muted })
    private val mic = HostSessions.Session(11, ChannelKind.MIC, "192.168.1.11")
    private val music = HostSessions.Session(22, ChannelKind.MUSIC, "192.168.1.22")

    @Test fun channelListCarriesKindAddressLevelAndBuffer() {
        val list = channels.update(listOf(mic, music), listOf(PeerStats(22, 0.5f, 15), PeerStats(11, 0.25f, 20)))
        assertEquals(listOf(
            Channel(11, ChannelKind.MIC, "192.168.1.11", 0.25f, 20, 1f, false),
            Channel(22, ChannelKind.MUSIC, "192.168.1.22", 0.5f, 15, 1f, false, popFilter = false, feedback = false, autoLevel = AutoLevel.OFF)), list)
        // A control-message refresh (no stats) keeps the last measurements.
        assertEquals(list, channels.update(listOf(mic, music), null))
        // A slot without stats this poll reads as idle; levels are clamped to 0..1.
        val next = channels.update(listOf(mic, music), listOf(PeerStats(11, 3f, 20)))
        assertEquals(1f, next[0].level); assertEquals(0f, next[1].level); assertEquals(0, next[1].bufferMs)
    }
    @Test fun settersApplyNativelyClampAndShowInTheList() {
        channels.update(listOf(mic, music), null)
        assertTrue(channels.setGain(11, 1.5f))
        assertTrue(channels.setGain(22, 5f))
        assertTrue(channels.setMuted(22, true))
        assertEquals(listOf(11 to 1.5f, 22 to 2f), gains)
        assertEquals(listOf(22 to true), mutes)
        assertEquals(listOf(1.5f, 2f), channels.channels.map { it.gain })
        assertEquals(listOf(false, true), channels.channels.map { it.muted })
        // Survives refreshes while the session lives.
        val refreshed = channels.update(listOf(mic, music), listOf(PeerStats(11, 0.1f, 15)))
        assertEquals(listOf(1.5f, 2f), refreshed.map { it.gain }); assertTrue(refreshed[1].muted)
        channels.setGain(11, -1f)
        assertEquals(0f, channels.channels[0].gain)
    }
    @Test fun unknownIdsAndInvalidGainsAreIgnored() {
        channels.update(listOf(mic), null)
        assertFalse(channels.setGain(99, 1f)); assertFalse(channels.setMuted(99, true))
        assertFalse(channels.setGain(11, Float.NaN)); assertFalse(channels.setGain(11, Float.POSITIVE_INFINITY))
        assertTrue(gains.isEmpty()); assertTrue(mutes.isEmpty())
        assertEquals(1f, channels.channels.single().gain)
    }
    @Test fun aNewSessionStartsAtDefaults() {
        channels.update(listOf(mic, music), null)
        channels.setGain(22, 0.3f); channels.setMuted(22, true)
        channels.update(listOf(mic), null) // music sender left
        val again = HostSessions.Session(33, ChannelKind.MUSIC, "192.168.1.22")
        val list = channels.update(listOf(mic, again), null)
        assertEquals(Channel(33, ChannelKind.MUSIC, "192.168.1.22", popFilter = false, feedback = false, autoLevel = AutoLevel.OFF), list[1])
        // Its old id is forgotten too, should a stale UI still send it.
        assertFalse(channels.setGain(22, 1f))
        channels.clear()
        assertTrue(channels.channels.isEmpty())
    }
    @Test fun nativePeerStatsDecodeSkipsEmptySlots() {
        // Stride 10: id, level float bits, buffer ms, feedback notches in use, format, concealed blocks,
        // (0.8.5) lost, recovered and late packets, and (0.9.1) 1 once its packets arrive encrypted.
        val raw = intArrayOf(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 42, 0.75f.toRawBits(), 15, 2, 2, 31, 9, 7, 3, 1,
            0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7, 0f.toRawBits(), 30, 0, 1, 0, 0, 0, 0, 0)
        assertEquals(listOf(PeerStats(42, 0.75f, 15, 2, 2, 31, 9, 7, 3, encrypted = true), PeerStats(7, 0f, 30, 0, 1)), parsePeerStats(raw))
        assertTrue(parsePeerStats(IntArray(80)).isEmpty())
        assertEquals(8, parsePeerStats(intArrayOf(5, 0, 0, 99, 0, 0, 0, 0, 0, 0)).single().feedbackNotches)
        assertEquals(0, parsePeerStats(intArrayOf(5, 0, 0, -1, 9, -4, -1, -2, -3, 7)).single().let {
            assertFalse(it.encrypted)
            it.feedbackNotches + it.format + it.missing + it.lost + it.recovered + it.late })
        // Format 3 (0.8.7, Opus with the previous packet) is kept: the channel shows Opus.
        assertEquals(3, parsePeerStats(intArrayOf(5, 0, 0, 0, 3, 0, 0, 0, 0, 0)).single().format)
    }
    @Test fun feedbackActivityComesFromPeerStatsForMicrophonesOnly() {
        channels.update(listOf(mic, music), listOf(PeerStats(11, 0.2f, 20, 3), PeerStats(22, 0.5f, 15, 2)))
        assertEquals(listOf(3, 0), channels.channels.map { it.feedbackActive })
        // A control-message refresh keeps it, and so does a settings change.
        assertEquals(listOf(3, 0), channels.update(listOf(mic, music), null).map { it.feedbackActive })
        assertTrue(channels.setGain(11, 0.8f))
        assertEquals(3, channels.channels[0].feedbackActive)
        // Suppression off: no status, even if the native count has not dropped yet.
        assertTrue(channels.setFeedback(11, false))
        assertEquals(0, channels.channels[0].feedbackActive)
        assertEquals(0, channels.update(listOf(mic, music), listOf(PeerStats(11, 0.2f, 20, 2))).first().feedbackActive)
        assertTrue(channels.setFeedback(11, true))
        assertEquals(listOf(8, 0), channels.update(listOf(mic, music), listOf(PeerStats(11, 0.2f, 20, 8))).map { it.feedbackActive })
        // Released notches clear it; a slot without stats reads as idle.
        assertEquals(0, channels.update(listOf(mic, music), listOf(PeerStats(11, 0.2f, 20, 0))).first().feedbackActive)
        channels.update(listOf(mic, music), listOf(PeerStats(11, 0.2f, 20, 1)))
        assertEquals(0, channels.update(listOf(mic, music), emptyList()).first().feedbackActive)
    }
    @Test fun senderRequestsApplyHereAndHostChangesGoBackAsState() {
        val applied = mutableListOf<String>()
        val memory = DeviceMemory()
        val shared = HostChannels(object : ChannelMixer {
            override fun gain(id: Int, gain: Float) { applied += "gain $id $gain" }
            override fun muted(id: Int, muted: Boolean) { applied += "muted $id $muted" }
            override fun eq(id: Int, bass: Float, treble: Float) { applied += "eq $id $bass $treble" }
            override fun reverb(id: Int, send: Float) { applied += "reverb $id $send" }
            override fun echo(id: Int, send: Float) { applied += "echo $id $send" }
        }, memory)
        shared.update(listOf(mic.copy(device = "abcdef012345"), music), null)
        assertFalse(shared.channels[0].synced)
        assertTrue(shared.syncMessages(0).isEmpty()) // an older phone never hears STATE
        // The phone announces itself, then mutes itself and raises its volume and bass.
        assertTrue(shared.request(SyncMessage.Set(11, 0, SharedChanges())))
        assertTrue(shared.channels[0].synced)
        assertEquals(listOf(11 to "KL1 STATE 11 1 0 muted=0 gain=1.00 bass=0.0 treble=0.0 reverb=0.00 echo=0.00"), shared.syncMessages(0))
        shared.request(SyncMessage.Set(11, 1, SharedChanges(muted = true, gain = 1.5f, bass = 6f)))
        assertEquals(listOf("muted 11 true", "gain 11 1.5", "eq 11 6.0 0.0"), applied)
        val c = shared.channels[0]
        assertTrue(c.muted && c.mutedBySender && c.gain == 1.5f && c.bass == 6f)
        assertEquals(1.5f, memory.get("abcdef012345")!!.gain) // remembered like a change made here
        assertTrue(shared.syncWaiting()) // 100 ms limit
        assertEquals(listOf(11 to "KL1 STATE 11 2 1 muted=1 gain=1.50 bass=6.0 treble=0.0 reverb=0.00 echo=0.00"), shared.syncMessages(100))
        // A repeat of the same request changes nothing but is confirmed again.
        applied.clear()
        shared.request(SyncMessage.Set(11, 1, SharedChanges(muted = true, gain = 1.5f, bass = 6f)))
        assertTrue(applied.isEmpty())
        assertEquals(1, shared.syncMessages(200).size)
        // Unmuted and reverb changed on this device: one STATE, the mute is no longer the phone's.
        shared.setMuted(11, false); shared.setReverb(11, 0.4f)
        assertEquals(listOf(11 to "KL1 STATE 11 3 1 muted=0 gain=1.50 bass=6.0 treble=0.0 reverb=0.40 echo=0.00"), shared.syncMessages(400))
        shared.setMuted(11, true)
        assertFalse(shared.channels[0].mutedBySender)
        // 0.8: the phone asks for echo; applied, remembered and confirmed.
        applied.clear()
        shared.request(SyncMessage.Set(11, 2, SharedChanges(echo = 0.3f)))
        assertEquals(listOf("echo 11 0.3"), applied)
        assertEquals(0.3f, shared.channels[0].echo)
        assertEquals(0.3f, memory.get("abcdef012345")!!.echo)
        assertEquals(listOf(11 to "KL1 STATE 11 4 2 muted=1 gain=1.50 bass=6.0 treble=0.0 reverb=0.40 echo=0.30"), shared.syncMessages(1000))
        // Reset clears it.
        applied.clear()
        shared.reset(11)
        assertTrue("echo 11 0.0" in applied)
        assertEquals(0f, shared.channels[0].echo)
        // A new session for the slot starts unmuted and not shared (the mute is never remembered).
        shared.update(listOf(music), null)
        shared.update(listOf(mic.copy(id = 12), music), null)
        assertFalse(shared.channels[0].muted || shared.channels[0].synced)
    }
    @Test fun echoIsForMicrophonesAndARememberedEchoIsNotPlayedOnMusic() {
        val echoes = mutableListOf<String>()
        val memory = DeviceMemory()
        val host = HostChannels(object : ChannelMixer {
            override fun gain(id: Int, gain: Float) {}
            override fun muted(id: Int, muted: Boolean) {}
            override fun echo(id: Int, send: Float) { echoes += "$id $send" }
        }, memory)
        host.update(listOf(mic.copy(device = "abcdef012345"), music), null)
        assertTrue(host.setEcho(11, 0.4f))
        assertFalse(host.setEcho(22, 0.4f))
        assertEquals(listOf("11 0.4"), echoes)
        // The same phone later sends music: no echo played, the value kept for the microphone.
        echoes.clear()
        host.update(listOf(music.copy(id = 33, device = "abcdef012345")), null)
        assertEquals(listOf("33 0.0"), echoes)
        assertEquals(0f, host.channels.single().echo)
        host.setGain(33, 1.2f)
        assertEquals(0.4f, memory.get("abcdef012345")!!.echo)
    }
    @Test fun duckingRolesFollowTheKindAndLoweredMusicIsRemembered() {
        val roles = mutableListOf<String>()
        val memory = DeviceMemory()
        val host = HostChannels(object : ChannelMixer {
            override fun gain(id: Int, gain: Float) {}
            override fun muted(id: Int, muted: Boolean) {}
            override fun duck(id: Int, role: Int) { roles += "$id $role" }
        }, memory)
        host.update(listOf(mic, music.copy(device = "abcdef012345")), null)
        assertEquals(listOf("11 ${DuckRole.VOICE}", "22 ${DuckRole.MUSIC}"), roles)
        assertFalse(host.channels[1].duck)
        // Only music can be lowered; it is remembered for the device.
        assertFalse(host.setDuck(11, true))
        assertTrue(host.setDuck(22, true))
        assertEquals("22 ${DuckRole.LOWERED}", roles.last())
        assertTrue(host.channels[1].duck)
        assertTrue(memory.get("abcdef012345")!!.duck)
        // The device reconnects with a new session: lowered again after its HELLO.
        roles.clear()
        host.update(listOf(mic), null)
        host.update(listOf(mic, music.copy(id = 23, device = "abcdef012345")), null)
        assertEquals(listOf("23 ${DuckRole.MUSIC}", "23 ${DuckRole.LOWERED}"), roles)
        // Reset turns it off.
        host.reset(23)
        assertEquals("23 ${DuckRole.MUSIC}", roles.last())
        assertFalse(host.channels.single { it.id == 23 }.duck)
    }
    /** 0.8.8: the MC's microphone (talk-over) is a microphone setting, remembered for the device. */
    @Test fun theMcsMicrophoneIsAMicrophoneSettingAndIsRemembered() {
        val roles = mutableListOf<String>()
        val memory = DeviceMemory()
        val host = HostChannels(object : ChannelMixer {
            override fun gain(id: Int, gain: Float) {}
            override fun muted(id: Int, muted: Boolean) {}
            override fun duck(id: Int, role: Int) { roles += "$id $role" }
        }, memory)
        host.update(listOf(mic.copy(device = "abcdef012345"), music), null)
        assertFalse(host.channels[0].talkover)
        assertFalse(host.setTalkover(22, true)) // music: no
        assertTrue(host.setTalkover(11, true))
        assertEquals("11 ${DuckRole.TALKOVER}", roles.last())
        assertTrue(host.channels[0].talkover)
        assertTrue(memory.get("abcdef012345")!!.talkover)
        // The same phone as a music sender: plain music, the microphone setting kept.
        roles.clear()
        host.update(listOf(music.copy(id = 24, device = "abcdef012345")), null)
        assertEquals(listOf("24 ${DuckRole.MUSIC}"), roles)
        host.setGain(24, 1.1f)
        assertTrue(memory.get("abcdef012345")!!.talkover)
        assertFalse(host.channels.single().talkover)
        // A microphone again: the MC's from its HELLO on; off is a plain voice; reset too.
        roles.clear()
        host.update(listOf(mic.copy(id = 25, device = "abcdef012345")), null)
        assertEquals(listOf("25 ${DuckRole.VOICE}", "25 ${DuckRole.TALKOVER}"), roles)
        assertTrue(host.setTalkover(25, false))
        assertEquals("25 ${DuckRole.VOICE}", roles.last())
        assertFalse(memory.get("abcdef012345")!!.talkover)
        host.setTalkover(25, true)
        host.reset(25)
        assertEquals("25 ${DuckRole.VOICE}", roles.last())
        assertFalse(host.channels.single().talkover)
    }
    @Test fun olderSendersAndMusicKeepLocalControls() {
        channels.update(listOf(mic, music), null)
        assertTrue(channels.setMuted(11, true))
        assertTrue(channels.setMuted(22, true))
        assertEquals(listOf(11 to true, 22 to true), mutes)
        assertTrue(channels.channels.all { it.muted && !it.mutedBySender && !it.synced })
        assertFalse(channels.request(SyncMessage.Set(99, 1, SharedChanges(muted = true)))) // unknown session
        assertTrue(channels.syncMessages(0).isEmpty())
    }
    /** 0.8.4: each channel's signal light from its dropouts (concealed blocks) in the last 10 s. */
    @Test fun signalQualityFollowsDropoutsOfTheLastTenSeconds() {
        var time = 0L
        val rated = HostChannels(object : ChannelMixer {
            override fun gain(id: Int, gain: Float) {}
            override fun muted(id: Int, muted: Boolean) {}
        }, DeviceMemory(), { time })
        fun poll(micMissing: Int, musicMissing: Int) =
            rated.update(listOf(mic, music), listOf(PeerStats(11, 0f, 10, missing = micMissing), PeerStats(22, 0f, 10, missing = musicMissing))).map { it.signal }
        assertEquals(listOf(LinkQuality.GOOD, LinkQuality.GOOD), poll(0, 0))
        time = 500; assertEquals(listOf(LinkQuality.FAIR, LinkQuality.GOOD), poll(12, 3))
        time = 1_000; assertEquals(listOf(LinkQuality.POOR, LinkQuality.GOOD), poll(80, 3))
        // A control-message refresh (no stats) and a setting change keep the light.
        assertEquals(LinkQuality.POOR, rated.update(listOf(mic, music), null)[0].signal)
        rated.setGain(11, 0.5f)
        assertEquals(LinkQuality.POOR, rated.channels[0].signal)
        // Ten quiet seconds later: green again.
        time = 11_500; assertEquals(listOf(LinkQuality.GOOD, LinkQuality.GOOD), poll(80, 3))
        // A new session of the same slot id starts green.
        rated.update(listOf(music), null)
        time = 12_000; assertEquals(LinkQuality.GOOD, rated.update(listOf(mic), listOf(PeerStats(11, 0f, 10, missing = 200))).single().signal)
        // 0.8.5: the cause and the counts of the window, with the phone's KL1 HEALTH.
        val reporting = mic.copy(paused = 0, rssi = -64)
        time = 30_000; rated.update(listOf(reporting), listOf(PeerStats(11, 0f, 10, missing = 200, lost = 10, recovered = 10, late = 0)))
        time = 31_000
        val late = rated.update(listOf(reporting), listOf(PeerStats(11, 0f, 10, missing = 220, lost = 14, recovered = 12, late = 30))).single()
        assertEquals(LinkQuality.FAIR, late.signal); assertEquals(LinkCause.WIFI_LATE, late.signalCause)
        assertEquals(LinkStats(dropouts = 20, lost = 4, recovered = 2, late = 30, paused = 0, rssi = -64), late.link)
        time = 32_000
        val paused = rated.update(listOf(reporting.copy(paused = 40)), listOf(PeerStats(11, 0f, 10, missing = 290, lost = 14, recovered = 12, late = 40))).single()
        assertEquals(LinkQuality.POOR, paused.signal); assertEquals(LinkCause.PHONE, paused.signalCause)
        // A setting change keeps them.
        rated.setGain(11, 0.7f)
        assertEquals(LinkCause.PHONE, rated.channels.single().signalCause); assertEquals(40, rated.channels.single().link.paused)
    }
}
