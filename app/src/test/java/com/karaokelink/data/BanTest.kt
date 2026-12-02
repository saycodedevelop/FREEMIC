package com.karaokelink.data

import com.karaokelink.core.network.Hello
import com.karaokelink.core.network.HostSessions
import com.karaokelink.core.network.SharedChanges
import com.karaokelink.core.network.SyncMessage
import com.karaokelink.domain.ChannelKind
import com.karaokelink.domain.RememberedDevice
import org.junit.Assert.*
import org.junit.Test

/** Banned devices (docs/MIXER.md "Disconnect and ban"): memory and the host mixer. */
class BanTest {
    private fun key(n: Int) = Hello.deviceKey("device-%04d".format(n))
    private var stored: String? = null
    private fun memory() = DeviceMemory({ stored }, { stored = it })

    @Test fun banIsRememberedAndOlderFilesLoadUnbanned() {
        val memory = memory()
        memory.remember(RememberedDevice(key(1), "Nok", 1.5f))
        memory.remember(RememberedDevice(key(2), "Som"))
        assertTrue(memory.setBanned(key(1), true)); assertFalse(memory.setBanned(key(1), true))
        // A device without settings gets the defaults with the ban.
        assertTrue(memory.setBanned(key(3), true))
        assertFalse(memory.setBanned("not-a-key", true))
        memory.flush()
        val loaded = memory()
        assertTrue(loaded.isBanned(key(1))); assertTrue(loaded.isBanned(key(3))); assertFalse(loaded.isBanned(key(2)))
        assertEquals(1.5f, loaded.get(key(1))!!.gain)
        assertEquals(RememberedDevice(key(3), null, banned = true), loaded.get(key(3)))
        // Only banned lines carry the 14th field, so other lines keep the 0.8.0 13-field format.
        val lines = stored!!.split('\n').drop(1)
        assertEquals(mapOf(key(3) to 14, key(2) to 13, key(1) to 14), lines.associate { it.split('\t')[0] to it.split('\t').size })
        // A 0.8.0 file (13 fields) and a 0.6 file (7 fields) read as not banned.
        stored = "KLDEV1\n${key(4)}\t1.0\t0.0\t0.0\t0.0\t0\t\t0\tauto\tauto\t1\t1\tlight\n${key(5)}\t1.0\t0.0\t0.0\t0.0\t0\t"
        assertEquals(listOf(false, false), memory().devices.map { it.banned })
        // Unban keeps the settings.
        stored = null
        val again = memory(); again.remember(RememberedDevice(key(6), "X", 0.5f)); again.setBanned(key(6), true)
        assertTrue(again.setBanned(key(6), false)); assertFalse(again.setBanned(key(6), false))
        assertEquals(RememberedDevice(key(6), "X", 0.5f), again.get(key(6)))
        assertFalse(again.setBanned(key(7), false))
    }

    @Test fun bannedDevicesAreNeverDroppedForSpace() {
        val memory = memory()
        memory.setBanned(key(0), true)
        for (n in 1..100) memory.remember(RememberedDevice(key(n), "D$n"))
        assertEquals(DeviceMemory.MAX_DEVICES, memory.devices.size)
        assertTrue(memory.isBanned(key(0)))
        assertNull(memory.get(key(37))); assertNotNull(memory.get(key(38)))
    }

    private val applied = mutableListOf<String>()
    private val mixer = object : ChannelMixer {
        override fun gain(id: Int, gain: Float) { applied += "gain $id $gain" }
        override fun muted(id: Int, muted: Boolean) { applied += "muted $id $muted" }
        override fun eq(id: Int, bass: Float, treble: Float) { applied += "eq $id" }
    }
    private val device = Hello.deviceKey("0123456789abcdef0123456789abcdef")
    private val session = HostSessions.Session(7, ChannelKind.MIC, "192.168.1.7", device = device, name = "Nok")

    @Test fun aBannedChannelIsHeldMutedItsRequestsAreConfirmedButIgnoredAndItsStateSaysMuted() {
        val channels = HostChannels(mixer, memory())
        channels.update(listOf(session), null)
        channels.request(SyncMessage.Set(7, 0, SharedChanges()))
        channels.syncMessages(0)
        applied.clear()
        assertTrue(channels.setBanned(device, true))
        assertEquals(listOf("muted 7 true"), applied)
        assertTrue(channels.channels.single().banned); assertFalse(channels.channels.single().muted)
        assertEquals("KL1 STATE 7 2 0 muted=1 gain=1.00 bass=0.0 treble=0.0 reverb=0.00 echo=0.00", channels.syncMessages(1000).single().second)
        // The phone asks to unmute and raise its volume: confirmed (ack 3), nothing applied.
        applied.clear()
        channels.request(SyncMessage.Set(7, 3, SharedChanges(muted = false, gain = 2f)))
        assertTrue(applied.isEmpty())
        assertEquals("KL1 STATE 7 2 3 muted=1 gain=1.00 bass=0.0 treble=0.0 reverb=0.00 echo=0.00", channels.syncMessages(2000).single().second)
        // This device's own mute and fader still work, but the speaker stays silent.
        channels.setMuted(7, false); channels.setGain(7, 0.5f)
        assertEquals(listOf("muted 7 true", "gain 7 0.5"), applied)
        // Unban: the channel's own mute (off) again, and the phone is told.
        applied.clear()
        assertTrue(channels.setBanned(device, false))
        assertEquals(listOf("muted 7 false"), applied)
        assertFalse(channels.channels.single().banned)
        assertTrue(channels.syncMessages(3000).single().second.contains("muted=0 gain=0.50"))
    }

    @Test fun aBannedDeviceIsSilentFromItsHelloOnAndResetKeepsTheBan() {
        val memory = memory()
        memory.setBanned(device, true)
        val channels = HostChannels(mixer, memory)
        // Before HELLO nothing is known; the HELLO bans it.
        channels.update(listOf(session.copy(device = null)), null)
        assertFalse(channels.channels.single().banned)
        channels.update(listOf(session), null)
        assertTrue(applied.contains("muted 7 true")); assertTrue(channels.channels.single().banned)
        channels.setGain(7, 1.5f)
        assertTrue(memory.isBanned(device)); assertEquals(1.5f, memory.get(device)!!.gain)
        channels.reset(7)
        assertTrue(memory.isBanned(device)); assertEquals(1f, memory.get(device)!!.gain)
        assertTrue(channels.channels.single().banned)
        // Forget lifts the ban (and the native mute).
        applied.clear()
        assertTrue(channels.forget(device))
        assertEquals(listOf("muted 7 false"), applied)
        assertFalse(channels.channels.single().banned)
    }
}
