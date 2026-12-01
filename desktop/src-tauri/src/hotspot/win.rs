//! Windows access points (docs/HOTSPOT.md), used on the hotspot actor thread only:
//! - `Mode::Internet`: `NetworkOperatorTetheringManager` (Windows Mobile hotspot) for the
//!   internet connection profile, on the chosen band when Windows supports it;
//! - `Mode::Local`: `WiFiDirectAdvertisementPublisher` with legacy settings (SSID and WPA2
//!   passphrase), an access point for ordinary Wi-Fi clients that needs no internet (no band
//!   setting: Windows picks it). The actor verifies that its adapter really came up.
//!
//! Neither needs administrator rights; Windows reports refusals (group policy, hardware) as
//! errors, which are passed on instead of asking for elevation.
use super::{band_attempts, Backend, Band, Internet, Mode, Poll};
use std::sync::{
    atomic::{AtomicI32, Ordering},
    Arc, Mutex,
};
use std::time::{Duration, Instant};
use windows::core::{Error, HSTRING};
use windows::Devices::WiFiDirect::{
    WiFiDirectAdvertisementListenStateDiscoverability, WiFiDirectAdvertisementPublisher,
    WiFiDirectAdvertisementPublisherStatus, WiFiDirectAdvertisementPublisherStatusChangedEventArgs,
    WiFiDirectConnectionListener, WiFiDirectConnectionRequestedEventArgs, WiFiDirectDevice,
    WiFiDirectError,
};
use windows::Foundation::TypedEventHandler;
use windows::Networking::Connectivity::{NetworkConnectivityLevel, NetworkInformation};
use windows::Networking::NetworkOperators::{
    NetworkOperatorTetheringAccessPointConfiguration, NetworkOperatorTetheringManager,
    TetheringCapability, TetheringOperationStatus, TetheringOperationalState, TetheringWiFiBand,
};
use windows::Security::Credentials::PasswordCredential;
use windows::Win32::Networking::NetworkListManager::{
    INetworkListManager, NetworkListManager, NLM_NETWORK_CATEGORY_PUBLIC,
};
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_ALL, COINIT_MULTITHREADED,
};

/// Class not registered: the WinRT class does not exist on this Windows edition.
const CLASS_NOT_REGISTERED: i32 = 0x8004_0154_u32 as i32;

fn failed(step: &str, e: &Error) -> String {
    let code = e.code().0 as u32;
    let message = e.message();
    format!("HOTSPOT_FAILED|{step} 0x{code:08X} {}", message.trim())
        .trim_end()
        .to_owned()
}
fn wifi_band(band: Band) -> TetheringWiFiBand {
    match band {
        Band::Auto => TetheringWiFiBand::Auto,
        Band::TwoPointFour => TetheringWiFiBand::TwoPointFourGigahertz,
        Band::Five => TetheringWiFiBand::FiveGigahertz,
    }
}
fn unsupported(step: &str, e: &Error) -> String {
    if e.code().0 == CLASS_NOT_REGISTERED {
        format!("HOTSPOT_UNSUPPORTED|{step}")
    } else {
        failed(step, e)
    }
}

enum Session {
    Direct {
        publisher: WiFiDirectAdvertisementPublisher,
        listener: WiFiDirectConnectionListener,
        token: i64,
        /// Wi-Fi Direct devices that asked to connect, kept open while the group runs.
        devices: Arc<Mutex<Vec<WiFiDirectDevice>>>,
    },
    Tethering(NetworkOperatorTetheringManager),
}

pub struct Windows {
    com: bool,
    session: Option<Session>,
}
impl Windows {
    pub fn new() -> Self {
        // The actor thread joins the multithreaded apartment (WinRT and the network list).
        let com = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) }.is_ok();
        Self { com, session: None }
    }
    fn direct(&mut self, ssid: &str, password: &str) -> Result<(), String> {
        let publisher = WiFiDirectAdvertisementPublisher::new()
            .map_err(|e| unsupported("WiFiDirectAdvertisementPublisher", &e))?;
        let error = Arc::new(AtomicI32::new(WiFiDirectError::Success.0));
        let seen = error.clone();
        publisher
            .StatusChanged(&TypedEventHandler::<
                WiFiDirectAdvertisementPublisher,
                WiFiDirectAdvertisementPublisherStatusChangedEventArgs,
            >::new(move |_, args| {
                if let Some(args) = args.as_ref() {
                    seen.store(args.Error()?.0, Ordering::Release);
                }
                Ok(())
            }))
            .map_err(|e| failed("StatusChanged", &e))?;
        let setup = || -> windows::core::Result<()> {
            let advertisement = publisher.Advertisement()?;
            advertisement.SetListenStateDiscoverability(
                WiFiDirectAdvertisementListenStateDiscoverability::Normal,
            )?;
            let legacy = advertisement.LegacySettings()?;
            legacy.SetIsEnabled(true)?;
            legacy.SetSsid(&HSTRING::from(ssid))?;
            let credential = PasswordCredential::new()?;
            credential.SetPassword(&HSTRING::from(password))?;
            legacy.SetPassphrase(&credential)
        };
        setup().map_err(|e| unsupported("LegacySettings", &e))?;
        // Wi-Fi Direct clients ask to connect; ordinary (legacy) clients just join with the
        // passphrase.
        let listener =
            WiFiDirectConnectionListener::new().map_err(|e| failed("ConnectionListener", &e))?;
        let devices = Arc::new(Mutex::new(Vec::new()));
        let kept = devices.clone();
        let token = listener
            .ConnectionRequested(&TypedEventHandler::<
                WiFiDirectConnectionListener,
                WiFiDirectConnectionRequestedEventArgs,
            >::new(move |_, args| {
                if let Some(args) = args.as_ref() {
                    let id = args.GetConnectionRequest()?.DeviceInformation()?.Id()?;
                    let device = WiFiDirectDevice::FromIdAsync(&id)?.join()?;
                    kept.lock().unwrap().push(device);
                }
                Ok(())
            }))
            .map_err(|e| failed("ConnectionRequested", &e))?;
        publisher.Start().map_err(|e| unsupported("Start", &e))?;
        let deadline = Instant::now() + Duration::from_secs(10);
        loop {
            let status = publisher.Status().map_err(|e| failed("Status", &e))?;
            if status == WiFiDirectAdvertisementPublisherStatus::Started {
                break;
            }
            if status == WiFiDirectAdvertisementPublisherStatus::Aborted
                || status == WiFiDirectAdvertisementPublisherStatus::Stopped
                || Instant::now() > deadline
            {
                let _ = listener.RemoveConnectionRequested(token);
                let _ = publisher.Stop();
                return Err(match WiFiDirectError(error.load(Ordering::Acquire)) {
                    WiFiDirectError::RadioNotAvailable => "WIFI_OFF|".into(),
                    WiFiDirectError::ResourceInUse => {
                        "HOTSPOT_FAILED|Wi-Fi Direct is in use by another app".into()
                    }
                    _ => "HOTSPOT_UNSUPPORTED|Wi-Fi Direct did not start".into(),
                });
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        self.session = Some(Session::Direct {
            publisher,
            listener,
            token,
            devices,
        });
        Ok(())
    }
    fn hotspot(&mut self, ssid: &str, password: &str, wanted: Band) -> Result<Band, String> {
        let profile = NetworkInformation::GetInternetConnectionProfile()
            .map_err(|_| "NO_INTERNET_PROFILE|".to_owned())?;
        let capability =
            NetworkOperatorTetheringManager::GetTetheringCapabilityFromConnectionProfile(&profile)
                .map_err(|e| unsupported("GetTetheringCapability", &e))?;
        let refused = match capability {
            TetheringCapability::Enabled => None,
            TetheringCapability::DisabledByGroupPolicy => Some("disabled by group policy"),
            TetheringCapability::DisabledByHardwareLimitation => Some("hardware limitation"),
            TetheringCapability::DisabledByOperator => Some("disabled by the operator"),
            TetheringCapability::DisabledBySku => Some("not available in this Windows edition"),
            TetheringCapability::DisabledBySystemCapability => Some("system capability"),
            _ => Some("disabled"),
        };
        if let Some(reason) = refused {
            return Err(format!("HOTSPOT_UNSUPPORTED|{reason}"));
        }
        let manager = NetworkOperatorTetheringManager::CreateFromConnectionProfile(&profile)
            .map_err(|e| unsupported("CreateFromConnectionProfile", &e))?;
        let configuration = manager
            .GetCurrentAccessPointConfiguration()
            .or_else(|_| NetworkOperatorTetheringAccessPointConfiguration::new())
            .map_err(|e| failed("AccessPointConfiguration", &e))?;
        // IsBandSupported needs Windows 10 2004; where it fails, Windows picks the band (Auto).
        let attempts = band_attempts(wanted, |band| {
            configuration
                .IsBandSupported(wifi_band(band))
                .unwrap_or(false)
        });
        let mut error = String::new();
        for band in attempts {
            match Self::start_hotspot(&manager, &configuration, ssid, password, band) {
                Ok(()) => {
                    self.session = Some(Session::Tethering(manager));
                    return Ok(band);
                }
                Err(e) if e.starts_with("WIFI_OFF|") => return Err(e),
                Err(e) => error = e,
            }
        }
        Err(error)
    }
    fn start_hotspot(
        manager: &NetworkOperatorTetheringManager,
        configuration: &NetworkOperatorTetheringAccessPointConfiguration,
        ssid: &str,
        password: &str,
        band: Band,
    ) -> Result<(), String> {
        let configure = || -> windows::core::Result<()> {
            configuration.SetSsid(&HSTRING::from(ssid))?;
            configuration.SetPassphrase(&HSTRING::from(password))?;
            // Older Windows has no band setting: Auto is then what it does anyway.
            let banded = configuration.SetBand(wifi_band(band));
            if band != Band::Auto {
                banded?;
            }
            manager.ConfigureAccessPointAsync(configuration)?.join()
        };
        configure().map_err(|e| failed("ConfigureAccessPoint", &e))?;
        let result = manager
            .StartTetheringAsync()
            .and_then(|operation| operation.join())
            .map_err(|e| failed("StartTethering", &e))?;
        let status = result.Status().map_err(|e| failed("StartTethering", &e))?;
        let detail = result
            .AdditionalErrorMessage()
            .map(|m| m.to_string())
            .unwrap_or_default();
        let reason = match status {
            TetheringOperationStatus::Success | TetheringOperationStatus::AlreadyOn => {
                return Ok(());
            }
            TetheringOperationStatus::WiFiDeviceOff => return Err("WIFI_OFF|".into()),
            TetheringOperationStatus::OperationInProgress => "operation in progress",
            TetheringOperationStatus::NetworkLimitedConnectivity => "limited connectivity",
            TetheringOperationStatus::RadioRestriction => "radio restriction",
            TetheringOperationStatus::BandInterference => "band interference",
            TetheringOperationStatus::EntitlementCheckFailure
            | TetheringOperationStatus::EntitlementCheckTimeout => "operator entitlement check",
            _ => "status",
        };
        Err(format!("HOTSPOT_FAILED|{reason} {} {detail}", status.0)
            .trim_end()
            .to_owned())
    }
}
impl Drop for Windows {
    fn drop(&mut self) {
        self.stop();
        if self.com {
            unsafe { CoUninitialize() };
        }
    }
}
impl Backend for Windows {
    fn start(
        &mut self,
        mode: Mode,
        ssid: &str,
        password: &str,
        band: Band,
    ) -> Result<Band, String> {
        self.stop();
        match mode {
            Mode::Local => self.direct(ssid, password).map(|()| Band::Auto),
            Mode::Internet => self.hotspot(ssid, password, band),
        }
    }
    fn stop(&mut self) {
        match self.session.take() {
            Some(Session::Direct {
                publisher,
                listener,
                token,
                devices,
            }) => {
                let _ = listener.RemoveConnectionRequested(token);
                let _ = publisher.Stop();
                for device in devices.lock().unwrap().drain(..) {
                    let _ = device.Close();
                }
            }
            Some(Session::Tethering(manager)) => {
                let _ = manager
                    .StopTetheringAsync()
                    .and_then(|operation| operation.join());
            }
            None => {}
        }
    }
    fn poll(&mut self) -> Poll {
        match &self.session {
            Some(Session::Direct { publisher, .. }) => Poll {
                running: publisher.Status().ok()
                    == Some(WiFiDirectAdvertisementPublisherStatus::Started),
                // Ordinary clients join the group without telling the app.
                clients: None,
                max_clients: None,
            },
            Some(Session::Tethering(manager)) => Poll {
                // On only when Windows says so (not while it is still turning on).
                running: manager.TetheringOperationalState().ok()
                    == Some(TetheringOperationalState::On),
                clients: manager.ClientCount().ok(),
                max_clients: manager.MaxClientCount().ok(),
            },
            None => Poll::default(),
        }
    }
    fn internet(&mut self) -> Internet {
        let Ok(profile) = NetworkInformation::GetInternetConnectionProfile() else {
            return Internet::None;
        };
        if profile.GetNetworkConnectivityLevel().ok()
            != Some(NetworkConnectivityLevel::InternetAccess)
        {
            Internet::None
        } else if profile.IsWlanConnectionProfile().unwrap_or(false) {
            Internet::Wifi
        } else {
            Internet::Wired
        }
    }
    fn tethering(&mut self) -> bool {
        NetworkInformation::GetInternetConnectionProfile()
            .and_then(|profile| {
                NetworkOperatorTetheringManager::GetTetheringCapabilityFromConnectionProfile(
                    &profile,
                )
            })
            .ok()
            == Some(TetheringCapability::Enabled)
    }
    fn public_network(&mut self, adapter: &str) -> Option<bool> {
        let manager: INetworkListManager =
            unsafe { CoCreateInstance(&NetworkListManager, None, CLSCTX_ALL) }.ok()?;
        let connections = unsafe { manager.GetNetworkConnections() }.ok()?;
        loop {
            let mut item = [None];
            let mut fetched = 0u32;
            unsafe { connections.Next(&mut item, Some(&mut fetched)) }.ok()?;
            if fetched == 0 {
                return None;
            }
            let Some(connection) = item[0].take() else {
                continue;
            };
            let id = unsafe { connection.GetAdapterId() }.ok()?;
            if super::same_adapter(&format!("{id:?}"), adapter) {
                let category = unsafe { connection.GetNetwork().and_then(|n| n.GetCategory()) };
                return Some(category.ok()? == NLM_NETWORK_CATEGORY_PUBLIC);
            }
        }
    }
    fn cleanup(&mut self) {
        let Ok(profile) = NetworkInformation::GetInternetConnectionProfile() else {
            return;
        };
        if let Ok(manager) = NetworkOperatorTetheringManager::CreateFromConnectionProfile(&profile)
        {
            if manager.TetheringOperationalState().ok() == Some(TetheringOperationalState::On) {
                let _ = manager
                    .StopTetheringAsync()
                    .and_then(|operation| operation.join());
            }
        }
    }
}
