use std::net::{SocketAddr, UdpSocket};
pub const REPLY: &[u8] = b"KL1 HOST KaraokeLink PC";

// Accept the same probe on discovery and control sockets. The reply always returns
// to the microphone's ephemeral source port, including the subnet unicast fallback.
pub fn reply(socket: &UdpSocket, bytes: &[u8], source: SocketAddr) -> Result<bool, String> {
    if bytes != b"KL1 DISCOVER" {
        return Ok(false);
    }
    socket
        .send_to(REPLY, source)
        .map_err(|e| format!("NETWORK_ERROR|{e}"))?;
    Ok(true)
}
pub fn advertise() -> Result<mdns_sd::ServiceDaemon, String> {
    let daemon = mdns_sd::ServiceDaemon::new().map_err(|e| e.to_string())?;
    let result = (|| {
        let host = format!("karaokelink-pc-{}", std::process::id());
        // Track interface addresses instead of permanently advertising a startup snapshot.
        let info = mdns_sd::ServiceInfo::new(
            "_karaokelink._udp.local.",
            &host,
            &format!("{host}.local."),
            "",
            40100,
            None::<std::collections::HashMap<String, String>>,
        )
        .map_err(|e| e.to_string())?
        .enable_addr_auto();
        daemon.register(info).map_err(|e| e.to_string())
    })();
    if let Err(e) = result {
        let _ = daemon.shutdown();
        return Err(e);
    }
    Ok(daemon)
}
#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;
    #[test]
    fn pc_replies_to_android_probe_on_both_channels_at_the_source_port() {
        for _ in 0..2 {
            let host = UdpSocket::bind("127.0.0.1:0").unwrap();
            let mic = UdpSocket::bind("127.0.0.1:0").unwrap();
            host.set_read_timeout(Some(Duration::from_secs(1))).unwrap();
            mic.set_read_timeout(Some(Duration::from_secs(1))).unwrap();
            mic.send_to(b"KL1 DISCOVER", host.local_addr().unwrap())
                .unwrap();
            let mut bytes = [0; 512];
            let (length, source) = host.recv_from(&mut bytes).unwrap();
            assert!(reply(&host, &bytes[..length], source).unwrap());
            let (length, source) = mic.recv_from(&mut bytes).unwrap();
            assert_eq!(&bytes[..length], REPLY);
            assert_eq!(source, host.local_addr().unwrap());
            assert!(!reply(&host, b"KL1 CONNECT a", mic.local_addr().unwrap()).unwrap());
        }
    }
}
