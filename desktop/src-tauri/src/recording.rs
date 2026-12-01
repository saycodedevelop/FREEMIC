//! Recording of the whole mix on the PC main device (docs/MIXER.md "Recording").
//!
//! The mixer's audio callback copies every frame it sends to the output device (final mix after
//! the master volume: music, microphones, effects) into a lock-free ring (`kl::RecordTap` in
//! app/src/main/cpp/RecordTap.h); it never blocks. One recorder thread per take drains the ring
//! as 48 kHz stereo PCM16 into a [`Sink`]: on Windows Media Foundation's sink writer with the
//! built-in AAC encoder, writing `KaraokeLink-YYYYMMDD-HHMMSS.m4a` to the user's Music folder
//! (`KaraokeLink` subfolder, created when missing). Errors (disk full, encoder) stop the take and
//! are reported in [`RecordingInfo`]; the host stopping ends the take normally.
use crate::mixer::Mixer;
use serde::Serialize;
use std::{
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc, Arc, Mutex,
    },
    thread,
    time::{Duration, Instant},
};

#[cfg(windows)]
mod mf;

pub const SAMPLE_RATE: u64 = 48_000;
/// A take stops (and is finalized, so the file stays playable) when the disk has less free space.
pub const MIN_FREE_BYTES: u64 = 64 * 1024 * 1024;
/// Frames read from the ring per write (85 ms).
const CHUNK_FRAMES: usize = 4096;

/// `host_status().recording` (contract: docs/MIXER.md).
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecordingInfo {
    /// "idle", "recording" or "error".
    pub state: &'static str,
    /// File name of the current or last take (in the recordings folder); `null` before the first.
    pub file: Option<String>,
    /// Whole seconds recorded in the current or last take.
    pub seconds: u64,
    /// When `state` is "error": "DISK_FULL|" or "RECORDING_FAILED|<reason>".
    pub error: Option<String>,
}
impl Default for RecordingInfo {
    fn default() -> Self {
        Self {
            state: "idle",
            file: None,
            seconds: 0,
            error: None,
        }
    }
}

/// Why a sink failed.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum SinkError {
    DiskFull,
    Failed(String),
}
impl SinkError {
    /// The error string reported to the dashboard.
    pub fn code(&self) -> String {
        match self {
            Self::DiskFull => "DISK_FULL|".into(),
            Self::Failed(reason) => format!("RECORDING_FAILED|{reason}"),
        }
    }
}
/// Encodes interleaved stereo 48 kHz PCM16 into a file.
pub trait Sink {
    fn write(&mut self, pcm: &[i16]) -> Result<(), SinkError>;
    /// Completes the file (container index etc.).
    fn finish(self: Box<Self>) -> Result<(), SinkError>;
}
/// Opens the sink for a path, on the recorder thread (COM objects stay on it).
pub type SinkFactory = Box<dyn FnOnce(&Path) -> Result<Box<dyn Sink>, SinkError> + Send>;
/// The mix ring: one consumer (the recorder thread) at a time.
pub trait Source: Send + Sync {
    /// Arms the ring; anything unread is discarded.
    fn start(&self);
    /// Interleaved stereo frames copied into `out` (0 when nothing is waiting).
    fn read(&self, out: &mut [i16]) -> usize;
    fn stop(&self);
}
impl Source for Mixer {
    fn start(&self) {
        self.record_start()
    }
    fn read(&self, out: &mut [i16]) -> usize {
        self.record_read(out)
    }
    fn stop(&self) {
        self.record_stop()
    }
}
/// Free bytes on the volume of a directory (`None`: unknown, never stops a take).
pub type FreeSpace = fn(&Path) -> Option<u64>;

/// `KaraokeLink-YYYYMMDD-HHMMSS.m4a` for a local date and time.
pub fn file_name(time: [u32; 6]) -> String {
    let [year, month, day, hour, minute, second] = time;
    format!("KaraokeLink-{year:04}{month:02}{day:02}-{hour:02}{minute:02}{second:02}.m4a")
}
/// A path in `directory` that does not exist yet: the plain name, else `-2`, `-3`...
pub fn unique_path(directory: &Path, name: &str) -> PathBuf {
    let path = directory.join(name);
    if !path.exists() {
        return path;
    }
    let stem = name.trim_end_matches(".m4a");
    (2..)
        .map(|n| directory.join(format!("{stem}-{n}.m4a")))
        .find(|p| !p.exists())
        .unwrap()
}
/// Local wall-clock time `[year, month, day, hour, minute, second]`.
#[cfg(windows)]
pub fn local_time() -> [u32; 6] {
    let t = unsafe { windows::Win32::System::SystemInformation::GetLocalTime() };
    [t.wYear, t.wMonth, t.wDay, t.wHour, t.wMinute, t.wSecond].map(u32::from)
}
/// UTC elsewhere (the recorder only ships on Windows; this keeps tests portable).
#[cfg(not(windows))]
pub fn local_time() -> [u32; 6] {
    let secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_secs());
    civil(secs)
}
/// UTC date and time of a Unix timestamp (Howard Hinnant's days-to-civil).
#[cfg(any(not(windows), test))]
pub fn civil(secs: u64) -> [u32; 6] {
    let days = (secs / 86_400) as i64;
    let rem = secs % 86_400;
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = yoe + era * 400 + i64::from(month <= 2);
    [
        year as u32,
        month as u32,
        day as u32,
        (rem / 3600) as u32,
        (rem % 3600 / 60) as u32,
        (rem % 60) as u32,
    ]
}
/// The recordings folder: `<Music>\KaraokeLink` (`music` is the user's Music folder).
pub fn folder(music: &Path) -> PathBuf {
    music.join("KaraokeLink")
}
/// The Media Foundation AAC sink on Windows; elsewhere recording is unavailable.
pub fn platform_sink() -> SinkFactory {
    #[cfg(windows)]
    {
        Box::new(|path: &Path| {
            mf::AacSink::create(path).map(|sink| Box::new(sink) as Box<dyn Sink>)
        })
    }
    #[cfg(not(windows))]
    {
        Box::new(|_: &Path| Err(SinkError::Failed("Recording needs Windows".into())))
    }
}
/// Free space of the volume holding `directory`.
pub fn free_space(directory: &Path) -> Option<u64> {
    #[cfg(windows)]
    {
        mf::free_space(directory)
    }
    #[cfg(not(windows))]
    {
        let _ = directory;
        None
    }
}

struct Take {
    stop: Arc<AtomicBool>,
    thread: thread::JoinHandle<()>,
}
/// One recording at a time for one host. Dropping it ends the current take.
pub struct Recorder {
    info: Arc<Mutex<RecordingInfo>>,
    take: Option<Take>,
    free_space: FreeSpace,
}
impl Default for Recorder {
    fn default() -> Self {
        Self::new(free_space)
    }
}
impl Recorder {
    pub fn new(free_space: FreeSpace) -> Self {
        Self {
            info: Arc::default(),
            take: None,
            free_space,
        }
    }
    pub fn info(&self) -> RecordingInfo {
        self.info.lock().unwrap().clone()
    }
    /// The live status, readable without locking the recorder (the host worker polls it while a
    /// dashboard command may be starting a take).
    pub fn info_handle(&self) -> Arc<Mutex<RecordingInfo>> {
        self.info.clone()
    }
    pub fn recording(&self) -> bool {
        self.take.as_ref().is_some_and(|t| !t.thread.is_finished())
    }
    /// Starts a take in `directory` (created when missing) and returns its file name; while one
    /// is running, returns that one's name. Errors: "RECORDING_FAILED|<reason>", "DISK_FULL|".
    pub fn start(
        &mut self,
        source: Arc<dyn Source>,
        directory: &Path,
        time: [u32; 6],
        sink: SinkFactory,
    ) -> Result<String, String> {
        if self.recording() {
            return Ok(self.info().file.unwrap_or_default());
        }
        self.stop();
        let fail = |info: &Mutex<RecordingInfo>, error: SinkError| {
            let code = error.code();
            *info.lock().unwrap() = RecordingInfo {
                state: "error",
                error: Some(code.clone()),
                ..RecordingInfo::default()
            };
            code
        };
        if let Err(e) = std::fs::create_dir_all(directory) {
            return Err(fail(&self.info, io_error(&e)));
        }
        if (self.free_space)(directory).is_some_and(|free| free < MIN_FREE_BYTES) {
            return Err(fail(&self.info, SinkError::DiskFull));
        }
        let path = unique_path(directory, &file_name(time));
        let name = path
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default();
        let stop = Arc::new(AtomicBool::new(false));
        let (ready, opened) = mpsc::sync_channel(1);
        let info = self.info.clone();
        let free_space = self.free_space;
        let directory = directory.to_owned();
        let thread_stop = stop.clone();
        let thread_name = name.clone();
        let thread = thread::Builder::new()
            .name("karaokelink-recorder".into())
            .spawn(move || {
                let sink = match sink(&path) {
                    Ok(sink) => sink,
                    Err(error) => {
                        let _ = std::fs::remove_file(&path);
                        let _ = ready.send(Err(error));
                        return;
                    }
                };
                *info.lock().unwrap() = RecordingInfo {
                    state: "recording",
                    file: Some(thread_name),
                    ..RecordingInfo::default()
                };
                let _ = ready.send(Ok(()));
                run(
                    &*source,
                    sink,
                    &thread_stop,
                    &info,
                    &path,
                    &directory,
                    free_space,
                );
            })
            .map_err(|e| fail(&self.info, SinkError::Failed(e.to_string())))?;
        self.take = Some(Take { stop, thread });
        match opened.recv_timeout(Duration::from_secs(15)) {
            Ok(Ok(())) => Ok(name),
            Ok(Err(error)) => {
                self.stop();
                Err(fail(&self.info, error))
            }
            Err(_) => {
                self.stop();
                Err(fail(
                    &self.info,
                    SinkError::Failed("encoder did not start".into()),
                ))
            }
        }
    }
    /// Ends the take (drains the ring, finalizes the file) and waits for it. Idempotent.
    pub fn stop(&mut self) {
        if let Some(take) = self.take.take() {
            take.stop.store(true, Ordering::Release);
            let _ = take.thread.join();
        }
    }
}
impl Drop for Recorder {
    fn drop(&mut self) {
        self.stop();
    }
}
fn io_error(error: &std::io::Error) -> SinkError {
    // ERROR_DISK_FULL / ERROR_HANDLE_DISK_FULL on Windows, ENOSPC elsewhere.
    match error.raw_os_error() {
        Some(112) | Some(39) if cfg!(windows) => SinkError::DiskFull,
        Some(28) if !cfg!(windows) => SinkError::DiskFull,
        _ => SinkError::Failed(error.to_string()),
    }
}
/// The recorder thread: ring -> sink until stopped, then the rest of the ring, then finish.
fn run(
    source: &dyn Source,
    mut sink: Box<dyn Sink>,
    stop: &AtomicBool,
    info: &Mutex<RecordingInfo>,
    path: &Path,
    directory: &Path,
    free_space: FreeSpace,
) {
    let mut buffer = vec![0i16; CHUNK_FRAMES * 2];
    let mut frames = 0u64;
    let mut checked = Instant::now();
    let mut error = None;
    source.start();
    loop {
        let stopping = stop.load(Ordering::Acquire);
        if stopping {
            source.stop(); // frames published before this stay readable and are written below
        }
        let mut wrote = false;
        // Bounded per pass (16 chunks = 1.4 s) so the stop and disk checks always run.
        for _ in 0..16 {
            let n = source.read(&mut buffer);
            if n == 0 {
                break;
            }
            wrote = true;
            if let Err(e) = sink.write(&buffer[..n * 2]) {
                error = Some(e);
                break;
            }
            frames += n as u64;
        }
        info.lock().unwrap().seconds = frames / SAMPLE_RATE;
        if error.is_some() || stopping {
            break;
        }
        if checked.elapsed() >= Duration::from_secs(2) {
            checked = Instant::now();
            if free_space(directory).is_some_and(|free| free < MIN_FREE_BYTES) {
                // Stop while there is still room to finalize a playable file.
                error = Some(SinkError::DiskFull);
                break;
            }
        }
        if !wrote {
            thread::sleep(Duration::from_millis(10));
        }
    }
    source.stop();
    let finished = sink.finish();
    if frames == 0 && (error.is_some() || finished.is_err()) {
        let _ = std::fs::remove_file(path);
    }
    let mut current = info.lock().unwrap();
    current.seconds = frames / SAMPLE_RATE;
    match error.or(finished.err()) {
        Some(e) => {
            current.state = "error";
            current.error = Some(e.code());
        }
        None => current.state = "idle",
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::AtomicUsize;

    /// Hands out a fixed number of frames whose left sample counts up.
    struct FakeSource {
        total: usize,
        produced: AtomicUsize,
        armed: AtomicBool,
        starts: AtomicUsize,
    }
    impl FakeSource {
        fn new(total: usize) -> Arc<Self> {
            Arc::new(Self {
                total,
                produced: AtomicUsize::new(0),
                armed: AtomicBool::new(false),
                starts: AtomicUsize::new(0),
            })
        }
    }
    impl Source for FakeSource {
        fn start(&self) {
            self.armed.store(true, Ordering::SeqCst);
            self.starts.fetch_add(1, Ordering::SeqCst);
        }
        fn read(&self, out: &mut [i16]) -> usize {
            let done = self.produced.load(Ordering::SeqCst);
            let n = (out.len() / 2).min(self.total - done).min(1000);
            for i in 0..n {
                out[i * 2] = ((done + i) % 30000) as i16;
                out[i * 2 + 1] = -(((done + i) % 30000) as i16);
            }
            self.produced.store(done + n, Ordering::SeqCst);
            n
        }
        fn stop(&self) {
            self.armed.store(false, Ordering::SeqCst);
        }
    }
    #[derive(Default)]
    struct Written {
        samples: Vec<i16>,
        frames: usize,
        finished: bool,
    }
    struct FakeSink {
        written: Arc<Mutex<Written>>,
        fail_after: Option<(usize, SinkError)>,
    }
    impl Sink for FakeSink {
        fn write(&mut self, pcm: &[i16]) -> Result<(), SinkError> {
            let mut w = self.written.lock().unwrap();
            if let Some((limit, error)) = &self.fail_after {
                if w.frames * 2 + pcm.len() > *limit {
                    return Err(error.clone());
                }
            }
            w.frames += pcm.len() / 2;
            if w.samples.len() < 2_000_000 {
                w.samples.extend_from_slice(pcm); // the endless test source keeps only the start
            }
            Ok(())
        }
        fn finish(self: Box<Self>) -> Result<(), SinkError> {
            self.written.lock().unwrap().finished = true;
            Ok(())
        }
    }
    fn fake(
        written: &Arc<Mutex<Written>>,
        fail_after: Option<(usize, SinkError)>,
        created: Arc<Mutex<Option<PathBuf>>>,
    ) -> SinkFactory {
        let written = written.clone();
        Box::new(move |path: &Path| {
            std::fs::write(path, b"fake").unwrap();
            *created.lock().unwrap() = Some(path.to_owned());
            Ok(Box::new(FakeSink {
                written,
                fail_after,
            }) as Box<dyn Sink>)
        })
    }
    fn temp_dir() -> PathBuf {
        let mut bytes = [0u8; 8];
        getrandom::getrandom(&mut bytes).unwrap();
        std::env::temp_dir()
            .join(format!("karaokelink-rec-{}", u64::from_ne_bytes(bytes)))
            .join("Music")
            .join("KaraokeLink")
    }
    fn wait_for(condition: impl Fn() -> bool) {
        let start = Instant::now();
        while !condition() {
            assert!(start.elapsed() < Duration::from_secs(10), "timed out");
            thread::sleep(Duration::from_millis(5));
        }
    }
    const TIME: [u32; 6] = [2026, 12, 1, 9, 5, 7];

    #[test]
    fn names_and_dates() {
        assert_eq!(file_name(TIME), "KaraokeLink-20261201-090507.m4a");
        assert_eq!(civil(0), [1970, 1, 1, 0, 0, 0]);
        // 2024-02-29 23:59:59 UTC (leap day) and 2026-12-01 09:05:07 UTC.
        assert_eq!(civil(1_709_251_199), [2024, 2, 29, 23, 59, 59]);
        assert_eq!(civil(1_796_115_907), [2026, 12, 1, 9, 5, 7]);
        assert_eq!(
            folder(Path::new("C:/Users/A/Music")),
            Path::new("C:/Users/A/Music/KaraokeLink")
        );
        let dir = temp_dir();
        std::fs::create_dir_all(&dir).unwrap();
        let first = unique_path(&dir, &file_name(TIME));
        assert!(first.ends_with("KaraokeLink-20261201-090507.m4a"));
        std::fs::write(&first, b"x").unwrap();
        let second = unique_path(&dir, &file_name(TIME));
        assert!(second.ends_with("KaraokeLink-20261201-090507-2.m4a"));
        let _ = std::fs::remove_dir_all(dir.parent().unwrap().parent().unwrap());
    }
    #[test]
    fn every_frame_reaches_the_sink_in_order_and_stop_finalizes() {
        let dir = temp_dir();
        let source = FakeSource::new(48_000 * 3 + 123);
        let written = Arc::new(Mutex::new(Written::default()));
        let created = Arc::new(Mutex::new(None));
        let mut recorder = Recorder::new(|_| None);
        assert_eq!(recorder.info(), RecordingInfo::default());
        let name = recorder
            .start(
                source.clone(),
                &dir,
                TIME,
                fake(&written, None, created.clone()),
            )
            .unwrap();
        assert_eq!(name, "KaraokeLink-20261201-090507.m4a");
        assert!(dir.join(&name).exists(), "folder created, file opened");
        assert!(recorder.recording());
        // A second start while recording returns the running take.
        let again = recorder
            .start(
                source.clone(),
                &dir,
                TIME,
                fake(&written, None, created.clone()),
            )
            .unwrap();
        assert_eq!(again, name);
        // The recorder thread arms the source just after reporting ready; wait for it.
        wait_for(|| source.starts.load(Ordering::SeqCst) >= 1);
        assert_eq!(source.starts.load(Ordering::SeqCst), 1);
        wait_for(|| written.lock().unwrap().samples.len() == (48_000 * 3 + 123) * 2);
        wait_for(|| recorder.info().seconds == 3);
        assert_eq!(recorder.info().state, "recording");
        assert_eq!(recorder.info().file.as_deref(), Some(name.as_str()));
        recorder.stop();
        let w = written.lock().unwrap();
        assert!(w.finished);
        for (i, frame) in w.samples.chunks(2).enumerate() {
            assert_eq!(frame, [(i % 30000) as i16, -((i % 30000) as i16)]);
        }
        assert!(!source.armed.load(Ordering::SeqCst));
        let info = recorder.info();
        assert_eq!((info.state, info.seconds), ("idle", 3));
        assert_eq!(info.file.as_deref(), Some(name.as_str()));
        drop(w);
        let _ = std::fs::remove_dir_all(dir.parent().unwrap().parent().unwrap());
    }
    #[test]
    fn disk_full_and_encoder_errors_stop_and_report() {
        for (error, code) in [
            (SinkError::DiskFull, "DISK_FULL|"),
            (
                SinkError::Failed("0x8007000E".into()),
                "RECORDING_FAILED|0x8007000E",
            ),
        ] {
            let dir = temp_dir();
            let source = FakeSource::new(1_000_000);
            let written = Arc::new(Mutex::new(Written::default()));
            let created = Arc::new(Mutex::new(None));
            let mut recorder = Recorder::new(|_| None);
            recorder
                .start(
                    source.clone(),
                    &dir,
                    TIME,
                    fake(&written, Some((20_000, error)), created),
                )
                .unwrap();
            wait_for(|| !recorder.recording());
            let info = recorder.info();
            assert_eq!(info.state, "error");
            assert_eq!(info.error.as_deref(), Some(code));
            assert!(written.lock().unwrap().finished, "still finalized");
            assert!(!source.armed.load(Ordering::SeqCst));
            // The next start works again (a new file).
            let source = FakeSource::new(10);
            let name = recorder
                .start(
                    source,
                    &dir,
                    TIME,
                    fake(&written, None, Arc::new(Mutex::new(None))),
                )
                .unwrap();
            assert_eq!(name, "KaraokeLink-20261201-090507-2.m4a");
            recorder.stop();
            assert_eq!(recorder.info().state, "idle");
            let _ = std::fs::remove_dir_all(dir.parent().unwrap().parent().unwrap());
        }
    }
    #[test]
    fn low_disk_space_and_a_failing_encoder_are_reported_at_start() {
        let dir = temp_dir();
        let written = Arc::new(Mutex::new(Written::default()));
        let mut full = Recorder::new(|_| Some(1024));
        assert_eq!(
            full.start(
                FakeSource::new(10),
                &dir,
                TIME,
                fake(&written, None, Arc::new(Mutex::new(None)))
            ),
            Err("DISK_FULL|".into())
        );
        assert_eq!(full.info().state, "error");
        let mut broken = Recorder::new(|_| None);
        let failing: SinkFactory =
            Box::new(|_: &Path| Err(SinkError::Failed("MFStartup 0x80004005".into())));
        assert_eq!(
            broken.start(FakeSource::new(10), &dir, TIME, failing),
            Err("RECORDING_FAILED|MFStartup 0x80004005".into())
        );
        let info = broken.info();
        assert_eq!(
            (info.state, info.error.as_deref()),
            ("error", Some("RECORDING_FAILED|MFStartup 0x80004005"))
        );
        assert!(!broken.recording());
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 0, "no empty file");
        // An unusable folder (a file in the way).
        let blocked = dir.join("blocked");
        std::fs::write(&blocked, b"x").unwrap();
        let result = broken.start(
            FakeSource::new(10),
            &blocked.join("KaraokeLink"),
            TIME,
            fake(&written, None, Arc::new(Mutex::new(None))),
        );
        assert!(result.unwrap_err().starts_with("RECORDING_FAILED|"));
        let _ = std::fs::remove_dir_all(dir.parent().unwrap().parent().unwrap());
    }
    #[test]
    fn running_out_of_space_while_recording_stops_cleanly() {
        static FREE: AtomicUsize = AtomicUsize::new(usize::MAX);
        let dir = temp_dir();
        let source = FakeSource::new(usize::MAX / 4);
        let written = Arc::new(Mutex::new(Written::default()));
        let mut recorder = Recorder::new(|_| Some(FREE.load(Ordering::SeqCst) as u64));
        recorder
            .start(
                source,
                &dir,
                TIME,
                fake(&written, None, Arc::new(Mutex::new(None))),
            )
            .unwrap();
        thread::sleep(Duration::from_millis(50));
        FREE.store(1, Ordering::SeqCst);
        wait_for(|| !recorder.recording());
        assert_eq!(recorder.info().error.as_deref(), Some("DISK_FULL|"));
        assert!(written.lock().unwrap().finished);
        let _ = std::fs::remove_dir_all(dir.parent().unwrap().parent().unwrap());
    }
    /// The real mixer ring: what render() outputs is exactly what the recorder reads.
    #[test]
    fn mixer_tap_records_exactly_the_rendered_output() {
        let mixer = Mixer::new().unwrap();
        let mut output = [0f32; 480];
        let mut pcm = [0i16; 8192];
        mixer.render(&mut output, 2);
        assert_eq!(mixer.record_read(&mut pcm), 0, "not armed");
        mixer.record_start();
        let mut expected = Vec::new();
        let mut got = Vec::new();
        let mut read = |got: &mut Vec<i16>| loop {
            let n = mixer.record_read(&mut pcm);
            if n == 0 {
                break;
            }
            got.extend_from_slice(&pcm[..n * 2]);
        };
        // 5 s of the latency probe's silent preparation, then its first test sweep.
        for block in 0..1030 {
            // A deterministic "mix": master gain on an empty mixer is silence, so write through
            // the latency sweep instead (it is added after the master gain, like the output).
            if block == 2 {
                mixer.peer(0, 9);
                assert!(mixer.start_latency(0));
            }
            mixer.render(&mut output, 2);
            expected.extend(output.iter().map(|x| {
                let v = x.clamp(-1.0, 1.0) * 32767.0;
                (v + if v >= 0.0 { 0.5 } else { -0.5 }) as i16
            }));
            read(&mut got);
        }
        assert_eq!(got.len(), expected.len());
        assert_eq!(got, expected);
        assert!(got.iter().any(|s| *s != 0), "the sweep was recorded");
        mixer.record_stop();
        mixer.render(&mut output, 2);
        assert_eq!(mixer.record_read(&mut pcm), 0);
    }
    /// Windows only: a short recording through Media Foundation is a valid M4A (ftyp box, AAC
    /// track). Ignored by default because CI runners may lack Media Foundation; run it on a
    /// Windows desktop with `cargo test -- --ignored recording`.
    #[cfg(windows)]
    #[test]
    #[ignore]
    fn recording_media_foundation_writes_a_playable_m4a() {
        let dir = temp_dir();
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join(file_name(TIME));
        let mut sink = Box::new(mf::AacSink::create(&path).unwrap());
        let mut pcm = vec![0i16; 48_000 * 2];
        for (i, frame) in pcm.chunks_mut(2).enumerate() {
            let v =
                ((i as f32 * 2.0 * std::f32::consts::PI * 440.0 / 48_000.0).sin() * 8000.0) as i16;
            frame[0] = v;
            frame[1] = -v;
        }
        for chunk in pcm.chunks(CHUNK_FRAMES * 2) {
            sink.write(chunk).unwrap();
        }
        sink.write(&pcm).unwrap();
        (sink as Box<dyn Sink>).finish().unwrap();
        let bytes = std::fs::read(&path).unwrap();
        assert!(bytes.len() > 10_000, "{} bytes", bytes.len());
        assert_eq!(&bytes[4..8], b"ftyp");
        let find = |tag: &[u8]| bytes.windows(4).any(|w| w == tag);
        assert!(find(b"moov") && find(b"mdat") && find(b"mp4a"));
        let _ = std::fs::remove_dir_all(dir.parent().unwrap().parent().unwrap());
    }
}
