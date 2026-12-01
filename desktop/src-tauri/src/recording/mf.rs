//! Windows Media Foundation sink: 48 kHz stereo PCM16 -> AAC-LC 192 kbit/s in an MPEG-4 (.m4a)
//! file, with the sink writer and the AAC encoder that ship with Windows. Everything here runs on
//! the recorder thread (COM is initialized there, multithreaded).
use super::{Sink, SinkError};
use std::os::windows::ffi::OsStrExt;
use std::path::Path;
use windows::core::{Error, HRESULT, PCWSTR};
use windows::Win32::Foundation::{E_FAIL, RPC_E_CHANGED_MODE};
use windows::Win32::Media::MediaFoundation::{
    IMFAttributes, IMFByteStream, IMFSinkWriter, MFAudioFormat_AAC, MFAudioFormat_PCM,
    MFCreateAttributes, MFCreateMediaType, MFCreateMemoryBuffer, MFCreateSample,
    MFCreateSinkWriterFromURL, MFMediaType_Audio, MFShutdown, MFStartup,
    MFTranscodeContainerType_MPEG4, MFSTARTUP_NOSOCKET, MF_MT_AUDIO_AVG_BYTES_PER_SECOND,
    MF_MT_AUDIO_BITS_PER_SAMPLE, MF_MT_AUDIO_BLOCK_ALIGNMENT, MF_MT_AUDIO_NUM_CHANNELS,
    MF_MT_AUDIO_SAMPLES_PER_SECOND, MF_MT_MAJOR_TYPE, MF_MT_SUBTYPE, MF_TRANSCODE_CONTAINERTYPE,
    MF_VERSION,
};
use windows::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_MULTITHREADED};

const RATE: u32 = 48_000;
const CHANNELS: u32 = 2;
/// 192 kbit/s (the Windows AAC encoder accepts 12000, 16000, 20000 or 24000 bytes/s).
const AAC_BYTES_PER_SECOND: u32 = 24_000;
/// 100 ns units per second (Media Foundation time stamps).
const UNITS: u64 = 10_000_000;

fn wide(path: &Path) -> Vec<u16> {
    path.as_os_str().encode_wide().chain(Some(0)).collect()
}
fn error(step: &str, e: &Error) -> SinkError {
    let code = e.code();
    // ERROR_DISK_FULL, ERROR_HANDLE_DISK_FULL, STG_E_MEDIUMFULL.
    let full = [
        HRESULT::from_win32(112),
        HRESULT::from_win32(39),
        HRESULT(0x8003_0070_u32 as i32),
    ];
    if full.contains(&code) {
        return SinkError::DiskFull;
    }
    let message = e.message();
    let message = message.trim();
    if message.is_empty() {
        SinkError::Failed(format!("{step} 0x{:08X}", code.0 as u32))
    } else {
        SinkError::Failed(format!("{step} 0x{:08X} {message}", code.0 as u32))
    }
}

pub struct AacSink {
    writer: Option<IMFSinkWriter>,
    stream: u32,
    frames: u64,
    /// This thread initialized COM (balanced in Drop).
    com: bool,
    /// MFStartup succeeded (balanced in Drop).
    started: bool,
}
impl AacSink {
    pub fn create(path: &Path) -> Result<Self, SinkError> {
        let hr = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
        // RPC_E_CHANGED_MODE: the thread already uses COM in another mode, which works too.
        if hr.is_err() && hr != RPC_E_CHANGED_MODE {
            return Err(error("CoInitializeEx", &Error::from(hr)));
        }
        let mut sink = Self {
            writer: None,
            stream: 0,
            frames: 0,
            com: hr.is_ok(),
            started: false,
        };
        unsafe { MFStartup(MF_VERSION, MFSTARTUP_NOSOCKET) }.map_err(|e| error("MFStartup", &e))?;
        sink.started = true;
        let (writer, stream) = unsafe { open(path) }?;
        sink.writer = Some(writer);
        sink.stream = stream;
        Ok(sink)
    }
}
unsafe fn open(path: &Path) -> Result<(IMFSinkWriter, u32), SinkError> {
    unsafe {
        let mut attributes: Option<IMFAttributes> = None;
        MFCreateAttributes(&mut attributes, 1).map_err(|e| error("MFCreateAttributes", &e))?;
        let attributes =
            attributes.ok_or_else(|| error("MFCreateAttributes", &Error::from(E_FAIL)))?;
        // MPEG-4 container whatever the extension says.
        attributes
            .SetGUID(&MF_TRANSCODE_CONTAINERTYPE, &MFTranscodeContainerType_MPEG4)
            .map_err(|e| error("SetGUID", &e))?;
        let name = wide(path);
        let writer =
            MFCreateSinkWriterFromURL(PCWSTR(name.as_ptr()), None::<&IMFByteStream>, &attributes)
                .map_err(|e| error("MFCreateSinkWriterFromURL", &e))?;
        let output = MFCreateMediaType().map_err(|e| error("MFCreateMediaType", &e))?;
        let set = |what: &str, r: windows::core::Result<()>| r.map_err(|e| error(what, &e));
        set(
            "aac major",
            output.SetGUID(&MF_MT_MAJOR_TYPE, &MFMediaType_Audio),
        )?;
        set(
            "aac subtype",
            output.SetGUID(&MF_MT_SUBTYPE, &MFAudioFormat_AAC),
        )?;
        set(
            "aac bits",
            output.SetUINT32(&MF_MT_AUDIO_BITS_PER_SAMPLE, 16),
        )?;
        set(
            "aac rate",
            output.SetUINT32(&MF_MT_AUDIO_SAMPLES_PER_SECOND, RATE),
        )?;
        set(
            "aac channels",
            output.SetUINT32(&MF_MT_AUDIO_NUM_CHANNELS, CHANNELS),
        )?;
        set(
            "aac bitrate",
            output.SetUINT32(&MF_MT_AUDIO_AVG_BYTES_PER_SECOND, AAC_BYTES_PER_SECOND),
        )?;
        let stream = writer
            .AddStream(&output)
            .map_err(|e| error("AddStream (AAC encoder)", &e))?;
        let input = MFCreateMediaType().map_err(|e| error("MFCreateMediaType", &e))?;
        set(
            "pcm major",
            input.SetGUID(&MF_MT_MAJOR_TYPE, &MFMediaType_Audio),
        )?;
        set(
            "pcm subtype",
            input.SetGUID(&MF_MT_SUBTYPE, &MFAudioFormat_PCM),
        )?;
        set(
            "pcm bits",
            input.SetUINT32(&MF_MT_AUDIO_BITS_PER_SAMPLE, 16),
        )?;
        set(
            "pcm rate",
            input.SetUINT32(&MF_MT_AUDIO_SAMPLES_PER_SECOND, RATE),
        )?;
        set(
            "pcm channels",
            input.SetUINT32(&MF_MT_AUDIO_NUM_CHANNELS, CHANNELS),
        )?;
        set(
            "pcm align",
            input.SetUINT32(&MF_MT_AUDIO_BLOCK_ALIGNMENT, CHANNELS * 2),
        )?;
        set(
            "pcm bytes",
            input.SetUINT32(&MF_MT_AUDIO_AVG_BYTES_PER_SECOND, RATE * CHANNELS * 2),
        )?;
        writer
            .SetInputMediaType(stream, &input, None::<&IMFAttributes>)
            .map_err(|e| error("SetInputMediaType", &e))?;
        writer
            .BeginWriting()
            .map_err(|e| error("BeginWriting", &e))?;
        Ok((writer, stream))
    }
}
impl Sink for AacSink {
    fn write(&mut self, pcm: &[i16]) -> Result<(), SinkError> {
        let Some(writer) = self.writer.as_ref() else {
            return Err(SinkError::Failed("writer closed".into()));
        };
        let frames = (pcm.len() / CHANNELS as usize) as u64;
        if frames == 0 {
            return Ok(());
        }
        let bytes = (frames * u64::from(CHANNELS) * 2) as u32;
        unsafe {
            let buffer =
                MFCreateMemoryBuffer(bytes).map_err(|e| error("MFCreateMemoryBuffer", &e))?;
            let mut data = std::ptr::null_mut::<u8>();
            buffer
                .Lock(&mut data, None, None)
                .map_err(|e| error("Lock", &e))?;
            std::ptr::copy_nonoverlapping(pcm.as_ptr().cast::<u8>(), data, bytes as usize);
            buffer.Unlock().map_err(|e| error("Unlock", &e))?;
            buffer
                .SetCurrentLength(bytes)
                .map_err(|e| error("SetCurrentLength", &e))?;
            let sample = MFCreateSample().map_err(|e| error("MFCreateSample", &e))?;
            sample
                .AddBuffer(&buffer)
                .map_err(|e| error("AddBuffer", &e))?;
            let start = self.frames * UNITS / u64::from(RATE);
            let end = (self.frames + frames) * UNITS / u64::from(RATE);
            sample
                .SetSampleTime(start as i64)
                .map_err(|e| error("SetSampleTime", &e))?;
            sample
                .SetSampleDuration((end - start) as i64)
                .map_err(|e| error("SetSampleDuration", &e))?;
            writer
                .WriteSample(self.stream, &sample)
                .map_err(|e| error("WriteSample", &e))?;
        }
        self.frames += frames;
        Ok(())
    }
    fn finish(mut self: Box<Self>) -> Result<(), SinkError> {
        let writer = self.writer.take();
        match writer {
            Some(writer) => unsafe { writer.Finalize() }.map_err(|e| error("Finalize", &e)),
            None => Ok(()),
        }
    }
}
impl Drop for AacSink {
    fn drop(&mut self) {
        self.writer = None; // released before Media Foundation shuts down
        unsafe {
            if self.started {
                let _ = MFShutdown();
            }
            if self.com {
                CoUninitialize();
            }
        }
    }
}
/// Bytes available to this user on the volume of `directory`.
pub fn free_space(directory: &Path) -> Option<u64> {
    let name = wide(directory);
    let mut free = 0u64;
    unsafe { GetDiskFreeSpaceExW(PCWSTR(name.as_ptr()), Some(&mut free), None, None) }.ok()?;
    Some(free)
}
