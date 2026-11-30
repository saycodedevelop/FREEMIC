package com.karaokelink.presentation

import com.karaokelink.domain.*
import org.junit.Assert.*
import org.junit.Test

@org.junit.runner.RunWith(org.robolectric.RobolectricTestRunner::class)
@org.robolectric.annotation.Config(sdk = [35], qualifiers = "th")
class SessionPresenterTest {
    private val context: android.content.Context get() = org.robolectric.RuntimeEnvironment.getApplication()

    @Test fun microphoneOnlyPromisesScreenOffAfterConnectionAndService() {
        val waiting = SessionPresenter.describe(context, SessionState(mode = Mode.MIC), false)
        assertEquals(StatusTone.WAITING, waiting.tone)
        assertFalse(waiting.detail.contains("ปิดหน้าจอ"))
        val connected = SessionPresenter.describe(context, SessionState(mode = Mode.MIC, peers = 1), true)
        assertEquals("ไมค์พร้อมร้อง", connected.title)
        assertTrue(connected.detail.contains("ปิดหน้าจอ"))
    }
    @Test fun mutedMicrophoneSaysStillConnected() {
        val state = SessionPresenter.describe(context, SessionState(mode = Mode.MIC, peers = 1, micMuted = true), true)
        assertEquals(StatusTone.WAITING, state.tone)
        assertEquals("ปิดเสียงไมค์อยู่", state.title)
        assertTrue(state.detail.contains("ยังเชื่อมต่อเครื่องเล่น"))
        val error = SessionPresenter.describe(context, SessionState(mode = Mode.MIC, peers = 1, micMuted = true, engineError = true), true)
        assertEquals(StatusTone.ERROR, error.tone)
    }
    @Test fun disconnectedMicrophoneDoesNotLookLive() {
        val state = SessionPresenter.describe(context, SessionState(mode = Mode.MIC, status = "Host ไม่ตอบกลับ กรุณาเชื่อมต่อใหม่"), false)
        assertEquals(StatusTone.ERROR, state.tone)
        assertEquals("ยังเชื่อมต่อไม่ได้", state.title)
    }
    @Test fun hostShowsUserTaskInsteadOfProtocolDetails() {
        val state = SessionPresenter.describe(context, SessionState(mode = Mode.HOST, status = "Host พร้อมรับไมค์ 8 เครื่อง • UDP 40102"), false)
        assertEquals("เครื่องเล่นพร้อมแล้ว", state.title)
        assertFalse(state.detail.contains("UDP"))
        assertTrue(state.detail.contains("8 เครื่อง"))
    }
    @Test fun hostCountsAgainstTheEightMicrophoneLimit() {
        val state = SessionPresenter.describe(context, SessionState(mode = Mode.HOST, peers = 3), false)
        assertEquals("เชื่อมต่อไมค์ 3/8 เครื่อง", state.title)
    }
    @Test fun fullPlayerExplainsTheLimit() {
        val state = SessionPresenter.describe(context, SessionState(mode = Mode.MIC, status = "Host มีไมค์ครบ 8 เครื่องแล้ว"), false)
        assertEquals(StatusTone.ERROR, state.tone)
        assertEquals("เครื่องเล่นมีไมค์ครบ 8 เครื่องแล้ว", state.detail)
    }
    @Test fun deviceErrorTakesPrecedenceOverConnectedState() {
        val state = SessionPresenter.describe(context, SessionState(mode = Mode.MIC, peers = 1, engineError = true), true)
        assertEquals(StatusTone.ERROR, state.tone)
        assertEquals("ตรวจสอบอุปกรณ์เสียง", state.title)
    }
}