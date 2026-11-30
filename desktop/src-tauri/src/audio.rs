use crate::mixer::Mixer;
use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use serde::Serialize;
use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
};

#[derive(Serialize)]
pub struct DeviceOption {
    pub id: String,
    pub name: String,
    pub supported: bool,
}

fn device_key(name: &str, counts: &mut HashMap<String, usize>) -> String {
    let occurrence = counts.entry(name.to_owned()).or_default();
    let key = format!("{occurrence}:{name}");
    *occurrence += 1;
    key
}
fn config(device: &cpal::Device) -> Option<cpal::SupportedStreamConfig> {
    device
        .supported_output_configs()
        .ok()?
        .filter(|c| {
            c.sample_format() == cpal::SampleFormat::F32
                && (1..=2).contains(&c.channels())
                && c.min_sample_rate().0 <= 48000
                && c.max_sample_rate().0 >= 48000
        })
        .max_by_key(|c| c.channels())
        .map(|c| c.with_sample_rate(cpal::SampleRate(48000)))
}
/// About 5 ms at 48 kHz: one network block. Requested only when the device reports a
/// buffer range that includes it; WASAPI shared mode rounds it up to the engine period.
const OUTPUT_FRAMES: u32 = 240;
fn fixed_buffer(range: &cpal::SupportedBufferSize) -> Option<u32> {
    match *range {
        cpal::SupportedBufferSize::Range { min, max } if min <= max => {
            // Never ask for more than ~10 ms: a larger fixed size would add delay, not remove it.
            Some(OUTPUT_FRAMES.clamp(min, max)).filter(|frames| *frames <= 2 * OUTPUT_FRAMES)
        }
        _ => None,
    }
}
fn build(
    device: &cpal::Device,
    config: &cpal::StreamConfig,
    mixer: Arc<Mixer>,
    failure: Arc<Mutex<Option<String>>>,
) -> Result<cpal::Stream, cpal::BuildStreamError> {
    let channels = config.channels as usize;
    device.build_output_stream(
        config,
        move |data: &mut [f32], _| {
            mixer.render(data, channels);
        },
        move |error| {
            *failure.lock().unwrap() = Some(format!("AUDIO_ERROR|{error}"));
        },
        None,
    )
}
fn devices() -> Result<Vec<(String, String, cpal::Device)>, String> {
    let mut counts = HashMap::new();
    let mut result = Vec::new();
    for device in cpal::default_host()
        .output_devices()
        .map_err(|e| format!("AUDIO_ERROR|{e}"))?
    {
        if let Ok(name) = device.name() {
            result.push((device_key(&name, &mut counts), name, device));
        }
    }
    Ok(result)
}
pub fn list_outputs() -> Result<Vec<DeviceOption>, String> {
    Ok(devices()?
        .into_iter()
        .map(|(id, name, device)| DeviceOption {
            id,
            name,
            supported: config(&device).is_some(),
        })
        .collect())
}
pub struct Output {
    stream: cpal::Stream,
    pub id: String,
    pub name: String,
    failure: Arc<Mutex<Option<String>>>,
}
impl Output {
    pub fn play(self) -> Result<Self, String> {
        self.stream.play().map_err(|e| format!("AUDIO_ERROR|{e}"))?;
        Ok(self)
    }
    pub fn error(&self) -> Option<String> {
        self.failure.lock().unwrap().clone()
    }
}
// Streams are built paused. Only the host worker calls play, after the old stream is dropped.
// There must never be two callbacks consuming the native SPSC mixer concurrently.
pub fn open(id: &str, mixer: Arc<Mixer>) -> Result<Output, String> {
    let device = if id.is_empty() {
        cpal::default_host()
            .default_output_device()
            .ok_or("NO_OUTPUT|")?
    } else {
        devices()?
            .into_iter()
            .find(|(key, _, _)| key == id)
            .map(|(_, _, device)| device)
            .ok_or_else(|| {
                format!(
                    "OUTPUT_MISSING|{}",
                    id.split_once(':').map_or(id, |(_, name)| name)
                )
            })?
    };
    let name = device.name().map_err(|e| format!("AUDIO_ERROR|{e}"))?;
    let supported = config(&device).ok_or_else(|| format!("OUTPUT_UNSUPPORTED|{name}"))?;
    let mut config = supported.config();
    let failure = Arc::new(Mutex::new(None));
    // Prefer a small fixed buffer; some drivers reject it, so fall back to the device default.
    let fixed = fixed_buffer(supported.buffer_size()).and_then(|frames| {
        config.buffer_size = cpal::BufferSize::Fixed(frames);
        build(&device, &config, mixer.clone(), failure.clone()).ok()
    });
    let stream = match fixed {
        Some(stream) => stream,
        None => {
            config.buffer_size = cpal::BufferSize::Default;
            build(&device, &config, mixer, failure.clone())
                .map_err(|e| format!("AUDIO_ERROR|{e}"))?
        }
    };
    Ok(Output {
        stream,
        id: id.into(),
        name,
        failure,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn route_keys_survive_unrelated_device_reordering_and_distinguish_duplicate_names() {
        fn keys(names: &[&str]) -> Vec<String> {
            let mut counts = HashMap::new();
            names
                .iter()
                .map(|name| device_key(name, &mut counts))
                .collect()
        }
        assert_eq!(
            keys(&["USB Speaker", "HDMI"])[0],
            keys(&["HDMI", "USB Speaker"])[1]
        );
        assert_eq!(keys(&["USB", "USB"]), vec!["0:USB", "1:USB"]);
    }
    #[test]
    fn fixed_output_buffer_is_requested_only_when_the_range_allows_a_small_one() {
        use cpal::SupportedBufferSize::{Range, Unknown};
        // WASAPI software mixing reports 0..=u32::MAX.
        assert_eq!(
            fixed_buffer(&Range {
                min: 0,
                max: u32::MAX
            }),
            Some(240)
        );
        assert_eq!(fixed_buffer(&Range { min: 64, max: 128 }), Some(128));
        assert_eq!(
            fixed_buffer(&Range {
                min: 288,
                max: 4096
            }),
            Some(288)
        );
        assert_eq!(
            fixed_buffer(&Range {
                min: 1024,
                max: 4096
            }),
            None
        );
        assert_eq!(fixed_buffer(&Unknown), None);
    }
}
