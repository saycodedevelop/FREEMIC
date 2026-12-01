package com.karaokelink.presentation

import android.app.Activity

/** Outcome of one "Scan QR code". */
sealed interface QrScan {
    data class Code(val text: String) : QrScan
    data object Cancelled : QrScan
    /** The user declined camera access; [permanent] when Android will not ask again (Settings only). */
    data class PermissionDenied(val permanent: Boolean) : QrScan
    /** This device has no camera. */
    data object NoCamera : QrScan
    /** The camera could not be opened. */
    data object Failed : QrScan
}

/**
 * Shows a QR scanner and reports one [QrScan]. Called only after camera access was granted.
 * The app's scanner is [QrScanScreen] (CameraX + zxing, offline); tests replace it with a fake.
 */
internal fun interface QrScanner {
    fun scan(activity: Activity, onResult: (QrScan) -> Unit)
}
