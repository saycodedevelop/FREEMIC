package com.karaokelink.core.network

import android.content.Context
import android.content.SharedPreferences
import android.os.Build
import android.provider.Settings
import java.security.SecureRandom

/**
 * What this phone announces as a sender ([Hello]): a stable random device id (128 bits, created
 * once and kept in preferences; not derived from any hardware id) and a display name. The name
 * defaults to the phone's user-visible device name (Settings.Global.DEVICE_NAME, else
 * Build.MODEL) until the user sets one.
 */
class SenderIdentity internal constructor(
    private val preferences: SharedPreferences,
    private val defaultName: () -> String
) {
    companion object {
        private const val PREFERENCES = "karaokelink.sender"
        private const val DEVICE_ID = "deviceId"
        private const val NAME = "name"
        fun create(context: Context) = SenderIdentity(
            context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)) { defaultName(context) }
        /** User-visible device name, else the model, else "Android". */
        fun defaultName(context: Context): String {
            val setting = runCatching { Settings.Global.getString(context.contentResolver, Settings.Global.DEVICE_NAME) }.getOrNull()
            return setting?.let(Hello::cleanName) ?: Build.MODEL?.let(Hello::cleanName) ?: "Android"
        }
    }
    val deviceId: String by lazy {
        preferences.getString(DEVICE_ID, null)?.takeIf(Hello::validDeviceId) ?: ByteArray(16).also { SecureRandom().nextBytes(it) }
            .joinToString("") { "%02x".format(it.toInt() and 0xff) }
            .also { preferences.edit().putString(DEVICE_ID, it).apply() }
    }
    /** The custom name, or the default one. */
    val name: String get() = customName ?: (Hello.cleanName(defaultName()) ?: "Android")
    /** Set by the user; null when the default is used. */
    val customName: String? get() = preferences.getString(NAME, null)?.let(Hello::cleanName)
    /** Cleans and stores [value]; blank goes back to the default name. Returns the name in use. */
    fun rename(value: String?): String {
        val clean = value?.let(Hello::cleanName)
        preferences.edit().apply { if (clean == null) remove(NAME) else putString(NAME, clean) }.apply()
        return name
    }
}

/**
 * Sender side of HELLO: sent with ACCEPT and on the next [Hello.REPEATS] - 1 ticks (no reply
 * exists, so a repeat covers a lost datagram), and again after a rename. Main thread only.
 */
internal class SenderHello(private val deviceId: String, private val name: () -> String) {
    private var session = 0
    private var remaining = 0
    /** The HELLO to send right after ACCEPT for [id]. */
    fun accepted(id: Int): String { session = id; remaining = Hello.REPEATS - 1; return message() }
    /** A repeat to send on this tick, if any. */
    fun tick(): String? = if (session != 0 && remaining > 0) { remaining--; message() } else null
    /** After the user renamed this sender: the HELLO to send now (null when not connected). */
    fun renamed(): String? = if (session != 0) message() else null
    fun reset() { session = 0; remaining = 0 }
    private fun message() = Hello.message(session, deviceId, name())
}
