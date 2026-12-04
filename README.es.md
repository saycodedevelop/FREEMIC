# KaraokeLink

🌐 [English](README.md) · [ไทย](README.th.md) · [简体中文](README.zh-CN.md) · [Tiếng Việt](README.vi.md) · [Bahasa Indonesia](README.id.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · **[Español](README.es.md)** · [Português (Brasil)](README.pt-BR.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [हिन्दी](README.hi.md) · [العربية](README.ar.md)

[![Build](https://github.com/saycodedevelop/FREEMIC/actions/workflows/android.yml/badge.svg)](https://github.com/saycodedevelop/FREEMIC/actions/workflows/android.yml)
[![Release](https://img.shields.io/github/v/release/saycodedevelop/FREEMIC)](https://github.com/saycodedevelop/FREEMIC/releases/latest)

Un mezclador de karaoke inalámbrico hecho con teléfonos, para una fiesta en casa.
Un teléfono Android o un PC con Windows es el **dispositivo principal**: está conectado al altavoz y mezcla hasta **8 canales**.
Los demás teléfonos son **emisores**: cada uno envía su **Micrófono** o la **Música e instrumentos** de las apps del teléfono por la misma red Wi-Fi.
Sin cuenta y sin servidor propio: el audio se queda en tu red local.

Desarrollado por **saycode development** · 💵 [Apoyar al desarrollador](docs/SUPPORT.md)

Licencia [MIT](LICENSE) · [Política de firma de código](CODE_SIGNING_POLICY.md) · [Política de privacidad](docs/PRIVACY.md#es) · [Condiciones de uso](docs/TERMS.md#es) · Si Windows muestra "Windows protected your PC", elige **More info → Run anyway** (los archivos aún no están firmados con certificado; esto está en trámite)

**[Descargar la última versión](https://github.com/saycodedevelop/FREEMIC/releases/latest)** · [Historial de versiones](CHANGELOG.md)

| Para usar en | Descargar / abrir |
|---|---|
| 📱 Teléfono Android 9+ (dispositivo principal y emisores; enviar música requiere Android 10+) | `KaraokeLink-<version>.apk` desde [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest) |
| 💻 PC con Windows x64 (dispositivo principal) | Instalador `…-windows-x64-setup.exe` o versión portátil `…-windows-x64.exe` desde [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest) |
| 🎤 Micrófono web para iPhone o Android (sin instalar nada, funciona con un PC como dispositivo principal) | [saycodedevelop.github.io/FREEMIC](https://saycodedevelop.github.io/FREEMIC/) · ábrelo escaneando el código QR de la app de PC |

## Capturas de pantalla

<table><tr>
<td><img src="docs/screenshots/android-start-en.png" width="185" alt="Pantalla de inicio: elige Dispositivo principal o Emisor"></td>
<td><img src="docs/screenshots/android-mixer-en.png" width="185" alt="Mezclador del dispositivo principal Android"></td>
<td><img src="docs/screenshots/android-mic-en.png" width="185" alt="Emisor de micrófono conectado"></td>
<td><img src="docs/screenshots/android-music-en.png" width="185" alt="Emisor de Música e instrumentos"></td>
</tr></table>

<table><tr>
<td><img src="docs/screenshots/pc-mixer-en.png" width="560" alt="Mezclador del PC como dispositivo principal"></td>
<td><img src="docs/screenshots/web-mic-en.png" width="185" alt="Micrófono web"></td>
</tr></table>

App de Android, app de PC y micrófono web renderizados con datos de ejemplo (interfaz en inglés) · [Guía del usuario (en tailandés)](docs/USER_GUIDE.md)

## Primeros pasos

**1. Teléfono Android como dispositivo principal + teléfonos Android como emisores**

1. Instala el mismo APK en todos los teléfonos y conéctalos a la misma red Wi-Fi (¿no hay Wi-Fi? el dispositivo principal puede crear una en su pestaña **Conectar**).
2. En el teléfono conectado al altavoz, toca **Usar como dispositivo principal** y deja la app abierta. Cada emisor que se conecta obtiene su propia tira de canal en la pestaña **Mezclador**.
3. En el teléfono de cada cantante, toca **Usar como emisor** → **Enviar micrófono**, permite el micrófono y las notificaciones, elige el dispositivo principal y espera a que aparezca **Micrófono listo**.
4. En un teléfono que reproduce música (Android 10+), toca **Usar como emisor** → **Enviar música e instrumentos**, elige el dispositivo principal, toca **Iniciar ahora** cuando Android pida compartir la pantalla y luego reproduce música en cualquier app.

**2. PC con Windows como dispositivo principal + emisores Android y micrófonos web**

1. Instala y abre KaraokeLink en el PC. Empieza a recibir por sí solo. Cuando el Firewall de Windows lo pida, permítelo en redes privadas y luego elige el **Altavoz de salida**.
2. Teléfonos Android con la app: toca **Usar como emisor**, elige **Micrófono** o **Música e instrumentos** y selecciona **KaraokeLink PC**.
3. Teléfonos sin la app (iPhone o Android): escanea el código QR de la tarjeta **Escanea para conectar** en el PC para abrir el micrófono web.
4. Reproduce música en el PC desde cualquier app o navegador (YouTube, Spotify, etc.) y Windows la mezcla con la salida del mezclador, o envíala desde un teléfono como **Música e instrumentos**.

**3. Micrófono web en iPhone o Android (requiere un PC como dispositivo principal)**

1. Conecta el teléfono a la misma red Wi-Fi que el PC y escanea el código QR del PC (Cámara en iPhone, Chrome en Android).
2. Toca **Iniciar micrófono** y permite el micrófono (en Chrome para Android, permite también el acceso a la red local).
3. Mantén la página abierta y en primer plano mientras cantas.

En Android aparece una guía de 3 pasos la primera vez. Puedes omitirla o volver a abrirla cuando quieras con el botón **?** de la parte superior.

---

_Toca un tema de abajo para desplegarlo._

<details>
<summary><b>Dispositivo principal, emisores y canales</b></summary>

- El **dispositivo principal** está conectado al altavoz (un teléfono Android o un PC con Windows). Recibe a todos los emisores y los mezcla por el altavoz. No tiene reproductor de música integrado.
- Un **emisor** envía un canal al dispositivo principal: **Micrófono** (el APK o el micrófono web) o **Música e instrumentos** (el APK en Android 10+).
- Cada canal del mezclador muestra su tipo (micrófono o música), la dirección IP, un medidor de nivel y el búfer aproximado (≈ ms). Ajusta su volumen de 0 a 200% y toca **Silenciar** para callarlo sin desconectarlo. Un emisor nuevo en un canal empieza al 100% y sin silenciar.
- El **Volumen general**, encima de los canales, ajusta toda la mezcla.
- Todo el sonido se procesa en el dispositivo principal. El volumen, los graves/agudos, la reverberación y el silencio de cada canal son un único ajuste compartido, que se puede cambiar en el dispositivo principal y en el propio teléfono que hace de micrófono (cualquiera de los dos mueve al otro; decide el dispositivo principal). Los teléfonos siempre envían el micrófono sin procesar.

</details>

<details>
<summary><b>Buscar el dispositivo principal y conectarse por IP</b></summary>

Los emisores encuentran automáticamente los dispositivos principales Android y PC en la misma red Wi-Fi (mDNS, broadcast UDP y, si todavía nadie responde, un breve barrido unicast de la subred Wi-Fi local). La lista muestra el fabricante, el modelo y la dirección IP de cada dispositivo. Encontrar un PC de esta forma puede tardar unos segundos.

Si el dispositivo principal no aparece:

1. Comprueba que el dispositivo principal esté en marcha y que todos los dispositivos estén en la misma red Wi-Fi; luego toca **Buscar de nuevo**.
2. En un dispositivo principal Android, consulta la IP en la pestaña **Conectar** (o debajo del estado, arriba). En el PC, mira en **Conectar por IP**.
3. En el emisor, abre **Conectar por IP** y escribe esa dirección.

Las redes Wi-Fi de invitados, el aislamiento de AP/clientes, algunos puntos de acceso de teléfonos y las VPN pueden impedir que los dispositivos se comuniquen entre sí.

- **Escanear código QR (Android):** en el emisor, toca **Escanear código QR** y escanea el QR de la pestaña **Conectar** del dispositivo principal Android o el QR del micrófono web en la app de PC para conectarte al instante, incluso cuando la red bloquea la detección automática.

</details>

<details>
<summary><b>Música e instrumentos (Android 10+)</b></summary>

Un emisor de **Música e instrumentos** envía lo que reproducen otras apps del teléfono (una app de música, de piano, de batería, etc.) al dispositivo principal en su propio canal.

- Android pide compartir o grabar la pantalla **en cada conexión**. Toca **Iniciar ahora**. Solo se usa el audio; la pantalla nunca se graba.
- Algunas apps (a menudo de streaming y con DRM) bloquean la captura de audio y quedan en silencio. La app te avisa cuando no llega sonido durante un rato; prueba con otra app.
- Las llamadas telefónicas nunca se capturan. **Silenciar este teléfono al enviar** (activado por defecto) pone a 0 el volumen multimedia del emisor mientras envía; en los teléfonos que también silencian el audio capturado, la app restaura el volumen y sugiere usar auriculares.
- La música se envía en **estéreo** (usa unas dos veces más Wi-Fi que un micrófono); un dispositivo principal 0.5.0 la recibe en mono.
- El dispositivo principal debe usar KaraokeLink 0.5 o posterior. Con un dispositivo principal 0.4, la app te pide actualizarlo cuando se agota el tiempo del intento de conexión.
- Android 9 no puede enviar música (el botón aparece desactivado con una explicación), pero sí puede ser dispositivo principal o emisor de micrófono.
- Si detienes el uso compartido desde la notificación del sistema, la música se detiene. Vuelve a elegir el dispositivo principal para continuar.

</details>

<details>
<summary><b>Micrófono web (iPhone y Android)</b></summary>

El micrófono web es la página [saycodedevelop.github.io/FREEMIC](https://saycodedevelop.github.io/FREEMIC/). Es un emisor de **Micrófono** que funciona **solo con un PC con Windows como dispositivo principal** (no con un dispositivo principal Android). Ábrelo escaneando el código QR de la app de PC; el código lleva la dirección LAN del PC y una clave de un solo uso. La página tiene botones para iniciar, silenciar y detener, controles deslizantes de volumen, graves, agudos y reverberación para su canal (sincronizados con el PC), un medidor de nivel, una sección de **Diagnóstico** y 14 idiomas.

- **Android (Chrome):** la página se conecta directamente al PC en la LAN y lee la voz directamente del micrófono para reducir el retraso. La primera vez, Chrome pide acceso a la **Red local** (Local Network); permítelo junto con el micrófono.
- **iPhone (Safari):** Safari no deja que las páginas web accedan directamente a un PC en la LAN, así que el emparejamiento pasa por el relé público [ntfy.sh](https://ntfy.sh). Los mensajes de emparejamiento están cifrados de extremo a extremo (AES-256-GCM) con la clave del código QR, por lo que el relé solo ve datos ilegibles. Tanto el teléfono como el PC necesitan internet durante esos pocos segundos.
- **Ambos** usan internet solo para cargar la página y emparejarse. El audio va directamente del teléfono al PC por la LAN (WebRTC cifrado), sin servidores STUN/TURN.
- ntfy.sh limita el uso anónimo por dirección IP pública (actualmente unos 250 mensajes al día). Cada emparejamiento de iPhone usa 3 mensajes, así que un hogar con una sola conexión a internet puede emparejar iPhones unas 80 veces al día. El emparejamiento directo en Android no consume esta cuota.
- Mantén la página abierta y en primer plano mientras cantas. Bloquear la pantalla o cambiar de app puede hacer que el navegador detenga el micrófono. Mientras está activa, la página pide al navegador que mantenga la pantalla encendida.
- Cada vez que la recepción se reinicia en el PC, el código QR cambia. Si el PC se acaba de reiniciar, vuelve a escanearlo.

</details>

<details>
<summary><b>PC con Windows como dispositivo principal</b></summary>

- **Requisitos:** Windows x64. El instalador (`…-windows-x64-setup.exe`) se encarga de Microsoft Edge WebView2; la versión portátil `…-windows-x64.exe` necesita que WebView2 ya esté instalado.
- **Firewall:** cuando Windows lo pida, permite KaraokeLink en redes **privadas** y configura el Wi-Fi del PC como red privada. La app usa UDP 40100 (control), 40101 (detección), 40102 (audio de Android), TCP 40103 (emparejamiento del micrófono web) y UDP 5353 (mDNS). El audio del micrófono web usa WebRTC sobre puertos UDP aleatorios.
- Interruptor **Recibir audio**: activado por defecto al abrir la app. Desactívalo para liberar el altavoz y la red (se queda desactivado hasta que lo vuelvas a activar).
- **Altavoz de salida:** todos los canales del mezclador suenan por este altavoz (se recuerda). Pulsa **Actualizar dispositivos** después de conectar un altavoz USB. Debe admitir audio a 48 kHz. Puedes cambiarlo mientras recibes; el sonido puede pausarse un momento.
- **Mezclador de 8 canales:** la tarjeta de cada canal muestra su tipo (Micrófono o Música e instrumentos), su origen (Android o Navegador), la dirección IP, el medidor de nivel, el búfer, un control de volumen de 0–200% y un botón de silencio.
- El **Volumen general** ajusta toda la mezcla. Desactiva **Todo el sonido** para silenciar a la vez todos los canales en el PC sin desconectar a nadie; el sonido siempre vuelve a estar activado al reiniciar la app.
- **Silenciar micrófonos (0.8)** silencia todos los micrófonos a la vez durante una pausa o un anuncio mientras la música sigue sonando; el mismo botón los vuelve a activar todos. En el PC, Ajustes del escritorio (modo de baja latencia, dispositivos recordados) es el botón del engranaje en la cabecera; la tarjeta **Escanea para conectar** contiene el QR, el Wi-Fi integrado y las direcciones IP.
- **Transporte de audio (0.8.3):** en Ajustes del escritorio (PC) o en la pestaña Ajustes (Android). **Automático** (predeterminado) envía el sonido sin comprimir y pasa a Opus comprimido un teléfono cuyo sonido se corta una y otra vez; **Mínima latencia** nunca comprime; **Ahorrar Wi-Fi** comprime todos los teléfonos 0.8.3+ (alrededor de una sexta parte de los datos, la mitad de paquetes, ~7 ms más de retraso) para un Wi-Fi saturado o lejano. **Calidad de la música** Estándar / Alta fija la tasa de bits de la música comprimida. Los teléfonos más antiguos y el micrófono web siempre envían sin comprimir. Los canales comprimidos muestran **Opus**. Desde la 0.8.7 (teléfono y dispositivo principal), cada paquete comprimido lleva también el anterior, así que perder un solo paquete no cuesta nada; la música comprimida vuelve a pedir los paquetes perdidos; y **Automático** cambia un teléfono solo cuando su sonido lleva un rato cortándose (3 de las últimas 6 ventanas de cinco segundos).
- **Música:** el PC no tiene reproductor integrado. Reproduce música en cualquier app o navegador del PC (Windows la mezcla) o envíala desde un teléfono como Música e instrumentos.
- **Botones de la ventana:** **–** minimiza a la barra de tareas, **Ocultar en la bandeja** oculta la ventana mientras la recepción sigue funcionando (haz clic en el icono de la bandeja para volver a abrirla), **□** maximiza, **×** sale, y pregunta antes si hay emisores conectados o una grabación en curso.
- **Instancia única:** abrir KaraokeLink otra vez trae al frente la ventana existente (incluso desde la bandeja) en lugar de iniciar una segunda copia.
- **Actualizaciones desde la app:** la versión instalada busca nuevas versiones por sí sola (o pulsa **Buscar actualizaciones** en Acerca de y ayuda); pulsa **Actualizar** para descargar, instalar y reiniciar. La recepción de audio se detiene un momento y los emisores se reconectan solos. La versión portátil `…-windows-x64.exe` muestra en su lugar un enlace a la página de descarga. La primera versión con actualizaciones desde la app hay que instalarla manualmente una vez.
- ¿No hay router o está lejos de la sala? Activa **Wi-Fi integrado** en la tarjeta **Escanea para conectar** y el PC crea su propia red Wi-Fi (la Zona con cobertura inalámbrica móvil de Windows si el PC tiene internet; si no, Wi-Fi Direct). El PC no necesita permiso de micrófono porque solo recibe audio.

Más detalles (en inglés): [desktop/README.md](desktop/README.md)

</details>

<details>
<summary><b>Hasta 8 canales, y por qué el límite</b></summary>

Un dispositivo principal (teléfono Android o PC) admite hasta **8 canales** a la vez. Los micrófonos, los emisores de Música e instrumentos y los micrófonos web comparten estos 8 lugares. El dispositivo principal muestra cuántos hay conectados (por ejemplo, **3/8**). Al noveno emisor se le avisa de que el dispositivo principal está lleno. Cada emisor se conecta y se detiene por su cuenta.

Por qué 8: cada canal envía 200 paquetes de 504 bytes por segundo (5 ms de audio mono a 48 kHz cada uno). Eso son unos 0.8 Mbps de audio, o alrededor de 1 Mbps en Wi-Fi con las cabeceras, enviados de forma continua. Por tanto, ocho canales suponen unos 8 Mbps de tráfico constante y sensible al retraso. Por encima de eso, es más probable que un Wi-Fi doméstico típico produzca chasquidos y retrasos. Con muchos emisores, quédate cerca del router, usa 5 GHz si puedes y evita las redes de invitados con mucho tráfico.

</details>

<details>
<summary><b>Ajustes del canal, latencia y nombres</b></summary>

Toca el botón de ajustes de un canal en el mezclador del dispositivo principal (Android o PC) para abrir **Ajustes del canal**.
- **Nombre:** los emisores envían su nombre automáticamente (cambia el tuyo en la app de Android o en el micrófono web). El dispositivo principal puede renombrar un canal, hasta 32 caracteres.
- **Graves / Agudos:** ±12 dB en todos los canales.
- **Reverberación:** una reverberación compartida; cada canal elige cuánto envía, 0–100%.
- **Eco (0.8):** un eco de karaoke compartido que repite la voz cada 200 ms y se va desvaneciendo, sin retrasarla; cada canal elige cuánto envía, 0–100%. Igual que el volumen, los graves/agudos y la reverberación, se comparte con el teléfono y el micrófono web (dispositivo principal 0.8 o posterior).
- **Ajustes de sonido (0.8):** canales de micrófono: Natural, Cálido, Brillante, Sala, Auditorio y Karaoke ajustan graves, agudos, reverberación y eco con un toque; **Guardar como Mi sonido** guarda el tuyo en ese dispositivo. Desde la 0.8.1, los teléfonos y el micrófono web muestran los mismos ajustes en sus propios controles de canal.
- **Bajar bajo las voces (0.8):** solo canales de música, desactivado por defecto: la música baja 10 dB mientras alguien canta o habla por un micrófono y vuelve aproximadamente un segundo después; mientras tanto, el canal muestra **Bajada**.
- **Micrófono del presentador (talk-over, 0.8.8):** canales de micrófono, pestaña Ayudas, desactivado por defecto: mientras el presentador habla por su micrófono, todos los canales de música bajan 18 dB y vuelven unos 2 segundos después de que deje de hablar; la música muestra **Bajada** y el micrófono **Presentador**. Se recuerda por dispositivo.
- Los ajustes se agrupan en tres pestañas: **Sonido** (ecualización, reverberación, eco, tono, ajustes de sonido), **Ayudas** (filtro antipop y viento, supresión de acoples, nivel automático, quitar voz, bajar bajo las voces) y **Dispositivo** (nombre, búfer, latencia, desconectar/vetar, restablecer, olvidar).
- **Quitar voz:** solo canales de música estéreo. Reduce la voz del centro de la canción y conserva los graves; funciona con canciones cuya voz está centrada.
- **Filtro antipop y viento · Supresión de acoples · Nivel automático:** solo canales de micrófono. Suaviza los golpes de p/b, detecta el acople cuando un micrófono está cerca del altavoz y recorta solo esa frecuencia (sin añadir retraso), y acerca el nivel de los cantantes suaves y fuertes (No / Suave / Medio). Activados por defecto.
- **Tono:** solo canales de música. Sube o baja el tono ±6 semitonos sin cambiar el tempo; ese canal tiene unos 20–35 ms de retraso adicional (los canales de micrófono no se ven afectados).
- **Medir latencia:** solo canales de micrófono. Toca **Medir latencia** y tendrás 5 segundos para acercar el teléfono al altavoz (se puede cancelar). El dispositivo principal reproduce 8 barridos de prueba durante unos 10 segundos (mientras tanto el canal se silencia y el emisor omite brevemente su propia puerta de ruido y sus efectos) y muestra el retraso real de ida y vuelta en ms: altavoz, aire, micrófono y Wi-Fi. Si no puede medir, dice por qué, p. ej., sonido demasiado bajo o demasiado ruido.
- **Dispositivos recordados:** el dispositivo principal recuerda el nombre, el volumen, los graves/agudos, la reverberación y la eliminación de voz de hasta 64 emisores y los restaura en la siguiente conexión (el silencio no se recuerda). Usa **Restablecer canal** para volver a los valores predeterminados u **Olvidar este dispositivo** para borrar lo recordado.

</details>

<details>
<summary><b>Grabación</b></summary>

Toca **Grabar**, junto al volumen general del dispositivo principal, para guardar todo lo que sale por el altavoz (micrófonos, música y efectos) como archivo M4A. Mientras se graba aparecen un punto rojo y el tiempo transcurrido; toca **Detener** para guardar.

- **PC:** `Music\KaraokeLink`, con un botón Abrir carpeta
- **Android 10+:** la carpeta Music/KaraokeLink
- **Android 9:** la carpeta propia de la app (se borra al desinstalar la app)
- Cuando el almacenamiento está casi lleno, la grabación se detiene y el archivo se guarda y se puede reproducir.

</details>

<details>
<summary><b>Pantalla apagada y segundo plano (Android)</b></summary>

- **Emisores:** una vez conectados, puedes apagar la pantalla o cambiar de app. Una notificación indica que se está enviando audio. **Silenciar micro** / **Silenciar música** pausa el sonido sin desconectarse (toca de nuevo para reanudar). Para dejar de enviar, toca **Desconectar** en la app o **Detener micro** / **Detener música** en la notificación.
- **Dispositivo principal:** un servicio en segundo plano mantiene activos el mezclador, las conexiones y el punto de acceso de la app con la pantalla apagada o con otra app abierta. Detenlo con **Detener dispositivo principal** en la app (con confirmación) o en la notificación.
- Ni el dispositivo principal ni los emisores se inician solos después de reiniciar el teléfono o de que Android cierre la app.

</details>

<details>
<summary><b>Punto de acceso del dispositivo principal y código QR de Wi-Fi (Android)</b></summary>

¿No hay una red Wi-Fi compartida? Deja que el dispositivo principal cree una: pestaña **Conectar** → **Crear Wi-Fi del dispositivo principal** y concede el permiso solicitado (Dispositivos cercanos en Android 13+, o Ubicación en versiones anteriores de Android). La pantalla muestra el nombre de la red Wi-Fi, la contraseña y un código QR para unirse.

En cada emisor, abre los ajustes de Wi-Fi, toca el botón para escanear QR, escanea el código y confirma. Si te lo pregunta, mantente conectado sin internet. Luego vuelve a KaraokeLink y elige el dispositivo principal. El código se genera en el teléfono; la app no necesita permiso de cámara.

- Este punto de acceso no comparte internet, y algunos teléfonos se desconectan de su red Wi-Fi actual.
- Para compartir internet o usar 5 GHz, usa **Abrir ajustes de punto de acceso** en su lugar.
- Algunos puntos de acceso de teléfonos admiten menos de 8 dispositivos.
- El punto de acceso se detiene cuando se detiene el dispositivo principal.

</details>

<details>
<summary><b>Modo de baja latencia (Android y PC)</b></summary>

El **Modo de baja latencia** de un dispositivo principal Android está activado por defecto (en la pestaña **Mezclador**). Reduce el búfer de recepción inicial de cada canal de 30 a 15 ms. El búfer sigue creciendo solo cuando la red es inestable. Estas cifras son tamaños de búfer, no el retraso total de la boca al altavoz.

El PC como dispositivo principal tiene **Modo de baja latencia** en **Ajustes del escritorio** (activado por defecto) para el búfer más corto del PC. Desactívalo (modo estable) si se oyen chasquidos.

Si las voces tienen chasquidos o se cortan, desactiva el modo. Para comparar el retraso, pon **Retraso añadido al micro** en 0 en el dispositivo principal Android, o usa **Medir latencia** en Ajustes del canal. Consulta [Pruebas de latencia (en inglés)](docs/LATENCY.md).

</details>

<details>
<summary><b>Notas sobre sonido y red, limitaciones</b></summary>

- En un emisor de micrófono: controles de **Volumen, Graves, Agudos y Reverberación** para su propio canal en el dispositivo principal, y el botón para silenciar el micrófono (compartido con el dispositivo principal). La puerta de ruido (desactivada por defecto) está en **Ajustes de micrófono y dispositivo**, donde también eliges el micrófono integrado, con cable o USB antes de conectarte.
- En un dispositivo principal Android: la pestaña **Ajustes** permite elegir una salida con cable/USB o Bluetooth y contiene los ajustes avanzados y la información de conexión. Elige también el altavoz correspondiente en la salida multimedia de Android.
- Para cantar en vivo, usa un altavoz con cable o USB. **El Bluetooth añade un retraso** que depende del dispositivo y no se puede eliminar; **Retraso añadido al micro** solo puede añadir retraso.
- El dispositivo principal suaviza los tropiezos de la red (reordenación de paquetes, búfer adaptativo, ocultación breve de pérdidas, corrección de la deriva del reloj), pero un Wi-Fi saturado aún puede causar cortes.
- Los valores de RTT y de cola de los ajustes avanzados son información de red, no el retraso de la boca al altavoz.
- Los micrófonos son mono a 48 kHz; Música e instrumentos es estéreo a 48 kHz (mono hacia un dispositivo principal 0.5.0).
- **El audio de los emisores Android está cifrado** en la LAN desde la 0.9.1 (una clave nueva en cada conexión, XChaCha20-Poly1305); un canal de una app antigua muestra «Sin cifrar» en el dispositivo principal. El audio del micrófono web lo cifra WebRTC (DTLS).
- Las redes Wi-Fi de invitados, el aislamiento de AP/clientes y las VPN pueden impedir la detección o el audio.

</details>

<details>
<summary><b>Privacidad</b></summary>

- Sin cuenta, sin inicio de sesión y sin base de datos propia.
- El audio viaja solo por tu red local, de los emisores al dispositivo principal.
- Música e instrumentos usa solo el audio; la pantalla nunca se graba ni se envía.
- Internet se usa para cargar la página del micrófono web (alojada en GitHub Pages) y, en iPhone/Safari, para unos segundos de emparejamiento cifrado a través de ntfy.sh.
- La app de PC solo recibe audio y no pide permiso de micrófono.
- La cámara solo se usa para escanear un código QR de conexión. La app pide permiso de cámara la primera vez que tocas Escanear; los códigos se leen en el teléfono y las imágenes nunca se guardan ni se envían.

</details>

<details>
<summary><b>Idiomas</b></summary>

La app de Android, la app de PC y el micrófono web están disponibles en 14 idiomas: tailandés, inglés, chino simplificado, vietnamita, indonesio, ruso, japonés, coreano, español, portugués (Brasil), francés, alemán, hindi y árabe (de derecha a izquierda). El historial de versiones y las notas de la versión están en los 5 primeros; los demás idiomas los muestran en inglés.

- **Android:** sigue el idioma del teléfono (inglés si no es compatible). Elige **Idioma** en la pantalla de inicio o usa los ajustes de idioma por app de Android 13+.
- **PC:** elige el idioma en la parte superior de la ventana (Idioma del sistema o uno de los 14 idiomas); se recuerda.
- **Micrófono web:** sigue el idioma del navegador; cámbialo con el selector de la parte superior de la página.

</details>

<details>
<summary><b>Acerca de, Manual de usuario e Historial de versiones en las apps</b></summary>

- **Android:** en la pantalla de inicio: **Manual de usuario**, **Historial de versiones** y **Acerca de KaraokeLink** (número de versión y enlaces).
- **PC:** el botón **Acerca de y ayuda** en la parte superior de la ventana, con las pestañas Acerca de, Manual de usuario e Historial de versiones.
- **Micrófono web:** enlaces Acerca de, Manual de usuario e Historial de versiones al final de la página.

Las tres leen el historial de versiones de [CHANGELOG.md](CHANGELOG.md) y lo muestran en el idioma de la app.

</details>

<details>
<summary><b>Instalar y actualizar</b></summary>

- Descarga desde [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest): `KaraokeLink-<version>.apk`, `KaraokeLink-<version>-windows-x64-setup.exe`, `KaraokeLink-<version>-windows-x64.exe` y `SHA256SUMS.txt` para verificar los archivos.
- El APK es una compilación de lanzamiento firmada con una clave permanente. Las antiguas compilaciones preliminares usaban otras claves, así que desinstala una vez; a partir de ahí, las nuevas versiones se actualizan encima.
- Actualiza el dispositivo principal y todos los emisores a la misma versión. Los emisores 0.5 necesitan un dispositivo principal 0.5; al enviar música a un dispositivo principal 0.4 aparece un mensaje para actualizarlo.
- Desde la 0.5.0, la app de Android ya no tiene el reproductor de música, la búsqueda de YouTube, la pantalla completa ni el bloqueo táctil. Envía música desde un emisor de Música e instrumentos o reprodúcela en una app del PC.

</details>

<details>
<summary><b>Apoyar al desarrollador</b></summary>

KaraokeLink es gratuito y de código abierto. Si te resulta útil, puedes apoyar su desarrollo aquí.

- 💵 **USDT · BEP20 (BNB Smart Chain):** `0x8993da4718C78DCF237c219A8EF5EC8cBc48Bd38`
- 💵 **USDT · TRC20 (Tron):** `TNZcck1BLEaGZZi5wCrKqzuv3snpYbmRVK`

> ⚠️ Envía solo USDT en la red indicada. Los tokens enviados por otra red o cualquier otra moneda se pierden y no se pueden recuperar.

</details>

<details>
<summary><b>Para desarrolladores</b></summary>

El códec Opus (libopus v1.5.2) es un submódulo de git: clona con `git clone --recurse-submodules` o ejecuta `git submodule update --init` en un clon existente antes de compilar la app de Android o de PC.

**Android** (`app/`, Kotlin + Jetpack Compose + Oboe): JDK 17 o 21 (Gradle 8.11 no funciona con JDK 25), Android SDK 35, NDK 27.0.12077973 y CMake 3.22.1. Define `JAVA_HOME` y `ANDROID_HOME` y luego ejecuta:

```powershell
.\gradlew.bat :app:assembleDebug :app:lintDebug :app:testDebugUnitTest
```

El APK de depuración queda en `app/build/outputs/apk/debug/app-debug.apk`.

**PC con Windows** (`desktop/`, Tauri 2 + React/shadcn): Rust stable (MSVC), Visual Studio C++ Build Tools con el Windows SDK, WebView2 y Node.js LTS.

```powershell
cd desktop
npm ci
npm run dev           # compilación de desarrollo
npm test              # pruebas del protocolo y del audio nativo (Rust)
npm run test:ui       # comprobación de TypeScript y pruebas de la interfaz (Vitest)
npm run test:browser  # compila la interfaz y la prueba en un navegador
npm run build         # compila la interfaz React y luego el EXE + instalador NSIS
```

Compilar desde la raíz del repositorio: `powershell -File scripts/build.ps1` (APK de depuración de Android y la app de PC; pasa `-Target Android` o `-Target Desktop` para compilar solo uno de ellos).

**Micrófono web** (`web-mic/`, React/shadcn + Vite): Node 24 o posterior.

```powershell
cd web-mic
npm ci
npm test              # pruebas unitarias
npm run test:browser  # pruebas en el navegador
npm run build         # compila la página en dist/
```

**Publicación:** cada push a `main` elige un único número de versión compartido, compila y prueba Android y Windows en paralelo y, cuando todo pasa, crea una sola GitHub Release con el APK firmado, los dos archivos EXE, `SHA256SUMS.txt` y notas de la versión en 5 idiomas a partir de la sección `[Unreleased]` de [CHANGELOG.md](CHANGELOG.md). Los pull requests solo compilan y prueban. El micrófono web se despliega en GitHub Pages con su propio workflow.

Documentación: [Contrato del mezclador (en inglés)](docs/MIXER.md) · [Arquitectura (en inglés)](docs/ARCHITECTURE.md) · [Protocolo LAN (en inglés)](docs/PROTOCOL.md) · [Pruebas en dispositivos (en inglés)](docs/TESTING.md) · [Publicación de versiones (en inglés)](docs/RELEASING.md) · [Pruebas de latencia (en inglés)](docs/LATENCY.md) · [Guía del usuario (en tailandés)](docs/USER_GUIDE.md) · [App de PC (en inglés)](desktop/README.md) · [Micrófono web (en inglés)](web-mic/README.md)

</details>
