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
    let config = config(&device).ok_or_else(|| format!("OUTPUT_UNSUPPORTED|{name}"))?;
    let channels = config.channels() as usize;
    let failure = Arc::new(Mutex::new(None));
    let stream_failure = failure.clone();
    let stream = device
        .build_output_stream(
            &config.into(),
            move |data: &mut [f32], _| {
                mixer.render(data, channels);
            },
            move |error| {
                *stream_failure.lock().unwrap() = Some(format!("AUDIO_ERROR|{error}"));
            },
            None,
        )
        .map_err(|e| format!("AUDIO_ERROR|{e}"))?;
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
}
