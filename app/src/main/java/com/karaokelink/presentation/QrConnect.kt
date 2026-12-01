package com.karaokelink.presentation

import com.karaokelink.domain.SessionRepository
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withTimeoutOrNull

/** Sender: progress of "Scan QR code" before the normal connection starts. */
internal sealed interface QrConnectState {
    data object Idle : QrConnectState
    /** Asking the scanned addresses whether a main device answers. */
    data class Searching(val hosts: List<String>) : QrConnectState
    data class Failed(val error: QrError, val hosts: List<String> = emptyList()) : QrConnectState
}

internal enum class QrError {
    /** Not a KaraokeLink QR code. */
    INVALID,
    /** None of the scanned addresses answered (different Wi-Fi, main device closed). */
    NOT_FOUND,
    /** Camera access declined; asking again is possible. */
    CAMERA_DENIED,
    /** Camera access declined for good ("Don't allow" twice, or blocked in Settings). */
    CAMERA_BLOCKED,
    /** This device has no camera. */
    NO_CAMERA,
    /** The camera could not start. */
    FAILED
}

/**
 * Asks every scanned address at once (KL1 DISCOVER, repeated each [intervalMs]) and returns the
 * first one in QR order that answered, or null after [attempts] rounds. Probing all of them in
 * parallel keeps a PC with several adapters fast, and a music sender asks for capture consent
 * only once, for an address that answers.
 */
internal suspend fun findScannedHost(repository: SessionRepository, hosts: List<String>, attempts: Int = 6, intervalMs: Long = 1000): String? {
    fun answered() = hosts.firstOrNull { ip -> repository.state.value.hosts.any { it.ip == ip } }
    repeat(attempts) {
        answered()?.let { return it }
        repository.probeHosts(hosts)
        withTimeoutOrNull(intervalMs) { repository.state.first { state -> state.hosts.any { it.ip in hosts } } }
    }
    return answered()
}
