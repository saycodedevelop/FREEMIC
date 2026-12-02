package com.karaokelink.data

import com.karaokelink.core.audio.parseLatency
import com.karaokelink.core.network.Hello
import com.karaokelink.core.network.HostSessions
import com.karaokelink.domain.AutoLevel
import com.karaokelink.domain.BufferMode
import com.karaokelink.domain.Channel
import com.karaokelink.domain.ChannelKind
import com.karaokelink.domain.LatencyFailure
import com.karaokelink.domain.LatencyMeasurement
import com.karaokelink.domain.LatencyState
import com.karaokelink.domain.RememberedDevice
import org.junit.Assert.*
import org.junit.Test

/** Per-device memory, channel DSP/name setters and the latency result decoding. */
class DeviceMemoryTest {
    private fun key(n: Int) = Hello.deviceKey("device-%04d".format(n))
    private var stored: String? = null
    private var writes = 0
    private fun memory() = DeviceMemory({ stored }, { stored = it; writes++ })

    @Test fun memoryPersistsBoundedInLruOrderAndWritesOnlyOnFlush() {
        val memory = memory()
        for (n in 0 until 70) memory.remember(RememberedDevice(key(n), "Nok $n", n / 100f, 3f, -2f, 0.25f, true))
        assertEquals(0, writes)
        memory.flush(); memory.flush()
        assertEquals(1, writes)
        assertEquals(DeviceMemory.MAX_DEVICES, memory.devices.size)
        assertNull(memory.get(key(5))); assertNotNull(memory.get(key(6)))
        memory.touch(key(6))
        memory.flush()
        val loaded = memory()
        assertEquals(memory.devices, loaded.devices)
        assertEquals(key(6), loaded.devices.first().deviceId)
        assertEquals(RememberedDevice(key(69), "Nok 69", 0.69f, 3f, -2f, 0.25f, true), loaded.get(key(69)))
        assertTrue(memory.forget(key(69))); assertFalse(memory.forget(key(69)))
        memory.flush()
        assertNull(memory().get(key(69)))
    }
    @Test fun damagedDataIsClampedOrSkipped() {
        val good = RememberedDevice("abcdefabcdef", "A\u0000B", 9f, -40f, 0f, 2f, false)
        stored = DeviceMemory.encode(listOf(good)) + "\nnot-a-key\t1\t0\t0\t0\t0\t" + "\nabcdefabcde0\tNaN\t0\t0\t0\t0\t" +
            "\nabcdefabcde1\t1\t0\t0\t0\t0\t***" + "\nshort\tline"
        val memory = memory()
        assertEquals(listOf(RememberedDevice("abcdefabcdef", "AB", 2f, -12f, 0f, 1f, false)), memory.devices)
        stored = "something else"
        assertTrue(memory().devices.isEmpty())
        stored = null
        assertTrue(memory().devices.isEmpty())
    }

    private class FakeMixer : ChannelMixer {
        val calls = mutableListOf<String>()
        override fun gain(id: Int, gain: Float) { calls += "gain $id $gain" }
        override fun muted(id: Int, muted: Boolean) { calls += "muted $id $muted" }
        override fun eq(id: Int, bass: Float, treble: Float) { calls += "eq $id $bass $treble" }
        override fun reverb(id: Int, send: Float) { calls += "reverb $id $send" }
        override fun vocalRemoval(id: Int, enabled: Boolean) { calls += "vocal $id $enabled" }
        override fun pitch(id: Int, semitones: Int) { calls += "pitch $id $semitones" }
    }
    private val device = Hello.deviceKey("0123456789abcdef")
    private val mic = HostSessions.Session(11, ChannelKind.MIC, "192.168.1.11")
    private val music = HostSessions.Session(22, ChannelKind.MUSIC, "192.168.1.22", stereo = true)

    @Test fun dspAndNameSettersApplyClampAndShowInTheList() {
        val mixer = FakeMixer()
        val channels = HostChannels(mixer, memory())
        channels.update(listOf(mic, music), null)
        assertTrue(channels.setEq(11, 20f, -3f))
        assertTrue(channels.setReverb(11, 0.4f))
        assertTrue(channels.setReverb(22, 5f))
        assertFalse("mono channels cannot remove vocals", channels.setVocalRemoval(11, true))
        assertTrue(channels.setVocalRemoval(11, false))
        assertTrue(channels.setVocalRemoval(22, true))
        assertTrue(channels.setName(22, "  Backing\ntrack "))
        assertFalse(channels.setEq(11, Float.NaN, 0f)); assertFalse(channels.setReverb(99, 0f)); assertFalse(channels.setName(99, "x"))
        assertEquals(listOf("eq 11 12.0 -3.0", "reverb 11 0.4", "reverb 22 1.0", "vocal 11 false", "vocal 22 true"), mixer.calls)
        val (first, second) = channels.channels
        assertEquals(Channel(11, ChannelKind.MIC, "192.168.1.11", bass = 12f, treble = -3f, reverb = 0.4f), first)
        assertEquals(Channel(22, ChannelKind.MUSIC, "192.168.1.22", stereo = true, name = "Backing track", customName = true,
            reverb = 1f, vocalRemoval = true, popFilter = false, feedback = false, autoLevel = AutoLevel.OFF), second)
        // Refreshes keep the settings while the session lives.
        assertEquals(channels.channels, channels.update(listOf(mic, music), null))
        // Blank name: back to the sender's (none yet).
        channels.setName(22, " ")
        assertEquals("", channels.channels[1].name); assertFalse(channels.channels[1].customName)
        // Without a HELLO nothing is remembered.
        channels.flush(); assertEquals(0, writes)
    }
    @Test fun aDeviceGetsItsSettingsBackWhenItReconnects() {
        val mixer = FakeMixer()
        val channels = HostChannels(mixer, memory())
        // The sender identified itself (HELLO) with its own name.
        val named = music.copy(device = device, name = "Tablet")
        channels.update(listOf(mic, named), null)
        assertEquals("Tablet", channels.channels[1].name); assertEquals(device, channels.channels[1].deviceId)
        channels.setGain(22, 1.5f); channels.setMuted(22, true); channels.setEq(22, 4f, -2f)
        channels.setReverb(22, 0.5f); channels.setVocalRemoval(22, true); channels.setName(22, "Karaoke")
        channels.flush()
        assertEquals(1, writes)
        assertEquals(RememberedDevice(device, "Karaoke", 1.5f, 4f, -2f, 0.5f, true), memory().get(device))
        // It leaves; the same device returns as a new session: defaults until HELLO, then restored.
        channels.update(listOf(mic), null)
        val again = HostSessions.Session(33, ChannelKind.MUSIC, "192.168.1.22", stereo = true)
        assertEquals(Channel(33, ChannelKind.MUSIC, "192.168.1.22", stereo = true, popFilter = false, feedback = false, autoLevel = AutoLevel.OFF),
            channels.update(listOf(mic, again), null)[1])
        mixer.calls.clear()
        val restored = channels.update(listOf(mic, again.copy(device = device, name = "Tablet")), null)[1]
        assertEquals(listOf("gain 33 1.5", "eq 33 4.0 -2.0", "reverb 33 0.5", "vocal 33 true", "pitch 33 0"), mixer.calls)
        assertEquals(Channel(33, ChannelKind.MUSIC, "192.168.1.22", gain = 1.5f, stereo = true, name = "Karaoke",
            customName = true, deviceId = device, bass = 4f, treble = -2f, reverb = 0.5f, vocalRemoval = true, popFilter = false,
            feedback = false, autoLevel = AutoLevel.OFF), restored)
        assertFalse("the mute is not remembered", restored.muted)
        // Applied once: later refreshes don't re-apply over live changes.
        channels.setGain(33, 0.8f); mixer.calls.clear()
        channels.update(listOf(mic, again.copy(device = device, name = "Tablet")), null)
        assertTrue(mixer.calls.isEmpty()); assertEquals(0.8f, channels.channels[1].gain)
        // Reset: defaults (mute kept), sender's name, device forgotten.
        channels.setMuted(33, true)
        assertTrue(channels.reset(33))
        assertEquals(Channel(33, ChannelKind.MUSIC, "192.168.1.22", muted = true, stereo = true, name = "Tablet", deviceId = device,
            popFilter = false, feedback = false, autoLevel = AutoLevel.OFF), channels.channels[1])
        assertTrue(channels.remembered.isEmpty())
        channels.flush()
        assertNull(memory().get(device))
        // forget() on a device that is not connected.
        channels.setGain(33, 1.2f)
        assertTrue(channels.forget(device)); assertFalse(channels.forget(device))
    }
    @Test fun keyChangeIsForMusicChannelsAndRememberedPerDevice() {
        val mixer = FakeMixer()
        val channels = HostChannels(mixer, memory())
        val named = music.copy(device = device, name = "Tablet")
        channels.update(listOf(mic, named), null)
        assertFalse("microphones are never transposed", channels.setPitch(11, 3))
        assertTrue("0 is always accepted", channels.setPitch(11, 0))
        assertTrue(channels.setPitch(22, -9))
        assertFalse(channels.setPitch(99, 1))
        assertEquals(listOf("pitch 22 -6"), mixer.calls)
        assertEquals(listOf(0, -6), channels.channels.map { it.pitch })
        channels.flush()
        assertEquals(-6, memory().get(device)!!.pitch)
        // The same device as a microphone: everything else applies, the key change stays remembered.
        channels.update(listOf(mic), null)
        val asMic = HostSessions.Session(44, ChannelKind.MIC, "192.168.1.22", device = device)
        mixer.calls.clear()
        val restored = channels.update(listOf(mic, asMic), null)[1]
        assertEquals(0, restored.pitch)
        assertTrue(mixer.calls.none { it.startsWith("pitch") })
        channels.setGain(44, 0.7f); channels.flush()
        assertEquals(0.7f to -6, memory().get(device)!!.let { it.gain to it.pitch })
        // Back as music: restored; reset returns to the original key and forgets the device.
        channels.update(listOf(mic), null)
        val again = HostSessions.Session(55, ChannelKind.MUSIC, "192.168.1.22", stereo = true, device = device)
        mixer.calls.clear()
        assertEquals(-6, channels.update(listOf(mic, again), null)[1].pitch)
        assertTrue("pitch 55 -6" in mixer.calls)
        assertTrue(channels.reset(55))
        assertEquals(0, channels.channels[1].pitch)
        assertEquals("pitch 55 0", mixer.calls.last())
    }
    @Test fun storedKeyChangeIsVersionTolerant() {
        val withPitch = RememberedDevice("abcdefabcdef", "A", 1f, 0f, 0f, 0f, false, pitch = 4)
        assertEquals(listOf(withPitch), DeviceMemory.decode(DeviceMemory.encode(listOf(withPitch))))
        // A 0.6 line (7 fields) reads as the original key; out-of-range values are clamped.
        val old = "KLDEV1\nabcdefabcdef\t1.0\t0.0\t0.0\t0.0\t1\t"
        assertEquals(0, DeviceMemory.decode(old).single().pitch)
        assertEquals(6, DeviceMemory.decode("KLDEV1\nabcdefabcdef\t1.0\t0.0\t0.0\t0.0\t0\t\t40").single().pitch)
        assertTrue(DeviceMemory.decode("KLDEV1\nabcdefabcdef\t1.0\t0.0\t0.0\t0.0\t0\t\tx").isEmpty())
    }
    @Test fun bufferModeIsAppliedPerKindRememberedAndReset() {
        val buffers = mutableListOf<String>()
        val mixer = object : ChannelMixer {
            override fun gain(id: Int, gain: Float) {}
            override fun muted(id: Int, muted: Boolean) {}
            override fun bufferMode(id: Int, request: Int) { buffers += "$id $request" }
        }
        val channels = HostChannels(mixer, memory())
        // New sessions: a microphone follows the Low latency switch (0), music in auto is stable (2).
        channels.update(listOf(mic, music.copy(device = device)), null)
        assertEquals(listOf("11 0", "22 2"), buffers)
        assertEquals(listOf(BufferMode.AUTO, BufferMode.AUTO), channels.channels.map { it.bufferMode })
        // Later refreshes do not re-send it.
        channels.update(listOf(mic, music.copy(device = device)), null)
        assertEquals(2, buffers.size)
        assertTrue(channels.setBufferMode(11, BufferMode.STABLE))
        assertTrue(channels.setBufferMode(22, BufferMode.LOW))
        assertFalse(channels.setBufferMode(99, BufferMode.LOW))
        assertEquals(listOf("11 2", "22 1"), buffers.drop(2))
        assertEquals(listOf(BufferMode.STABLE, BufferMode.LOW), channels.channels.map { it.bufferMode })
        channels.flush()
        assertEquals(BufferMode.AUTO to BufferMode.LOW, memory().get(device)!!.let { it.bufferModeMic to it.bufferModeMusic })
        // The device returns as a microphone: remembered per kind, so it is still auto there.
        channels.update(listOf(mic), null); buffers.clear()
        val asMic = HostSessions.Session(44, ChannelKind.MIC, "192.168.1.22", device = device)
        assertEquals(BufferMode.AUTO, channels.update(listOf(mic, asMic), null)[1].bufferMode)
        assertEquals(listOf("44 0", "44 0"), buffers)
        // Setting it as a microphone keeps the music mode.
        assertTrue(channels.setBufferMode(44, BufferMode.STABLE)); channels.flush()
        assertEquals(BufferMode.STABLE to BufferMode.LOW, memory().get(device)!!.let { it.bufferModeMic to it.bufferModeMusic })
        // Back as music: its own mode again.
        channels.update(listOf(mic), null); buffers.clear()
        val asMusic = HostSessions.Session(66, ChannelKind.MUSIC, "192.168.1.22", device = device)
        assertEquals(BufferMode.LOW, channels.update(listOf(mic, asMusic), null)[1].bufferMode)
        assertEquals(listOf("66 2", "66 1"), buffers)
        channels.update(listOf(mic), null)
        channels.update(listOf(mic, asMic.copy(id = 44)), null)
        // Reset: auto again (a microphone follows the switch) and the device forgotten.
        assertTrue(channels.reset(44))
        assertEquals(BufferMode.AUTO, channels.channels[1].bufferMode)
        assertEquals("44 0", buffers.last())
        assertNull(channels.remembered.firstOrNull { it.deviceId == device })
        // Requests sent to the native mixer.
        assertEquals(listOf(0, 1, 2, 2, 1, 2), listOf(BufferMode.AUTO.request(ChannelKind.MIC), BufferMode.LOW.request(ChannelKind.MIC),
            BufferMode.STABLE.request(ChannelKind.MIC), BufferMode.AUTO.request(ChannelKind.MUSIC), BufferMode.LOW.request(ChannelKind.MUSIC),
            BufferMode.STABLE.request(ChannelKind.MUSIC)))
    }
    @Test fun storedBufferModeIsVersionTolerant() {
        val stable = RememberedDevice("abcdefabcdef", "A", 1f, 0f, 0f, 0f, false, pitch = 2, bufferModeMusic = BufferMode.STABLE)
        val text = DeviceMemory.encode(listOf(stable))
        assertTrue(text.endsWith("\t2\tauto\tstable\t1\t1\tlight"))
        assertEquals(listOf(stable), DeviceMemory.decode(text))
        // 0.6 (7 fields) and 0.7.0 (8 fields) lines read as auto; so does an unknown word.
        val modes = { line: String -> DeviceMemory.decode("KLDEV1\nabcdefabcdef\t1.0\t0.0\t0.0\t0.0\t1\t$line").single().let { it.bufferModeMic to it.bufferModeMusic } }
        val auto = BufferMode.AUTO to BufferMode.AUTO
        assertEquals(auto, modes(""))
        assertEquals(auto, modes("\t3"))
        assertEquals(BufferMode.LOW to BufferMode.LOW, modes("\t3\tlow")) // 9 fields: one mode for both
        assertEquals(BufferMode.STABLE to BufferMode.LOW, modes("\t3\tstable\tlow"))
        assertEquals(BufferMode.AUTO to BufferMode.STABLE, modes("\t3\tturbo\tstable"))
        assertEquals(auto, modes("\t3\tturbo"))
        // 0.8: field 14 is the ban ("1"); anything else reads as not banned. Field 15 is the echo (a
        // damaged one reads as 0), field 16 "Lower under voices"; a 17th field is damage.
        assertFalse(DeviceMemory.decode("KLDEV1\nabcdefabcdef\t1.0\t0.0\t0.0\t0.0\t1\t\t3\tlow\tlow\t1\t1\tlight\textra").single().banned)
        assertTrue(DeviceMemory.decode("KLDEV1\nabcdefabcdef\t1.0\t0.0\t0.0\t0.0\t1\t\t3\tlow\tlow\t1\t1\tlight\t1").single().banned)
        assertTrue(DeviceMemory.decode("KLDEV1\nabcdefabcdef\t1.0\t0.0\t0.0\t0.0\t1\t\t3\tlow\tlow\t1\t1\tlight\t1\textra").single().let { it.banned && it.echo == 0f })
        assertTrue(DeviceMemory.decode("KLDEV1\nabcdefabcdef\t1.0\t0.0\t0.0\t0.0\t1\t\t3\tlow\tlow\t1\t1\tlight\t1\t0.2\textra").single().let { it.echo == 0.2f && !it.duck })
        assertTrue(DeviceMemory.decode("KLDEV1\nabcdefabcdef\t1.0\t0.0\t0.0\t0.0\t1\t\t3\tlow\tlow\t1\t1\tlight\t1\t0.2\t1\tx\textra").isEmpty())
        assertEquals(BufferMode.STABLE, BufferMode.parse("stable")); assertEquals(BufferMode.AUTO, BufferMode.parse(null))
    }
    @Test fun popFilterIsOnForMicrophonesRememberedAndReset() {
        val pops = mutableListOf<String>()
        val mixer = object : ChannelMixer {
            override fun gain(id: Int, gain: Float) {}
            override fun muted(id: Int, muted: Boolean) {}
            override fun popFilter(id: Int, enabled: Boolean) { pops += "$id $enabled" }
        }
        val channels = HostChannels(mixer, memory())
        // New sessions: on for a microphone, off (never filtered) for music.
        channels.update(listOf(mic.copy(device = device), music), null)
        assertEquals(listOf("11 true", "22 false"), pops)
        assertEquals(listOf(true, false), channels.channels.map { it.popFilter })
        // Later refreshes do not re-send it; music channels and unknown ids refuse it.
        channels.update(listOf(mic.copy(device = device), music), null)
        assertFalse(channels.setPopFilter(22, true))
        assertFalse(channels.setPopFilter(99, false))
        assertEquals(2, pops.size)
        assertTrue(channels.setPopFilter(11, false))
        assertEquals("11 false", pops.last())
        assertFalse(channels.channels[0].popFilter)
        channels.flush()
        assertFalse(memory().get(device)!!.popFilter)
        // The same phone as a music sender: not filtered, and its microphone setting is kept.
        channels.update(listOf(music), null); pops.clear()
        val asMusic = HostSessions.Session(66, ChannelKind.MUSIC, "192.168.1.11", device = device)
        assertFalse(channels.update(listOf(music, asMusic), null)[1].popFilter)
        assertEquals(listOf("66 false"), pops)
        assertTrue(channels.setGain(66, 0.5f)); channels.flush()
        assertFalse(memory().get(device)!!.popFilter)
        // Back as a microphone: the remembered setting (off) is applied after the default.
        channels.update(listOf(music), null); pops.clear()
        val asMic = HostSessions.Session(44, ChannelKind.MIC, "192.168.1.11", device = device)
        assertFalse(channels.update(listOf(music, asMic), null)[1].popFilter)
        assertEquals(listOf("44 true", "44 false"), pops)
        // Reset: on again and the device forgotten.
        assertTrue(channels.reset(44))
        assertTrue(channels.channels[1].popFilter)
        assertEquals("44 true", pops.last())
        assertNull(channels.remembered.firstOrNull { it.deviceId == device })
    }
    @Test fun storedPopFilterIsVersionTolerant() {
        val off = RememberedDevice("abcdefabcdef", "A", 1f, 0f, 0f, 0f, false, popFilter = false)
        val text = DeviceMemory.encode(listOf(off))
        assertTrue(text.endsWith("\tauto\tauto\t0\t1\tlight"))
        assertEquals(listOf(off), DeviceMemory.decode(text))
        assertTrue(DeviceMemory.decode(DeviceMemory.encode(listOf(off.copy(popFilter = true)))).single().popFilter)
        // Lines written before the filter existed (7, 8, 10 fields) read as on.
        val pop = { line: String -> DeviceMemory.decode("KLDEV1\nabcdefabcdef\t1.0\t0.0\t0.0\t0.0\t1\t$line").single().popFilter }
        assertTrue(pop(""))
        assertTrue(pop("\t3"))
        assertTrue(pop("\t3\tlow\tstable"))
        assertFalse(pop("\t3\tlow\tstable\t0"))
        assertTrue(pop("\t3\tlow\tstable\t1"))
    }
    @Test fun storedEchoIsVersionTolerant() {
        val dry = RememberedDevice("abcdefabcdef", "A", 1f, 0f, 0f, 0f, false)
        // No echo: the line stays as 0.7 wrote it (13 fields), readable by older apps.
        assertEquals(13, DeviceMemory.encode(listOf(dry)).lines()[1].split('\t').size)
        val wet = dry.copy(echo = 0.35f)
        val text = DeviceMemory.encode(listOf(wet))
        assertTrue(text.endsWith("\tlight\t0\t0.35"))
        assertEquals(listOf(wet), DeviceMemory.decode(text))
        assertEquals(listOf(wet.copy(banned = true)), DeviceMemory.decode(DeviceMemory.encode(listOf(wet.copy(banned = true)))))
        // Missing, damaged or out-of-range echo fields.
        val echo = { line: String -> DeviceMemory.decode("KLDEV1\nabcdefabcdef\t1.0\t0.0\t0.0\t0.0\t1\t\t0\tauto\tauto\t1\t1\tlight$line").single().echo }
        assertEquals(0f, echo(""))
        assertEquals(0f, echo("\t1"))
        assertEquals(0f, echo("\t0\tloud"))
        assertEquals(0f, echo("\t0\tNaN"))
        assertEquals(1f, echo("\t0\t7.5"))
        assertEquals(0.2f, echo("\t1\t0.2"))
    }
    @Test fun storedDuckIsVersionTolerant() {
        val dry = RememberedDevice("abcdefabcdef", "A", 1f, 0f, 0f, 0f, false)
        val ducked = dry.copy(duck = true)
        val text = DeviceMemory.encode(listOf(ducked))
        assertTrue(text.endsWith("\tlight\t0\t0.0\t1"))
        assertEquals(listOf(ducked), DeviceMemory.decode(text))
        assertEquals(listOf(ducked.copy(echo = 0.2f, banned = true)), DeviceMemory.decode(DeviceMemory.encode(listOf(ducked.copy(echo = 0.2f, banned = true)))))
        val duck = { line: String -> DeviceMemory.decode("KLDEV1\nabcdefabcdef\t1.0\t0.0\t0.0\t0.0\t1\t\t0\tauto\tauto\t1\t1\tlight$line").single().duck }
        assertFalse(duck(""))
        assertFalse(duck("\t0\t0.0"))
        assertFalse(duck("\t0\t0.0\tyes"))
        assertTrue(duck("\t0\t0.0\t1"))
        // An 18th field is damage (17 is the MC's microphone, 0.8.8).
        assertTrue(DeviceMemory.decode("KLDEV1\nabcdefabcdef\t1.0\t0.0\t0.0\t0.0\t1\t\t0\tauto\tauto\t1\t1\tlight\t0\t0.0\t1\t0\tx").isEmpty())
    }
    /** 0.8.8: the MC's microphone is field 17, written only when on; older lines read as off. */
    @Test fun storedTalkoverIsVersionTolerant() {
        val dry = RememberedDevice("abcdefabcdef", "A", 1f, 0f, 0f, 0f, false)
        val mc = dry.copy(talkover = true)
        val text = DeviceMemory.encode(listOf(mc))
        assertTrue(text.endsWith("\tlight\t0\t0.0\t0\t1"))
        assertEquals(listOf(mc), DeviceMemory.decode(text))
        assertEquals(listOf(mc.copy(duck = true, echo = 0.3f)), DeviceMemory.decode(DeviceMemory.encode(listOf(mc.copy(duck = true, echo = 0.3f)))))
        // Lines without it are unchanged (older apps still read them).
        assertTrue(DeviceMemory.encode(listOf(dry.copy(duck = true))).endsWith("\tlight\t0\t0.0\t1"))
        assertTrue(DeviceMemory.encode(listOf(dry)).endsWith("\tlight"))
        val talkover = { line: String -> DeviceMemory.decode("KLDEV1\nabcdefabcdef\t1.0\t0.0\t0.0\t0.0\t1\t\t0\tauto\tauto\t1\t1\tlight$line").single().talkover }
        assertFalse(talkover(""))
        assertFalse(talkover("\t0\t0.0\t1"))
        assertFalse(talkover("\t0\t0.0\t0\tyes"))
        assertTrue(talkover("\t0\t0.0\t0\t1"))
    }
    @Test fun feedbackAndAutoLevelAreOnForMicrophonesRememberedAndReset() {
        val calls = mutableListOf<String>()
        val mixer = object : ChannelMixer {
            override fun gain(id: Int, gain: Float) {}
            override fun muted(id: Int, muted: Boolean) {}
            override fun popFilter(id: Int, enabled: Boolean) { calls += "pop $id $enabled" }
            override fun feedback(id: Int, enabled: Boolean) { calls += "feedback $id $enabled" }
            override fun autoLevel(id: Int, mode: Int) { calls += "level $id $mode" }
        }
        val channels = HostChannels(mixer, memory())
        // New sessions: a microphone gets both (light) in the same step as the pop filter; music never.
        channels.update(listOf(mic.copy(device = device), music), null)
        assertEquals(listOf("pop 11 true", "feedback 11 true", "level 11 1", "pop 22 false"), calls)
        assertEquals(listOf(true, false), channels.channels.map { it.feedback })
        assertEquals(listOf(AutoLevel.LIGHT, AutoLevel.OFF), channels.channels.map { it.autoLevel })
        // Later refreshes do not re-send them; music channels and unknown ids refuse them.
        channels.update(listOf(mic.copy(device = device), music), null)
        assertFalse(channels.setFeedback(22, true)); assertFalse(channels.setFeedback(99, false))
        assertFalse(channels.setAutoLevel(22, AutoLevel.MEDIUM)); assertFalse(channels.setAutoLevel(99, AutoLevel.OFF))
        assertEquals(4, calls.size)
        assertTrue(channels.setFeedback(11, false))
        assertTrue(channels.setAutoLevel(11, AutoLevel.MEDIUM))
        assertEquals(listOf("feedback 11 false", "level 11 2"), calls.drop(4))
        assertFalse(channels.channels[0].feedback); assertEquals(AutoLevel.MEDIUM, channels.channels[0].autoLevel)
        channels.flush()
        assertEquals(false to AutoLevel.MEDIUM, memory().get(device)!!.let { it.feedback to it.autoLevel })
        // The same phone as a music sender: neither is applied, and its microphone settings are kept.
        channels.update(listOf(music), null); calls.clear()
        val asMusic = HostSessions.Session(66, ChannelKind.MUSIC, "192.168.1.11", device = device)
        val musicChannel = channels.update(listOf(music, asMusic), null)[1]
        assertFalse(musicChannel.feedback); assertEquals(AutoLevel.OFF, musicChannel.autoLevel)
        assertEquals(listOf("pop 66 false"), calls)
        assertTrue(channels.setGain(66, 0.5f)); channels.flush()
        assertEquals(false to AutoLevel.MEDIUM, memory().get(device)!!.let { it.feedback to it.autoLevel })
        // Back as a microphone: the defaults, then the remembered settings, before its audio plays.
        channels.update(listOf(music), null); calls.clear()
        val asMic = HostSessions.Session(44, ChannelKind.MIC, "192.168.1.11", device = device)
        val back = channels.update(listOf(music, asMic), null)[1]
        assertFalse(back.feedback); assertEquals(AutoLevel.MEDIUM, back.autoLevel)
        assertEquals(listOf("pop 44 true", "feedback 44 true", "level 44 1", "pop 44 true", "feedback 44 false", "level 44 2"), calls)
        // Reset: on and light again, and the device forgotten.
        calls.clear()
        assertTrue(channels.reset(44))
        assertTrue(channels.channels[1].feedback); assertEquals(AutoLevel.LIGHT, channels.channels[1].autoLevel)
        assertEquals(listOf("pop 44 true", "feedback 44 true", "level 44 1"), calls)
        assertNull(channels.remembered.firstOrNull { it.deviceId == device })
    }
    @Test fun storedFeedbackAndAutoLevelAreVersionTolerant() {
        val custom = RememberedDevice("abcdefabcdef", "A", 1f, 0f, 0f, 0f, false, feedback = false, autoLevel = AutoLevel.MEDIUM)
        val text = DeviceMemory.encode(listOf(custom))
        assertTrue(text.endsWith("\tauto\tauto\t1\t0\tmedium"))
        assertEquals(listOf(custom), DeviceMemory.decode(text))
        for (mode in AutoLevel.entries)
            assertEquals(mode, DeviceMemory.decode(DeviceMemory.encode(listOf(custom.copy(autoLevel = mode)))).single().autoLevel)
        // Lines written before 0.8 (7, 8, 10, 11 fields) read as on / light; so do unknown values.
        val read = { line: String ->
            DeviceMemory.decode("KLDEV1\nabcdefabcdef\t1.0\t0.0\t0.0\t0.0\t1\t$line").single().let { it.feedback to it.autoLevel }
        }
        val defaults = true to AutoLevel.LIGHT
        assertEquals(defaults, read(""))
        assertEquals(defaults, read("\t3"))
        assertEquals(defaults, read("\t3\tlow\tstable"))
        assertEquals(defaults, read("\t3\tlow\tstable\t0"))
        assertEquals(false to AutoLevel.LIGHT, read("\t3\tlow\tstable\t1\t0"))
        assertEquals(true to AutoLevel.OFF, read("\t3\tlow\tstable\t1\t1\toff"))
        assertEquals(false to AutoLevel.MEDIUM, read("\t3\tlow\tstable\t1\t0\tmedium"))
        assertEquals(defaults, read("\t3\tlow\tstable\t1\tyes\tloud"))
        assertEquals(defaults, read("\t3\tlow\tstable\t1\t\t"))
        // An 11-field line keeps its pop filter setting.
        assertFalse(DeviceMemory.decode("KLDEV1\nabcdefabcdef\t1.0\t0.0\t0.0\t0.0\t1\t\t3\tlow\tstable\t0").single().popFilter)
        assertEquals(AutoLevel.LIGHT, AutoLevel.parse(null)); assertEquals(AutoLevel.MEDIUM, AutoLevel.parse("medium"))
        assertEquals(listOf(0, 1, 2), AutoLevel.entries.map { it.code })
    }
    @Test fun nativeLatencyResultsDecode() {
        // [phase, session, ms*100, confidence*1000, detections, prepareLeftMs, progress*1000]
        assertNull(parseLatency(IntArray(7)))
        assertNull(parseLatency(IntArray(5))) // the old 5-value layout
        assertEquals(LatencyMeasurement(7, LatencyState.PREPARING, countdown = 5), parseLatency(intArrayOf(1, 7, 0, 0, 0, 5000, 0)))
        assertEquals(LatencyMeasurement(7, LatencyState.PREPARING, countdown = 5), parseLatency(intArrayOf(11, 7, 0, 0, 0, 0, 0)))
        assertEquals(LatencyMeasurement(7, LatencyState.PREPARING, countdown = 3), parseLatency(intArrayOf(2, 7, 0, 0, 0, 2400, 0)))
        assertEquals(LatencyMeasurement(7, LatencyState.PREPARING, countdown = 1), parseLatency(intArrayOf(2, 7, 0, 0, 0, 1, 0)))
        assertEquals(LatencyMeasurement(7, LatencyState.MEASURING, progress = 0.25f), parseLatency(intArrayOf(3, 7, 0, 0, 0, 0, 250)))
        assertEquals(LatencyMeasurement(7, LatencyState.MEASURING, progress = 1f), parseLatency(intArrayOf(4, 7, 0, 0, 0, 0, 0)))
        assertEquals(LatencyMeasurement(7, LatencyState.DONE, 84.25f, 0.875f, detections = 7), parseLatency(intArrayOf(5, 7, 8425, 875, 7, 0, 0)))
        assertEquals(LatencyFailure.QUIET, parseLatency(intArrayOf(6, 7, 0, 0, 1, 0, 0))!!.failure)
        assertEquals(1, parseLatency(intArrayOf(6, 7, 0, 0, 1, 0, 0))!!.detections)
        assertEquals(LatencyFailure.NOISY, parseLatency(intArrayOf(7, 7, 0, 0, 0, 0, 0))!!.failure)
        assertEquals(LatencyFailure.SILENT, parseLatency(intArrayOf(8, 7, 0, 0, 0, 0, 0))!!.failure)
        assertEquals(LatencyFailure.CHANNEL_GONE, parseLatency(intArrayOf(9, 7, 0, 0, 0, 0, 0))!!.failure)
        assertEquals(LatencyFailure.TIMEOUT, parseLatency(intArrayOf(10, 7, 0, 0, 0, 0, 0))!!.failure)
        assertNull(parseLatency(intArrayOf(12, 7, 0, 0, 0, 0, 0)))
    }
}
