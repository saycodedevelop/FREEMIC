package com.karaokelink.update

import android.content.Context
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.content.pm.Signature
import java.io.File
import java.security.MessageDigest

/**
 * Who signed an APK and what it is. [signers] are the current signing certificates and
 * [history] adds certificates the APK proved it rotated from (SHA-256 hex of each certificate).
 */
data class ApkIdentity(val packageName: String, val versionCode: Long, val signers: Set<String>, val history: Set<String> = signers)

/** Reads identities from the installed app and from downloaded APK files. */
interface ApkVerifier {
    fun installed(): ApkIdentity?
    fun inspect(apk: File): ApkIdentity?
}

enum class UpdateError { NETWORK, RATE_LIMITED, CHECKSUM, SIGNATURE, STORAGE, INSTALLER }

object ApkChecks {
    /**
     * Accepts [candidate] only if it is the same package, has a higher versionCode than [installed]
     * and is signed by the installed app's certificate(s) (a rotated key must list them in its history).
     */
    fun check(candidate: ApkIdentity?, installed: ApkIdentity?): UpdateError? {
        if (candidate == null || installed == null) return UpdateError.SIGNATURE
        if (candidate.packageName != installed.packageName) return UpdateError.SIGNATURE
        if (candidate.versionCode <= installed.versionCode) return UpdateError.SIGNATURE
        if (installed.signers.isEmpty() || candidate.signers.isEmpty()) return UpdateError.SIGNATURE
        val sameSigners = candidate.signers == installed.signers
        val rotated = installed.signers.size == 1 && candidate.signers.size == 1 && installed.signers.first() in candidate.history
        return if (sameSigners || rotated) null else UpdateError.SIGNATURE
    }
}

/** PackageManager-backed verifier (API 28+: GET_SIGNING_CERTIFICATES, with the legacy signatures as fallback). */
class AndroidApkVerifier(private val context: Context) : ApkVerifier {
    @Suppress("DEPRECATION")
    private val flags = PackageManager.GET_SIGNING_CERTIFICATES or PackageManager.GET_SIGNATURES

    override fun installed(): ApkIdentity? = runCatching {
        identity(context.packageManager.getPackageInfo(context.packageName, flags))
    }.getOrNull()

    override fun inspect(apk: File): ApkIdentity? = runCatching {
        context.packageManager.getPackageArchiveInfo(apk.absolutePath, flags)?.let(::identity)
    }.getOrNull()

    @Suppress("DEPRECATION")
    private fun identity(info: PackageInfo): ApkIdentity? {
        val signing = info.signingInfo
        val (current, history) = when {
            signing == null -> info.signatures.orEmpty().toList().let { it to it }
            signing.hasMultipleSigners() -> signing.apkContentsSigners.orEmpty().toList().let { it to it }
            else -> {
                // Single signer: apkContentsSigners is the current certificate, the history adds rotated-from ones.
                val now = signing.apkContentsSigners.orEmpty().toList()
                now to (now + signing.signingCertificateHistory.orEmpty())
            }
        }
        if (current.isEmpty()) return null
        return ApkIdentity(info.packageName ?: return null, info.longVersionCode, current.map(::digest).toSet(), history.map(::digest).toSet())
    }

    private fun digest(signature: Signature) = MessageDigest.getInstance("SHA-256").digest(signature.toByteArray()).toHex()
}
