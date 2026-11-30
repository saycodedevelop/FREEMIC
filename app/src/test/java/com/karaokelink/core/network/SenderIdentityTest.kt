package com.karaokelink.core.network

import android.content.Context
import android.os.Build
import android.provider.Settings
import org.robolectric.RuntimeEnvironment
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class SenderIdentityTest {
    private val context: Context = RuntimeEnvironment.getApplication()

    @Test fun deviceIdIsRandomStableAndValid() {
        val first = SenderIdentity.create(context).deviceId
        assertTrue(Hello.validDeviceId(first))
        assertEquals(32, first.length)
        assertEquals("persisted across instances", first, SenderIdentity.create(context).deviceId)
        context.getSharedPreferences("karaokelink.sender", Context.MODE_PRIVATE).edit().clear().commit()
        assertNotEquals("a new install gets a new id", first, SenderIdentity.create(context).deviceId)
    }
    @Test fun defaultNameIsTheUserVisibleDeviceNameElseTheModel() {
        Settings.Global.putString(context.contentResolver, Settings.Global.DEVICE_NAME, "  Nok's\nPhone ")
        assertEquals("Nok's Phone", SenderIdentity.defaultName(context))
        assertEquals("Nok's Phone", SenderIdentity.create(context).name)
        Settings.Global.putString(context.contentResolver, Settings.Global.DEVICE_NAME, null)
        assertEquals(Hello.cleanName(Build.MODEL) ?: "Android", SenderIdentity.defaultName(context))
    }
    @Test fun renameIsCleanedPersistedAndBlankRestoresTheDefault() {
        Settings.Global.putString(context.contentResolver, Settings.Global.DEVICE_NAME, "Pixel")
        val identity = SenderIdentity.create(context)
        assertNull(identity.customName)
        assertEquals("Lead singer", identity.rename("Lead \u0000singer"))
        assertEquals("Lead singer", identity.name)
        assertEquals("Lead singer", SenderIdentity.create(context).name)
        assertEquals("x".repeat(Hello.MAX_NAME_CHARS), identity.rename("x".repeat(50)))
        assertEquals("Pixel", identity.rename("   "))
        assertNull(identity.customName)
    }
}
