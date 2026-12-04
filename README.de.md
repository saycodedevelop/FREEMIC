# KaraokeLink

🌐 [English](README.md) · [ไทย](README.th.md) · [简体中文](README.zh-CN.md) · [Tiếng Việt](README.vi.md) · [Bahasa Indonesia](README.id.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md) · [Français](README.fr.md) · **[Deutsch](README.de.md)** · [हिन्दी](README.hi.md) · [العربية](README.ar.md)

[![Build](https://github.com/saycodedevelop/FREEMIC/actions/workflows/android.yml/badge.svg)](https://github.com/saycodedevelop/FREEMIC/actions/workflows/android.yml)
[![Release](https://img.shields.io/github/v/release/saycodedevelop/FREEMIC)](https://github.com/saycodedevelop/FREEMIC/releases/latest)

Ein kabelloses Karaoke-Mischpult aus Handys, für die Party zu Hause.
Ein Android-Handy oder ein Windows-PC ist das **Hauptgerät**: Es ist mit dem Lautsprecher verbunden und mischt bis zu **8 Kanäle**.
Weitere Handys sind **Sender**: Jedes sendet sein **Mikrofon** oder **Musik & Instrumente** aus Apps auf dem Handy über dasselbe WLAN.
Kein Konto und kein eigener Server: Das Audio bleibt in deinem lokalen Netzwerk.

Entwickelt von **saycode development** · 💵 [Entwickler unterstützen](docs/SUPPORT.md)

Lizenz [MIT](LICENSE) · [Richtlinie zur Codesignierung](CODE_SIGNING_POLICY.md) · [Datenschutzerklärung](docs/PRIVACY.md#de) · [Nutzungsbedingungen](docs/TERMS.md#de) · Wenn Windows „Windows protected your PC“ anzeigt, wähle **More info → Run anyway** (die Dateien sind noch nicht mit einem Zertifikat signiert; daran wird gearbeitet)

**[Neueste Version herunterladen](https://github.com/saycodedevelop/FREEMIC/releases/latest)** · [Versionsverlauf](CHANGELOG.md)

| Verwendung auf | Herunterladen / öffnen |
|---|---|
| 📱 Handy mit Android 9+ (Hauptgerät und Sender; zum Senden von Musik ist Android 10+ nötig) | `KaraokeLink-<version>.apk` von [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest) |
| 💻 Windows-PC x64 (Hauptgerät) | Installationsprogramm `…-windows-x64-setup.exe` oder portable Version `…-windows-x64.exe` von [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest) |
| 🎤 Web-Mikrofon für iPhone oder Android (ohne Installation, funktioniert mit einem PC als Hauptgerät) | [saycodedevelop.github.io/FREEMIC](https://saycodedevelop.github.io/FREEMIC/) · zum Öffnen den QR-Code in der PC-App scannen |

## Screenshots

<table><tr>
<td><img src="docs/screenshots/android-start-en.png" width="185" alt="Startbildschirm: Hauptgerät oder Sender wählen"></td>
<td><img src="docs/screenshots/android-mixer-en.png" width="185" alt="Mixer des Android-Hauptgeräts"></td>
<td><img src="docs/screenshots/android-mic-en.png" width="185" alt="Mikrofon-Sender während der Verbindung"></td>
<td><img src="docs/screenshots/android-music-en.png" width="185" alt="Sender für Musik & Instrumente"></td>
</tr></table>

<table><tr>
<td><img src="docs/screenshots/pc-mixer-en.png" width="560" alt="Mischpult des PC-Hauptgeräts"></td>
<td><img src="docs/screenshots/web-mic-en.png" width="185" alt="Web-Mikrofon"></td>
</tr></table>

Android-App, PC-App und Web-Mikrofon, dargestellt mit Beispieldaten (die Screenshots zeigen die englische Oberfläche) · [Benutzerhandbuch (Thailändisch)](docs/USER_GUIDE.md)

## Erste Schritte

**1. Android-Handy als Hauptgerät + Android-Handys als Sender**

1. Installiere dieselbe APK auf allen Handys und verbinde alle mit demselben WLAN (kein WLAN? Das Hauptgerät kann im Tab **Verbinden** eines erstellen).
2. Tippe auf dem Handy, das mit dem Lautsprecher verbunden ist, auf **Als Hauptgerät nutzen** und lass die App geöffnet. Jeder verbundene Sender erhält im Tab **Mischpult** einen eigenen Kanalzug.
3. Tippe auf dem Handy jedes Sängers auf **Als Sender nutzen** → **Mikrofon senden**, erlaube Mikrofon und Benachrichtigungen, wähle das Hauptgerät und warte auf **Mikrofon bereit**.
4. Tippe auf einem Handy, das Musik abspielt (Android 10+), auf **Als Sender nutzen** → **Musik & Instrumente senden**, wähle das Hauptgerät, tippe auf **Jetzt starten**, wenn Android fragt, ob der Bildschirm geteilt werden darf, und spiele dann Musik in einer beliebigen App ab.

**2. Windows-PC als Hauptgerät + Android-Sender und Web-Mikrofone**

1. Installiere und öffne KaraokeLink auf dem PC. Der Empfang startet von selbst. Wenn die Windows-Firewall fragt, erlaube den Zugriff in privaten Netzwerken und wähle dann den **Ausgabelautsprecher**.
2. Android-Handys mit der App: Tippe auf **Als Sender nutzen**, wähle **Mikrofon** oder **Musik & Instrumente** und dann **KaraokeLink PC**.
3. Handys ohne App (iPhone oder Android): Scanne den QR-Code auf der Karte **Per QR verbinden** am PC, um das Web-Mikrofon zu öffnen.
4. Spiele Musik auf dem PC in einer beliebigen App oder im Browser ab (YouTube, Spotify usw.); Windows mischt sie mit der Ausgabe des Mischpults. Oder sende sie von einem Handy als **Musik & Instrumente**.

**3. Web-Mikrofon auf iPhone oder Android (erfordert einen PC als Hauptgerät)**

1. Verbinde das Handy mit demselben WLAN wie den PC und scanne den QR-Code des PCs (mit der Kamera auf dem iPhone, mit Chrome auf Android).
2. Tippe auf **Mikrofon starten** und erlaube das Mikrofon (in Chrome auf Android auch den Zugriff auf das lokale Netzwerk).
3. Lass die Seite geöffnet und im Vordergrund, solange du singst.

Auf Android erscheint beim ersten Start eine Anleitung in 3 Schritten. Überspringe sie oder öffne sie jederzeit erneut über die Schaltfläche **?** oben.

---

_Tippe auf ein Thema, um es aufzuklappen._

<details>
<summary><b>Hauptgerät, Sender und Kanäle</b></summary>

- Das **Hauptgerät** ist mit dem Lautsprecher verbunden (ein Android-Handy oder ein Windows-PC). Es empfängt alle Sender und mischt sie über den Lautsprecher. Einen eingebauten Musikplayer hat es nicht.
- Ein **Sender** sendet einen Kanal an das Hauptgerät: **Mikrofon** (die APK oder das Web-Mikrofon) oder **Musik & Instrumente** (die APK auf Android 10+).
- Jeder Kanal im Mixer zeigt seine Art (Mikrofon oder Musik), die IP-Adresse, eine Pegelanzeige und den ungefähren Puffer (≈ ms). Stelle die Lautstärke von 0 bis 200% ein und tippe auf **Stumm**, um den Kanal stummzuschalten, ohne die Verbindung zu trennen. Ein neuer Sender auf einem Platz startet mit 100% und nicht stummgeschaltet.
- Die **Gesamtlautstärke** über den Kanälen regelt den gesamten Mix.
- Der gesamte Ton wird auf dem Hauptgerät verarbeitet. Lautstärke, Bass/Höhen, Hall und Stummschaltung jedes Kanals sind eine gemeinsame Einstellung, die sich am Hauptgerät und am Mikrofon-Handy selbst ändern lässt (jede Seite zieht die andere mit; das Hauptgerät entscheidet). Die Handys senden immer ihr unbearbeitetes Mikrofonsignal.

</details>

<details>
<summary><b>Hauptgerät finden und per IP verbinden</b></summary>

Sender finden Android- und PC-Hauptgeräte im selben WLAN automatisch (mDNS, UDP-Broadcast und, falls noch niemand antwortet, ein kurzer Unicast-Suchlauf im lokalen WLAN-Subnetz). Die Liste zeigt Hersteller, Modell und IP-Adresse jedes Geräts. Einen PC auf diese Weise zu finden, kann einige Sekunden dauern.

Wenn das Hauptgerät nicht erscheint:

1. Prüfe, ob das Hauptgerät läuft und alle Geräte im selben WLAN sind, und tippe dann auf **Erneut suchen**.
2. Auf einem Android-Hauptgerät steht die IP im Tab **Verbinden** (oder unter dem Status oben). Auf dem PC findest du sie unter **Per IP verbinden**.
3. Öffne auf dem Sender **Per IP verbinden** und gib diese Adresse ein.

Gast-WLANs, AP-/Client-Isolation, manche Handy-Hotspots und VPNs können verhindern, dass sich die Geräte gegenseitig erreichen.

- **QR-Code scannen (Android):** Tippe auf dem Sender auf **QR-Code scannen** und scanne den QR-Code im Tab **Verbinden** des Android-Hauptgeräts oder den Web-Mikrofon-QR-Code in der PC-App, um sofort zu verbinden, selbst wenn das Netzwerk die automatische Erkennung blockiert.

</details>

<details>
<summary><b>Musik & Instrumente (Android 10+)</b></summary>

Ein Sender für **Musik & Instrumente** sendet, was andere Apps auf dem Handy abspielen (eine Musik-App, eine Klavier- oder Schlagzeug-App usw.), auf einem eigenen Kanal an das Hauptgerät.

- Android fragt **bei jeder Verbindung**, ob der Bildschirm geteilt oder aufgenommen werden darf. Tippe auf **Jetzt starten**. Es wird nur das Audio genutzt; der Bildschirm wird nie aufgenommen.
- Manche Apps (oft Streaming- und DRM-Apps) blockieren die Audioaufnahme und bleiben stumm. Die App warnt dich, wenn eine Weile kein Ton ankommt; versuche es dann mit einer anderen App.
- Telefonate werden nie erfasst. **Handy beim Senden stumm** (standardmäßig an) setzt die Medienlautstärke des Senders während des Sendens auf 0; bei Handys, die dabei auch das erfasste Audio stummschalten, stellt die App die Lautstärke wieder her und empfiehlt Kopfhörer.
- Musik wird in **Stereo** gesendet (etwa doppelt so viel WLAN-Datenverkehr wie ein Mikrofon); ein Hauptgerät mit 0.5.0 empfängt Mono.
- Auf dem Hauptgerät muss KaraokeLink 0.5 oder neuer laufen. Bei einem Hauptgerät mit 0.4 fordert die App dich nach Ablauf des Verbindungsversuchs auf, das Hauptgerät zu aktualisieren.
- Android 9 kann keine Musik senden (die Schaltfläche ist deaktiviert und mit einer Erklärung versehen), kann aber weiterhin Hauptgerät oder Mikrofon-Sender sein.
- Wenn du die Freigabe über die Systembenachrichtigung beendest, stoppt die Musik. Wähle das Hauptgerät erneut, um fortzufahren.

</details>

<details>
<summary><b>Web-Mikrofon (iPhone und Android)</b></summary>

Das Web-Mikrofon ist die Seite [saycodedevelop.github.io/FREEMIC](https://saycodedevelop.github.io/FREEMIC/). Es ist ein **Mikrofon**-Sender und funktioniert **nur mit einem Windows-PC als Hauptgerät** (nicht mit einem Android-Hauptgerät). Du öffnest es, indem du den QR-Code in der PC-App scannst; der Code enthält die LAN-Adresse des PCs und einen Einmalschlüssel. Die Seite bietet Schaltflächen zum Starten, Stummschalten und Stoppen, Regler für Lautstärke, Bass, Höhen und Hall des eigenen Kanals (mit dem PC synchronisiert), eine Pegelanzeige, einen Bereich **Diagnose** und 14 Sprachen.

- **Android (Chrome):** Die Seite verbindet sich im LAN direkt mit dem PC und liest die Stimme direkt vom Mikrofon, für weniger Verzögerung. Beim ersten Mal fragt Chrome nach Zugriff auf das **lokale Netzwerk**; erlaube ihn zusammen mit dem Mikrofon.
- **iPhone (Safari):** Safari lässt Webseiten einen PC im LAN nicht direkt erreichen, daher läuft die Kopplung stattdessen über das öffentliche Relay [ntfy.sh](https://ntfy.sh). Die Kopplungsnachrichten sind mit dem Schlüssel aus dem QR-Code Ende-zu-Ende-verschlüsselt (AES-256-GCM), sodass das Relay nur unlesbare Daten sieht. Handy und PC brauchen für diese wenigen Sekunden Internet.
- **Beide** nutzen das Internet nur zum Laden der Seite und zum Koppeln. Das Audio geht im LAN direkt vom Handy zum PC (verschlüsseltes WebRTC), ohne STUN-/TURN-Server.
- ntfy.sh begrenzt die anonyme Nutzung pro öffentlicher IP-Adresse (derzeit etwa 250 Nachrichten pro Tag). Eine iPhone-Kopplung verbraucht 3 Nachrichten, ein Haushalt mit einem Internetanschluss kann iPhones also etwa 80-mal am Tag koppeln. Die direkte Kopplung unter Android zählt nicht zu diesem Kontingent.
- Lass die Seite geöffnet und im Vordergrund, solange du singst. Wenn du den Bildschirm sperrst oder die App wechselst, kann der Browser das Mikrofon stoppen. Solange sie aktiv ist, bittet die Seite den Browser, den Bildschirm eingeschaltet zu lassen.
- Jedes Mal, wenn der Empfang auf dem PC neu startet, ändert sich der QR-Code. Wurde der PC gerade neu gestartet, scanne erneut.

</details>

<details>
<summary><b>Windows-PC als Hauptgerät</b></summary>

- **Voraussetzungen:** Windows x64. Das Installationsprogramm (`…-windows-x64-setup.exe`) kümmert sich um Microsoft Edge WebView2; die portable `…-windows-x64.exe` setzt ein bereits installiertes WebView2 voraus.
- **Firewall:** Wenn Windows fragt, lass KaraokeLink in **privaten** Netzwerken zu und stelle das WLAN des PCs auf „Privat“. Die App nutzt UDP 40100 (Steuerung), 40101 (Erkennung), 40102 (Android-Audio), TCP 40103 (Kopplung des Web-Mikrofons) und UDP 5353 (mDNS). Das Audio des Web-Mikrofons läuft per WebRTC über zufällige UDP-Ports.
- Schalter **Audio empfangen**: beim Öffnen der App standardmäßig an. Schalte ihn aus, um Lautsprecher und Netzwerk freizugeben (er bleibt aus, bis du ihn wieder einschaltest).
- **Ausgabelautsprecher:** Alle Kanäle des Mischpults laufen über diesen Lautsprecher (wird gespeichert). Klicke nach dem Anschließen eines USB-Lautsprechers auf **Geräte aktualisieren**. Er muss Audio mit 48 kHz unterstützen. Du kannst ihn während des Empfangs wechseln; der Ton kann dabei kurz aussetzen.
- **8-Kanal-Mischpult:** Jede Kanalkarte zeigt Art (Mikrofon oder Musik & Instrumente), Quelle (Android oder Browser), IP-Adresse, Pegelanzeige, Puffer, einen Lautstärkeregler für 0–200% und eine Stummschalttaste.
- Die **Gesamtlautstärke** regelt den gesamten Mix. Schalte **Gesamter Ton** aus, um alle Kanäle am PC auf einmal stummzuschalten, ohne jemanden zu trennen; nach einem Neustart der App ist der Ton immer wieder an.
- **Alle Mikros stumm (0.8)** schaltet für eine Pause oder eine Ansage alle Mikrofone auf einmal stumm, während die Musik weiterläuft; dieselbe Schaltfläche schaltet sie alle wieder ein. Auf dem PC erreichst du die Desktop-Einstellungen (Niedrige Latenz, gespeicherte Geräte) über das Zahnrad in der Kopfzeile; die Karte **Per QR verbinden** enthält den QR-Code, das eingebaute WLAN und die IP-Adressen.
- **Audioübertragung (0.8.3):** in den Desktop-Einstellungen (PC) bzw. im Tab „Einstellungen“ (Android). **Auto** (Standard) sendet unkomprimierten Ton und stellt ein Handy, dessen Ton immer wieder aussetzt, auf komprimiertes Opus um; **Geringste Latenz** komprimiert nie; **WLAN sparen** komprimiert alle Handys ab 0.8.3 (etwa ein Sechstel der Daten, halb so viele Pakete, ~7 ms mehr Verzögerung) für ein überlastetes oder weit entferntes WLAN. **Musikqualität bei Kompression** (Standard / Hoch) legt die Bitrate komprimierter Musik fest. Ältere Handys und das Web-Mikrofon senden immer unkomprimiert. Komprimierte Kanäle zeigen **Opus**. Ab 0.8.7 (Handy und Hauptgerät) trägt jedes komprimierte Paket zusätzlich das vorherige mit, sodass ein einzelnes verlorenes Paket nichts kostet; komprimierte Musik fordert verlorene Pakete erneut an; und **Auto** stellt ein Handy erst um, wenn sein Ton eine Weile immer wieder aussetzt (3 der letzten 6 Fünf-Sekunden-Fenster).
- **Musik:** Der PC hat keinen eingebauten Player. Spiele Musik in einer beliebigen App oder im Browser auf dem PC ab (Windows mischt sie hinzu) oder sende sie von einem Handy als Musik & Instrumente.
- **Fensterschaltflächen:** **–** minimiert in die Taskleiste, **In den Infobereich ausblenden** blendet das Fenster aus, während der Empfang weiterläuft (zum erneuten Öffnen auf das Symbol im Infobereich klicken), **□** maximiert, **×** beendet die App und fragt vorher nach, wenn Sender verbunden sind oder eine Aufnahme läuft.
- **Nur eine Instanz:** Wenn du KaraokeLink erneut öffnest, wird das vorhandene Fenster in den Vordergrund geholt (auch aus dem Infobereich), statt eine zweite Kopie zu starten.
- **Updates in der App:** Die installierte Version sucht selbst nach neuen Versionen (oder klicke unter Info & Hilfe auf **Nach Updates suchen**); klicke auf **Aktualisieren**, um herunterzuladen, zu installieren und neu zu starten. Der Audioempfang hält kurz an, und die Sender verbinden sich von selbst wieder. Die portable `…-windows-x64.exe` zeigt stattdessen einen Link zur Downloadseite. Die erste Version mit Updates in der App muss einmal manuell installiert werden.
- Kein Router, oder er ist weit weg vom Raum? Schalte auf der Karte **Per QR verbinden** das **Eingebaute WLAN** ein, dann erstellt der PC sein eigenes WLAN (den mobilen Hotspot von Windows, wenn der PC Internet hat, sonst Wi-Fi Direct). Der PC braucht keine Mikrofonberechtigung, weil er nur Audio empfängt.

Weitere Details (Englisch): [desktop/README.md](desktop/README.md)

</details>

<details>
<summary><b>Bis zu 8 Kanäle und warum diese Grenze</b></summary>

Ein Hauptgerät (Android-Handy oder PC) nimmt bis zu **8 Kanäle** gleichzeitig an. Mikrofone, Sender für Musik & Instrumente und Web-Mikrofone teilen sich diese 8 Plätze. Das Hauptgerät zeigt an, wie viele verbunden sind (zum Beispiel **3/8**). Der neunte Sender erhält die Meldung, dass das Hauptgerät voll ist. Jeder Sender verbindet sich und stoppt unabhängig von den anderen.

Warum 8: Jeder Kanal sendet pro Sekunde 200 Pakete zu je 504 Byte (jeweils 5 ms Mono-Audio mit 48 kHz). Das sind etwa 0,8 Mbps Audio bzw. etwa 1 Mbps im WLAN mit Headern, und zwar ununterbrochen. Acht Kanäle ergeben somit etwa 8 Mbps gleichmäßigen, verzögerungsempfindlichen Datenverkehr. Bei mehr Kanälen kommt es in einem typischen Heim-WLAN eher zu Knacksern und Verzögerungen. Bleib bei vielen Sendern nah am Router, nutze nach Möglichkeit 5 GHz und meide ausgelastete Gastnetzwerke.

</details>

<details>
<summary><b>Kanaleinstellungen, Latenz und Namen</b></summary>

Tippe im Mixer des Hauptgeräts (Android oder PC) auf die Einstellungsschaltfläche eines Kanals, um die **Kanaleinstellungen** zu öffnen.
- **Name:** Sender übermitteln ihren Namen automatisch (deinen eigenen änderst du in der Android-App oder im Web-Mikrofon). Das Hauptgerät kann einen Kanal umbenennen, bis zu 32 Zeichen.
- **Bass / Höhen:** ±12 dB auf jedem Kanal.
- **Hall:** ein gemeinsamer Hall; jeder Kanal wählt, wie viel er hineinschickt, 0–100%.
- **Echo (0.8):** ein gemeinsames Karaoke-Echo, das die Stimme alle 200 ms wiederholt und ausklingen lässt, ohne sie zu verzögern; jeder Kanal wählt, wie viel er hineinschickt, 0–100%. Wie Lautstärke, Bass/Höhen und Hall wird es mit dem Handy und dem Web-Mikrofon geteilt (Hauptgerät ab 0.8).
- **Klang-Voreinstellungen (0.8):** Mikrofonkanäle: Natürlich, Warm, Hell, Raum, Saal und Karaoke stellen Bass, Höhen, Hall und Echo mit einem Tippen ein; **Als Mein Klang speichern** behält deine eigene Einstellung auf diesem Gerät. Ab 0.8.1 zeigen Handys und das Web-Mikrofon dieselben Voreinstellungen in ihren eigenen Kanalreglern.
- **Bei Stimmen leiser (0.8):** nur Musikkanäle, standardmäßig aus: Die Musik wird um 10 dB leiser, während jemand ins Mikrofon singt oder spricht, und kommt etwa eine Sekunde später zurück; der Kanal zeigt währenddessen **Leiser**.
- **Moderationsmikrofon (Talk-over, 0.8.8):** Mikrofonkanäle, Tab „Helfer“, standardmäßig aus: Solange über das Mikrofon der Moderation gesprochen wird, wird jeder Musikkanal um 18 dB leiser und kommt etwa 2 Sekunden nach dem Ende zurück; die Musik zeigt **Leiser** und das Mikrofon **Moderation**. Wird pro Gerät gespeichert.
- Die Einstellungen sind auf drei Tabs verteilt: **Klang** (Klangfarbe, Hall, Echo, Tonart, Voreinstellungen), **Helfer** (Pop- & Windfilter, Feedback-Unterdrückung, automatischer Pegel, Gesang entfernen, Bei Stimmen leiser) und **Gerät** (Name, Puffer, Latenz, Trennen/Sperren, Zurücksetzen, Vergessen).
- **Gesang entfernen:** nur Stereo-Musikkanäle. Reduziert den Gesang in der Mitte des Songs und erhält den Bass; funktioniert bei Songs mit mittig abgemischtem Gesang.
- **Pop- & Windfilter · Feedback-Unterdrückung · Automatischer Pegel:** nur Mikrofonkanäle. Dämpft Plopplaute bei p/b, erkennt Rückkopplungspfeifen, wenn ein Mikrofon nahe am Lautsprecher ist, senkt gezielt nur diese Frequenz ab (ohne zusätzliche Verzögerung) und gleicht den Pegel leiser und lauter Sänger an (Aus / Leicht / Mittel). Standardmäßig an.
- **Tonart:** nur Musikkanäle. Verschiebt die Tonart um ±6 Halbtöne nach oben oder unten, ohne das Tempo zu ändern; dieser Kanal erhält etwa 20–35 ms zusätzliche Verzögerung (Mikrofonkanäle sind nicht betroffen).
- **Latenz messen:** nur Mikrofonkanäle. Tippe auf **Latenz messen**; danach hast du 5 Sekunden, um das Handy in die Nähe des Lautsprechers zu halten (Abbrechen ist möglich). Das Hauptgerät spielt über etwa 10 Sekunden 8 Test-Sweeps ab (der Kanal ist währenddessen stumm, und der Sender umgeht kurz sein eigenes Gate und seine Effekte) und zeigt die tatsächliche Umlaufverzögerung in ms: Lautsprecher, Luft, Mikrofon und WLAN. Gelingt die Messung nicht, wird der Grund angezeigt, z. B. zu leise oder zu viele Störgeräusche.
- **Gespeicherte Geräte:** Das Hauptgerät merkt sich Name, Lautstärke, Bass/Höhen, Hall und Gesangsentfernung für bis zu 64 Sender und stellt sie bei der nächsten Verbindung wieder her (die Stummschaltung wird nicht gespeichert). Mit **Kanal zurücksetzen** kehrst du zu den Standardwerten zurück, mit **Dieses Gerät vergessen** löschst du die gespeicherten Daten.

</details>

<details>
<summary><b>Aufnahme</b></summary>

Tippe am Hauptgerät neben der Gesamtlautstärke auf **Aufnehmen**, um alles, was zum Lautsprecher geht (Mikrofone, Musik und Effekte), als M4A-Datei zu speichern. Während der Aufnahme sind ein roter Punkt und die verstrichene Zeit zu sehen; tippe zum Speichern auf **Stopp**.

- **PC:** `Music\KaraokeLink`, mit einer Schaltfläche „Ordner öffnen“
- **Android 10+:** der Ordner Music/KaraokeLink
- **Android 9:** der eigene Ordner der App (wird beim Deinstallieren der App entfernt)
- Wenn der Speicher fast voll ist, stoppt die Aufnahme; die Datei wird gespeichert und bleibt abspielbar.

</details>

<details>
<summary><b>Bildschirm aus und Hintergrundbetrieb (Android)</b></summary>

- **Sender:** Nach dem Verbinden kannst du den Bildschirm ausschalten oder die App wechseln. Eine Benachrichtigung zeigt an, dass Audio gesendet wird. **Mikro stumm** / **Musik stumm** pausiert den Ton, die Verbindung bleibt bestehen (erneut tippen, um fortzufahren). Um das Senden zu beenden, tippe in der App auf **Trennen** oder in der Benachrichtigung auf **Mikro stoppen** / **Musik stoppen**.
- **Hauptgerät:** Ein Hintergrunddienst hält Mixer, Verbindungen und den App-Hotspot aktiv, auch bei ausgeschaltetem Bildschirm oder wenn eine andere App geöffnet ist. Beende ihn mit **Hauptgerät stoppen** in der App (mit Bestätigung) oder in der Benachrichtigung.
- Weder das Hauptgerät noch die Sender starten nach einem Neustart oder nachdem Android die App geschlossen hat von selbst.

</details>

<details>
<summary><b>Hotspot des Hauptgeräts und WLAN-QR-Code (Android)</b></summary>

Kein gemeinsames WLAN? Lass das Hauptgerät eines erstellen: Tab **Verbinden** → **WLAN des Hauptgeräts erstellen**, dann die angeforderte Berechtigung erlauben (Geräte in der Nähe auf Android 13+, Standort auf älteren Android-Versionen). Der Bildschirm zeigt WLAN-Name, Passwort und einen QR-Code zum Beitreten.

Öffne auf jedem Sender die WLAN-Einstellungen, tippe auf die Schaltfläche zum Scannen eines QR-Codes, scanne den Code und bestätige. Bleib, falls gefragt, auch ohne Internet verbunden. Kehre dann zu KaraokeLink zurück und wähle das Hauptgerät. Der Code wird auf dem Handy erzeugt; die App braucht keine Kameraberechtigung.

- Dieser Hotspot teilt kein Internet, und manche Handys trennen ihr aktuelles WLAN.
- Für Internetfreigabe oder 5 GHz nutze stattdessen **System-Hotspot öffnen**.
- Manche Handy-Hotspots lassen weniger als 8 Geräte zu.
- Der Hotspot endet, wenn das Hauptgerät stoppt.

</details>

<details>
<summary><b>Modus für niedrige Latenz (Android und PC)</b></summary>

**Niedrige Latenz** ist auf einem Android-Hauptgerät standardmäßig an (im Tab **Mischpult**). Der Modus senkt den anfänglichen Empfangspuffer jedes Kanals von 30 auf 15 ms. Bei instabilem Netzwerk wächst der Puffer weiterhin von selbst. Diese Zahlen sind Puffergrößen, nicht die gesamte Verzögerung vom Mund bis zum Lautsprecher.

Das PC-Hauptgerät hat unter **Desktop-Einstellungen** die Option **Niedrige Latenz** (standardmäßig an) für den kürzesten PC-Puffer. Schalte sie aus (stabiler Modus), wenn der Ton knackt.

Wenn Stimmen knacken oder aussetzen, schalte den Modus aus. Um die Verzögerung zu vergleichen, setze **Zusätzliche Mikro-Verzögerung** am Android-Hauptgerät auf 0 oder nutze **Latenz messen** in den Kanaleinstellungen. Siehe [Latenztests (Englisch)](docs/LATENCY.md).

</details>

<details>
<summary><b>Hinweise zu Ton und Netzwerk, Einschränkungen</b></summary>

- Auf einem Mikrofon-Sender: Regler für **Lautstärke, Bass, Höhen und Hall** des eigenen Kanals am Hauptgerät sowie die Mikrofon-Stummschaltung (mit dem Hauptgerät geteilt). Das Noise Gate (standardmäßig aus) befindet sich in **Mikrofon und Geräte**, wo du vor dem Verbinden auch das eingebaute, kabelgebundene oder USB-Mikrofon wählst.
- Auf einem Android-Hauptgerät: Im Tab **Einstellungen** wählst du einen kabelgebundenen/USB- oder Bluetooth-Ausgang; dort findest du auch erweiterte Einstellungen und Verbindungsinfos. Wähle außerdem in der Medienausgabe von Android den passenden Lautsprecher.
- Für Live-Gesang nutze einen kabelgebundenen oder USB-Lautsprecher. **Bluetooth verursacht Verzögerung**, die vom Gerät abhängt und sich nicht beseitigen lässt; **Zusätzliche Mikro-Verzögerung** kann Verzögerung nur hinzufügen.
- Das Hauptgerät gleicht Netzwerkstörungen aus (Neuordnung von Paketen, adaptiver Puffer, kurze Fehlerverschleierung, Korrektur der Taktdrift), doch ein überlastetes WLAN kann trotzdem Aussetzer verursachen.
- RTT- und Warteschlangenwerte in den erweiterten Einstellungen sind Netzwerkinformationen, keine Verzögerung vom Mund bis zum Lautsprecher.
- Mikrofone senden 48 kHz Mono; Musik & Instrumente sendet 48 kHz Stereo (Mono an ein Hauptgerät mit 0.5.0).
- **Audio von Android-Sendern ist im LAN verschlüsselt**, seit 0.9.1 (ein neuer Schlüssel für jede Verbindung, XChaCha20-Poly1305); ein Kanal von einer älteren App zeigt auf dem Hauptgerät „Unverschlüsselt“. Das Audio des Web-Mikrofons wird von WebRTC verschlüsselt (DTLS).
- Gast-WLANs, AP-/Client-Isolation und VPNs können die Erkennung oder das Audio verhindern.

</details>

<details>
<summary><b>Datenschutz</b></summary>

- Kein Konto, keine Anmeldung und keine eigene Datenbank.
- Audio wird nur in deinem lokalen Netzwerk übertragen, von den Sendern zum Hauptgerät.
- Musik & Instrumente nutzt nur das Audio; der Bildschirm wird nie aufgenommen oder gesendet.
- Das Internet wird genutzt, um die Seite des Web-Mikrofons zu laden (gehostet auf GitHub Pages), und bei iPhone/Safari für eine verschlüsselte Kopplung über ntfy.sh, die einige Sekunden dauert.
- Die PC-App empfängt nur Audio und fragt nicht nach einer Mikrofonberechtigung.
- Die Kamera wird nur zum Scannen eines Verbindungs-QR-Codes genutzt. Die App fragt nach der Kameraberechtigung, wenn du zum ersten Mal auf Scannen tippst; Codes werden auf dem Handy gelesen, und Bilder werden nie gespeichert oder gesendet.

</details>

<details>
<summary><b>Sprachen</b></summary>

Die Android-App, die PC-App und das Web-Mikrofon gibt es in 14 Sprachen: Thailändisch, Englisch, vereinfachtes Chinesisch, Vietnamesisch, Indonesisch, Russisch, Japanisch, Koreanisch, Spanisch, Portugiesisch (Brasilien), Französisch, Deutsch, Hindi und Arabisch (von rechts nach links). Versionsverlauf und Release Notes gibt es in den ersten 5; andere Sprachen zeigen Englisch.

- **Android:** folgt der Sprache des Handys (Englisch, falls nicht unterstützt). Wähle **Sprache** auf dem Startbildschirm oder nutze die App-Spracheinstellungen ab Android 13.
- **PC:** Wähle die Sprache oben im Fenster (Systemsprache oder eine der 14 Sprachen); sie wird gespeichert.
- **Web-Mikrofon:** folgt der Browsersprache; ändere sie über die Auswahl oben auf der Seite.

</details>

<details>
<summary><b>Info, Anleitung und Versionsverlauf in den Apps</b></summary>

- **Android:** auf dem Startbildschirm: **Anleitung**, **Versionsverlauf** und **Über KaraokeLink** (Versionsnummer und Links).
- **PC:** die Schaltfläche **Info & Hilfe** oben im Fenster, mit den Tabs Info, Anleitung und Versionsverlauf.
- **Web-Mikrofon:** Links zu Info, Anleitung und Versionsverlauf unten auf der Seite.

Alle drei lesen den Versionsverlauf aus [CHANGELOG.md](CHANGELOG.md) und zeigen ihn in der App-Sprache an.

</details>

<details>
<summary><b>Installieren und aktualisieren</b></summary>

- Herunterladen von [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest): `KaraokeLink-<version>.apk`, `KaraokeLink-<version>-windows-x64-setup.exe`, `KaraokeLink-<version>-windows-x64.exe` und `SHA256SUMS.txt` zum Prüfen der Dateien.
- Die APK ist ein Release-Build, signiert mit einem dauerhaften Schlüssel. Ältere Vorschau-Builds nutzten andere Schlüssel; deinstalliere die App daher einmalig. Danach aktualisieren sich neue Versionen direkt.
- Aktualisiere das Hauptgerät und alle Sender auf dieselbe Version. Sender mit 0.5 brauchen ein Hauptgerät mit 0.5; beim Senden von Musik an ein Hauptgerät mit 0.4 erscheint ein Hinweis, das Hauptgerät zu aktualisieren.
- Seit 0.5.0 hat die Android-App keinen Musikplayer, keine YouTube-Suche, keinen Vollbildmodus und keine Touch-Sperre mehr. Sende Musik über einen Sender für Musik & Instrumente oder spiele sie in einer App auf dem PC ab.

</details>

<details>
<summary><b>Entwickler unterstützen</b></summary>

KaraokeLink ist kostenlos und Open Source. Wenn es dir hilft, kannst du die Entwicklung hier unterstützen.

- 💵 **USDT · BEP20 (BNB Smart Chain):** `0x8993da4718C78DCF237c219A8EF5EC8cBc48Bd38`
- 💵 **USDT · TRC20 (Tron):** `TNZcck1BLEaGZZi5wCrKqzuv3snpYbmRVK`

> ⚠️ Sende nur USDT im angegebenen Netzwerk. Token, die über ein anderes Netzwerk gesendet werden, und andere Coins gehen verloren und können nicht wiederhergestellt werden.

</details>

<details>
<summary><b>Für Entwickler</b></summary>

Der Opus-Codec (libopus v1.5.2) ist ein Git-Submodul: Klone mit `git clone --recurse-submodules` oder führe in einem bestehenden Klon `git submodule update --init` aus, bevor du die Android- oder PC-App baust.

**Android** (`app/`, Kotlin + Jetpack Compose + Oboe): JDK 17 oder 21 (Gradle 8.11 läuft nicht unter JDK 25), Android SDK 35, NDK 27.0.12077973 und CMake 3.22.1. Setze `JAVA_HOME` und `ANDROID_HOME` und führe dann aus:

```powershell
.\gradlew.bat :app:assembleDebug :app:lintDebug :app:testDebugUnitTest
```

Die Debug-APK liegt unter `app/build/outputs/apk/debug/app-debug.apk`.

**Windows-PC** (`desktop/`, Tauri 2 + React/shadcn): Rust stable (MSVC), Visual Studio C++ Build Tools mit dem Windows SDK, WebView2 und Node.js LTS.

```powershell
cd desktop
npm ci
npm run dev           # Entwicklungs-Build
npm test              # Protokoll- und native Audiotests (Rust)
npm run test:ui       # TypeScript-Prüfung und UI-Tests (Vitest)
npm run test:browser  # UI bauen und im Browser testen
npm run build         # React-UI bauen, dann EXE + NSIS-Installer
```

Build aus dem Stammverzeichnis des Repositorys: `powershell -File scripts/build.ps1` (Android-Debug-APK und die PC-App; mit `-Target Android` oder `-Target Desktop` nur eines davon).

**Web-Mikrofon** (`web-mic/`, React/shadcn + Vite): Node 24 oder neuer.

```powershell
cd web-mic
npm ci
npm test              # Unit-Tests
npm run test:browser  # Browsertests
npm run build         # Seite nach dist/ bauen
```

**Releases:** Jeder Push auf `main` legt eine gemeinsame Versionsnummer fest, baut und testet Android und Windows parallel und erstellt, wenn alles besteht, ein einziges GitHub Release mit der signierten APK, beiden EXE-Dateien, `SHA256SUMS.txt` und Release Notes in 5 Sprachen aus dem Abschnitt `[Unreleased]` von [CHANGELOG.md](CHANGELOG.md). Pull Requests werden nur gebaut und getestet. Das Web-Mikrofon wird mit einem eigenen Workflow auf GitHub Pages bereitgestellt.

Dokumentation: [Mixer-Spezifikation (Englisch)](docs/MIXER.md) · [Architektur (Englisch)](docs/ARCHITECTURE.md) · [LAN-Protokoll (Englisch)](docs/PROTOCOL.md) · [Gerätetests (Englisch)](docs/TESTING.md) · [Release-Prozess (Englisch)](docs/RELEASING.md) · [Latenztests (Englisch)](docs/LATENCY.md) · [Benutzerhandbuch (Thailändisch)](docs/USER_GUIDE.md) · [PC-App (Englisch)](desktop/README.md) · [Web-Mikrofon (Englisch)](web-mic/README.md)

</details>
