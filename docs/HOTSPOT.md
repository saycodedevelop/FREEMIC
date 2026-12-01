# Built-in Wi-Fi (0.7.2+)

The main device can create its own Wi-Fi so senders connect directly, close to the speaker, when the router is far away. The audio network is what matters; sharing internet is optional and off by default.

## PC main device

The router is often far from the karaoke room. With **Built-in Wi-Fi** the Windows main device creates its own WPA2 network so senders join it directly, close to the PC. The audio Wi-Fi is what matters; sharing the PC's internet is optional and off by default. The Android main device has its own implementation (see the Android sources); this file describes the PC side (`desktop/src-tauri/src/hotspot.rs`, `hotspot/win.rs`, `desktop/frontend/src/components/Hotspot.tsx`).

### Modes

| Share internet | Windows API | Internet on the new Wi-Fi | Needs PC internet | Clients |
|---|---|---|---|---|
| Off (default) | Wi-Fi Direct group owner in legacy mode: `Windows.Devices.WiFiDirect.WiFiDirectAdvertisementPublisher` with `Advertisement.LegacySettings` (`IsEnabled`, `Ssid`, `Passphrase` as a `PasswordCredential`), `ListenStateDiscoverability = Normal` | No | No | Not reported (ordinary clients join without telling the app) |
| On | Windows Mobile hotspot: `NetworkOperatorTetheringManager.CreateFromConnectionProfile(NetworkInformation.GetInternetConnectionProfile())`, `ConfigureAccessPointAsync` (SSID, passphrase), `StartTetheringAsync`; stop with `StopTetheringAsync` | Yes (the PC's) | Yes | `ClientCount` / `MaxClientCount` (Windows allows at most 8) |

Off is the default because nothing else shares the radio's airtime with internet traffic, so audio is the most stable, and it works in a room with no internet at all.

- **Wi-Fi Direct (off)**: the publisher object is kept alive (on the hotspot thread) for as long as the network is on; releasing it ends the group. A `WiFiDirectConnectionListener` accepts connection requests from Wi-Fi Direct-capable devices (`WiFiDirectDevice.FromIdAsync`, kept open while on); ordinary phones join with the passphrase like any access point. Start waits up to 10 s for `Status == Started`. `Aborted` maps to `WIFI_OFF|` (`WiFiDirectError.RadioNotAvailable`), `HOTSPOT_FAILED|Wi-Fi Direct is in use by another app` (`ResourceInUse`) or `HOTSPOT_UNSUPPORTED|Wi-Fi Direct did not start` (adapter or driver without Wi-Fi Direct GO support). A missing WinRT class (`REGDB_E_CLASSNOTREG`) is `HOTSPOT_UNSUPPORTED|`.
- **Mobile hotspot (on)**: no internet connection profile → `NO_INTERNET_PROFILE|`; the dashboard explains it and offers **Use without internet** (starts the Wi-Fi Direct mode with the same name and password). `GetTetheringCapabilityFromConnectionProfile` other than `Enabled` (group policy, hardware, SKU, operator…) → `HOTSPOT_UNSUPPORTED|<reason>`. `TetheringOperationStatus.WiFiDeviceOff` → `WIFI_OFF|`; other failures → `HOTSPOT_FAILED|<reason> <status> <AdditionalErrorMessage>`. `AlreadyOn` counts as success (the access point is reconfigured first).
- **Radio sharing warning**: when Share internet is on and `GetInternetConnectionProfile().IsWlanConnectionProfile()` is true (the PC's own internet comes over Wi-Fi), the dialog warns that one radio does both jobs and recommends Ethernet. `internet` in the status is `none` unless the profile's connectivity level is `InternetAccess`.

Neither API needs administrator rights for a desktop app. Errors such as `E_ACCESSDENIED` are reported as `HOTSPOT_FAILED|<step> 0x80070005 …`; the app never asks for elevation.

### Addresses

Windows serves both modes through Internet Connection Sharing on the Wi-Fi Direct virtual adapter, normally **192.168.137.1/24** for the PC with DHCP for the phones. The PC's address on the new network is taken from the adapter list (`if-addrs`) every second while on: a 192.168.137.x address if present, otherwise a private address that was not there before starting. It is:

- shown in the dialog (`PC address 192.168.137.1`);
- moved to the front of `host_status().addresses` (**Connect by IP**) and of the web-mic QR `hosts=` list (`host::interfaces()` calls `hotspot::put_hotspot_first`), so Android senders that scan the QR try it first;
- reachable without other changes: the host's UDP sockets (40100–40102) and the web-mic TCP 40103 bind `0.0.0.0`; mDNS (`enable_addr_auto`) picks up new interfaces, and Android discovery also uses broadcast and a subnet scan.

### Firewall

**Installer rule (0.7.3):** `desktop/src-tauri/windows/hooks.nsh` (NSIS `NSIS_HOOK_POSTINSTALL`) adds the inbound rule "KaraokeLink built-in Wi-Fi": this program only, Public profile, remote addresses 192.168.137.0/24. The per-user installer starts `netsh` elevated (one UAC prompt) only when the rule is missing, so updates do not prompt again. It is not removed on uninstall (updates may run the old uninstaller); it matches only this program path. The app reads the rule (`netsh ... show rule`, no admin) and hides the Public-network warning when the rule exists and the PC address is 192.168.137.x. Portable EXE users still get the warning and the Open firewall settings button.

The app does not manage firewall rules (that would need administrator rights). On first use Windows asks to allow KaraokeLink, with **Private networks** ticked; this creates allow rules for the Private profile and block rules for Public.

Windows usually classifies the hotspot side as an **unidentified network, Public** profile. Senders on the built-in Wi-Fi can then be blocked until KaraokeLink is also allowed on Public networks. While on, the actor looks up the network category of the hotspot adapter every 5 s (`INetworkListManager.GetNetworkConnections` → `INetworkConnection.GetAdapterId` matched with the adapter GUID from `if-addrs` → `INetwork.GetCategory`; read-only, no elevation). When it is `NLM_NETWORK_CATEGORY_PUBLIC` the dialog shows a note and **Open firewall settings** (`control.exe /name Microsoft.WindowsFirewall /page pageConfigureApps`), where the user ticks **Public** for KaraokeLink (Windows asks for administrator approval there). This is the same approach as the existing manual step: the user allows the app in the Windows dialog.

### Lifecycle

- One actor thread (`hotspot::spawn`, started in Tauri `setup`) owns the backend's COM/WinRT objects (multithreaded apartment) and publishes a `Status`; commands send requests to it and wait (start up to 45 s, stop up to 15 s).
- Settings live in `hotspot.json` in the app data directory: `ssid`, `password`, `shareInternet` and, while a Mobile hotspot runs, `session: "internet"`. Missing or invalid values are replaced by new random ones (`KaraokeLink-XXXX` with 4 hex digits, a 10-character password from `a–z` without `i l o` and `2–9`). They are written when the Wi-Fi is started.
- Stopped when the user turns it off, on tray **Quit**, when the main window is destroyed, and before an in-app update installs.
- Crash safety: a Wi-Fi Direct group ends with the process. A Mobile hotspot survives a crash, so at launch a leftover `session` marker makes the actor stop tethering (`StopTetheringAsync` when `TetheringOperationalState == On`) and clear the marker. The built-in Wi-Fi is never restarted automatically.
- Windows can end it on its own (Wi-Fi turned off, adapter removed, Mobile hotspot power saving after a while without devices). The next poll reports `state: "error"` with `HOTSPOT_STOPPED|`; the user turns it on again.

### Contract

Commands (dashboard window only):

- `hotspot_status → Status`
- `hotspot_start { shareInternet: bool, ssid: string, password: string }` — validates (`HOTSPOT_INVALID|ssid`, `HOTSPOT_INVALID|password`), remembers, stops a running network, then starts. Errors: `HOTSPOT_UNSUPPORTED|<reason>`, `NO_INTERNET_PROFILE|`, `WIFI_OFF|`, `HOTSPOT_FAILED|<detail>`.
- `hotspot_stop`
- `hotspot_open_firewall` (`LINK_FAILED|<reason>` when the control panel cannot start)

`Status` (camelCase JSON):

| field | meaning |
|---|---|
| `state` | `off`, `starting`, `on` or `error` |
| `mode` | `local` (Wi-Fi Direct) or `internet` (Mobile hotspot) for the running or last start, else `null` |
| `ssid`, `password`, `shareInternet` | remembered settings (the running ones while on) |
| `clients`, `maxClients` | Mobile hotspot only, else `null` |
| `address` | PC IPv4 on the new network once assigned, else `null` |
| `internet` | `none`, `wifi` or `wired` (the PC's own connection, checked every 5 s) |
| `publicNetwork` | `true` when Windows treats the new network as Public, `null` when unknown |
| `error` | last error code (also `HOTSPOT_STOPPED|`) |
| `wifiQr`, `wifiQrSvg` | the Wi-Fi QR text and its SVG while on, else `""` |

Validation (Rust and the dashboard): SSID 1–32 bytes of UTF-8 (a Thai letter is 3 bytes), no control characters, no leading or trailing space; password 8–63 printable ASCII characters (WPA2 passphrase).

Wi-Fi QR: `WIFI:T:WPA;S:<ssid>;P:<password>;;` with `\`, `;`, `,`, `:` and `"` escaped by a backslash (the ZXing format read by the Android and iPhone camera apps).

### Limits and notes

- Mobile hotspot: at most 8 devices (Windows), which matches the 8 sender slots. Wi-Fi Direct: the limit depends on the driver (often 8 or fewer).
- Both modes share the PC's Wi-Fi radio with any Wi-Fi connection the PC itself uses; the radio then stays on the upstream network's channel. A wired PC gives the hotspot the radio to itself.
- Web microphones need internet to open the page (and iPhone pairing uses the relay), so they need Share internet on; Android senders work in both modes. Phones may warn that the Wi-Fi has no internet; they must stay connected.
- Adapters and drivers differ. Not every Wi-Fi adapter supports a Wi-Fi Direct group owner with legacy clients or hosted networks; the error then says so and the other mode (or the router) remains available.

### Verification

Unit tests (`cargo test hotspot`) cover the default settings, SSID/password limits, QR escaping, settings persistence and repair, address selection, the address order and the actor state machine with a scripted backend (start, stop, errors, Windows ending the session, crash cleanup, shutdown). `win.rs` is checked with clippy for `x86_64-pc-windows-msvc`. The dashboard tests (`frontend/tests/hotspot.test.tsx`) cover states, errors, the QR text, password reveal and the Share internet warning; `npm run test:browser` checks the dialog layout in 13 languages at 900×600 and 1100×720.

Still to verify on real hardware: Wi-Fi Direct legacy mode and the Mobile hotspot on several adapters, the 192.168.137.x address in Wi-Fi Direct mode, the network category of the new adapter and the firewall effect, client counts, Windows power-saving shutdown, and audio quality with the PC on Wi-Fi versus Ethernet.

## Android main device

### Modes

- **Share internet off (default):** the app starts a `LocalOnlyHotspot` (no internet) and shows SSID, password, a Wi-Fi QR and the connect QR. Android picks the SSID/password.
- **Share internet on:** normal apps cannot start an internet-sharing hotspot (`TetheringManager` and friends are system-only). The Connect tab explains this and opens the system hotspot settings (`TETHER_SETTINGS`, then `ACTION_WIRELESS_SETTINGS`, then `ACTION_SETTINGS`). Turning the setting on stops the app's own hotspot, because both use the Wi-Fi radio. The app never turns the system hotspot off.

### Detecting the system hotspot

There is no public API for tethering state, so `core/network/SystemHotspot.kt` scans `NetworkInterface` addresses (refreshed every 2 s while the main device screen is in the foreground):

- Candidate names: `ap*` (incl. `ap_br_*`), `swlan*`, `softap*`, `wigig*`, `wlan*` (case-insensitive); private IPv4 only (10/8, 172.16/12, 192.168/16).
- Excluded: the station Wi-Fi interface(s) from `ConnectivityManager` link properties and their addresses, `p2p*`, USB/Bluetooth tethering, cellular, VPN, link-local and CGNAT addresses.
- Order: certain AP names first, then addresses ending in `.1`; at most 4.

### Sockets

- **Main device:** control (40100), discovery (40101) and audio (40102) sockets bind the wildcard address and are never bound to a network. Tethered subnets live in Android's `local_network` routing table, which unbound sockets reach (rule priority 20000). Binding the host to the upstream Wi-Fi would break replies to hotspot clients.
- **Senders (`core/network/SenderWifi.kt`):** during a session the app calls `requestNetwork` for `TRANSPORT_WIFI` without `NET_CAPABILITY_INTERNET`, so a Wi-Fi without internet still matches and is kept instead of being dropped for cellular. Control and discovery sockets are bound to that network per socket (`Network.bindSocket`); the native audio socket follows `networkHandle` via `android_setsocknetwork`. Sockets are re-bound when the Wi-Fi changes; the request is released on stop. The process is never bound, so music apps and the update check keep using mobile data. Needs `CHANGE_NETWORK_STATE` (normal permission).

### Not yet verified on real phones

- Hotspot interface names/addresses across OEMs and Android 9–15.
- Whether an unvalidated Wi-Fi stays connected after the user answers "No" to the "no internet, stay connected?" prompt.
- Re-binding a UDP socket mid-session on every OEM; `TETHER_SETTINGS` availability.
