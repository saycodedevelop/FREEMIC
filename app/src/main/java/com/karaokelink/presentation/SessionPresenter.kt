package com.karaokelink.presentation

import android.content.Context
import com.karaokelink.R
import com.karaokelink.core.network.HostSessions
import com.karaokelink.domain.CaptureIssue
import com.karaokelink.domain.ChannelKind
import com.karaokelink.domain.Mode
import com.karaokelink.domain.SessionState

enum class StatusTone { READY, WAITING, ERROR }
data class SessionPresentation(val title: String, val detail: String, val tone: StatusTone)

/** Translate diagnostic state at the UI boundary, never expose raw backend errors. */
object SessionPresenter {
    /** Matches the repository's Thai "Host มีไมค์ครบ N เครื่องแล้ว" diagnostic, independent of N. */
    private const val FULL_STATUS = "มีไมค์ครบ"
    private const val TIMEOUT_STATUS = "ไม่ตอบกลับ"
    fun describe(context: Context, state: SessionState, background: Boolean): SessionPresentation {
        fun message(title: Int, detail: Int, tone: StatusTone) =
            SessionPresentation(context.getString(title), context.getString(detail), tone)
        val max = HostSessions.MAX_MICROPHONES
        if (state.engineError) return message(R.string.check_audio, R.string.retry_audio, StatusTone.ERROR)
        return when (state.mode) {
            Mode.HOME -> message(R.string.ready, R.string.two_phones_wifi, StatusTone.READY)
            Mode.HOST -> {
                val failed = listOf("ไม่สำเร็จ", "เครือข่าย:").any { state.status.contains(it) }
                when {
                    failed -> message(R.string.main_failed, R.string.check_wifi_audio, StatusTone.ERROR)
                    state.peers > 0 -> SessionPresentation(context.getString(R.string.channels_connected, state.peers, max), context.getString(R.string.ready_mix), StatusTone.READY)
                    else -> SessionPresentation(context.getString(R.string.main_ready), context.getString(R.string.waiting_senders, max), StatusTone.WAITING)
                }
            }
            Mode.MIC -> {
                val music = state.kind == ChannelKind.MUSIC
                when {
                    // The main device disconnected this phone for a while; it reconnects by itself.
                    state.rejoinIn != null && state.peers == 0 -> SessionPresentation(context.getString(R.string.rejoin_title),
                        context.getString(R.string.rejoin_countdown, state.rejoinIn), StatusTone.WAITING)
                    // 0.8.4: the live session stopped answering; it asks the main device again by itself.
                    state.reconnecting && state.peers == 0 -> message(R.string.reconnecting_title, R.string.reconnecting_detail, StatusTone.WAITING)
                    music && state.captureIssue != null -> message(R.string.capture_ended,
                        if (state.captureIssue == CaptureIssue.FAILED) R.string.capture_failed else R.string.capture_stopped, StatusTone.ERROR)
                    state.peers > 0 && state.micMuted -> if (music) message(R.string.music_muted, R.string.music_muted_detail, StatusTone.WAITING)
                        else message(R.string.mic_muted, R.string.mic_muted_detail, StatusTone.WAITING)
                    state.peers > 0 -> if (music) message(R.string.music_ready, R.string.music_streaming, StatusTone.READY)
                        else message(R.string.mic_ready, if (background) R.string.streaming else R.string.connected_main, StatusTone.READY)
                    listOf(TIMEOUT_STATUS, FULL_STATUS, "ไม่ได้", "ไม่สำเร็จ", "เครือข่าย:", "กรุณากรอก").any { state.status.contains(it) } -> {
                        val detail = when {
                            state.status.contains(FULL_STATUS) -> context.getString(R.string.error_full, max)
                            // A 0.4.x main device ignores "KL1 CONNECT <nonce> MUSIC" and never answers.
                            state.status.contains(TIMEOUT_STATUS) && music -> context.getString(R.string.music_update_main)
                            state.status.contains(TIMEOUT_STATUS) -> context.getString(R.string.error_timeout)
                            state.status.contains("กรุณากรอก") -> context.getString(R.string.ip_invalid)
                            state.status.contains("ไมค์") -> context.getString(R.string.error_mic)
                            else -> context.getString(R.string.error_network)
                        }
                        SessionPresentation(context.getString(R.string.connection_failed), detail, StatusTone.ERROR)
                    }
                    background -> message(R.string.connecting, R.string.contacting_main, StatusTone.WAITING)
                    else -> message(R.string.choose_main, R.string.open_main_first, StatusTone.WAITING)
                }
            }
        }
    }
}
