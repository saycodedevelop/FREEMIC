# Latency: reducing and checking it

Voice delay adds up from: capture on the sender, 5 ms packetizing, Wi-Fi, the main device's playout buffer, the main device's output buffer and driver, and the speaker (Bluetooth adds a lot). A phone speaker or wired/USB output removes the Bluetooth part only. A hotspot from the main device can make the network path shorter and steadier, but it does not lower delay on every phone.

## Low latency mode (main device)

A switch on the Android and Windows main devices, **on by default**. It sets the buffer of microphone channels whose buffer mode is **Auto**:

| | Low latency on | Low latency off |
|---|---|---|
| Playout reserve (minimum) | 15 ms | 30 ms |
| Grows after losses up to | 60 ms | 60 ms |
| Android Oboe output buffer | 2 bursts | 4 bursts |
| Good for | Nearby, quiet Wi-Fi or the main device hotspot | Congested Wi-Fi, crackling or dropouts |

- The reserve also grows when the output callback is large, and shrinks again after clean playback (by one 5 ms block every 2 s with Low latency on, backing off to 5 s if loss bursts recur within 30 s; every 5 s with it off).
- Music channels in Auto use the **Stable** profile (80 ms minimum, up to 400 ms since 0.8.5, grown at once after a Wi-Fi delay it could not cover) regardless of this switch.
- Each channel can override this in Channel settings → Buffer (**Low latency** / **Stable**). Full table: [MIXER.md "Buffer mode"](MIXER.md#buffer-mode-07-every-channel).
- The ≈ms on each channel strip is the current playout reserve.

These are buffer settings, not measured mouth-to-speaker latency. Hardware and drivers add more. On Android the main device output uses `Usage::Game`; other apps' audio (for example music played on the main device) is still mixed by the Android system mixer.

## Measure it

On the main device, open a microphone channel's settings and tap **Measure latency**. You then have 5 seconds to hold the sending phone near the speaker (Cancel is possible); the speaker then plays 8 short test sweeps over about 10 seconds while that channel is muted, and the sender's microphone listens for them (the sender sends its plain microphone meanwhile: no gate or effects). If it fails, the message says why: too quiet (turn the speaker up, hold the phone closer), too noisy (pause the music), no sound from the phone (unmute it, turn off its noise gate), disconnected or timed out. The result is the round trip from the speaker through the sender back to the speaker, which is how late a singer hears themselves (plus about 3 ms per metre between speaker and phone). It does not include the Android **Added mic delay** setting. Details: [MIXER.md "Latency measurement"](MIXER.md#latency-measurement).

The RTT and queue values on the sender screen are network statistics, not mouth-to-speaker latency. RTT/2 is not an end-to-end measurement.

## Try the main device hotspot

1. On an Android main device, open the **Connect** tab and tap **Create main device Wi-Fi**. Allow nearby devices (older Android: precise location, with Location turned on).
2. On each sender, scan the Wi-Fi QR code in the phone's Wi-Fi settings (or type the name and password shown). Stay connected if the phone says there is no Internet.
3. Back in KaraokeLink, pick the main device from the list, scan its connect QR code, or use **Connect by IP**.
4. For a fair comparison: phone speaker or wired output, **Added mic delay** 0, reverb 0 on the channel (since 0.7.5 the sender has no echo/reverb of its own), same voice, distance and volume. Compare with your normal Wi-Fi, with Low latency on and off.

Notes:

- The app hotspot shares no Internet. Online music on the main device needs mobile data, and some phones turn off their current Wi-Fi. For Internet sharing or 5 GHz, use **Open system hotspot settings** instead; the app never stops a hotspot started from system settings.
- The app hotspot stays up with the screen off or the app in the background, and closes when the main device stops (in the app or from the notification).
- The Windows app does not create a hotspot; use the router or Windows Mobile Hotspot.

## If it still sounds late

- Turn the channel's reverb down and check Added mic delay first; effects can sound like delay (0.7.4 and older senders: also their own echo/reverb).
- Use uncongested Wi-Fi, keep devices close, try 5 GHz.
- Test wired/USB output separately from Bluetooth.
- Compare with battery saver off on both phones.
- If audio crackles or drops out, turn Low latency mode off, or set only that channel to **Stable**. Shrinking buffers further causes dropouts.
- When reporting, record: phone models and Android versions, connection type, output type, the measured latency, RTT, queue and underrun counts from the sender screen.

## Automated checks

`tests/audio_playout_test.cpp` (CI, with sanitizers) simulates 60 s of Wi-Fi with jitter, reordering and bunched delivery, clocks offset by 0 and ±1500 ppm, small and large callbacks, mono and stereo:

- Normal profile, and Low latency on a clean network: no underruns.
- Low latency under stress: at most 16 briefly concealed blocks out of 12,000 (~0.13 %), no sustained silence.
- Stable: no underruns and no silent samples on every pattern, and none on a 120 s bursty trace (25–60 ms stalls every 1.5–3.5 s) where the shorter profiles do drop out.
- Live profile switches cause no gap.

These are simulations; they do not prove results on any real phone.

## References

- [Android local-only hotspot](https://developer.android.com/develop/connectivity/wifi/localonlyhotspot)
- [Oboe low latency and buffer sizing](https://developer.android.com/games/sdk/oboe/low-latency-audio)
