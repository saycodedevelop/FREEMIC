# KaraokeLink

🌐 [English](README.md) · [ไทย](README.th.md) · [简体中文](README.zh-CN.md) · [Tiếng Việt](README.vi.md) · [Bahasa Indonesia](README.id.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · **[Português (Brasil)](README.pt-BR.md)** · [Français](README.fr.md) · [Deutsch](README.de.md) · [हिन्दी](README.hi.md) · [العربية](README.ar.md)

[![Build](https://github.com/saycodedevelop/FREEMIC/actions/workflows/android.yml/badge.svg)](https://github.com/saycodedevelop/FREEMIC/actions/workflows/android.yml)
[![Release](https://img.shields.io/github/v/release/saycodedevelop/FREEMIC)](https://github.com/saycodedevelop/FREEMIC/releases/latest)

Um mixer de karaokê sem fio feito de celulares, para festas em casa.
Um celular Android ou PC com Windows é o **dispositivo principal**: ele fica ligado à caixa de som e mixa até **8 canais**.
Os outros celulares são **transmissores**: cada um envia pelo mesmo Wi-Fi o seu **Microfone** ou a **Música e instrumentos** dos apps do celular.
Sem conta e sem servidor próprio: o áudio fica na sua rede local.

Desenvolvido por **saycode development** · 💵 [Apoiar o desenvolvedor](docs/SUPPORT.md)

Licença [MIT](LICENSE) · [Política de assinatura de código](CODE_SIGNING_POLICY.md) · [Política de privacidade](docs/PRIVACY.md#pt-BR) · [Termos de uso](docs/TERMS.md#pt-BR) · Se o Windows mostrar "Windows protected your PC", escolha **More info → Run anyway** (os arquivos ainda não têm assinatura com certificado; isso está em andamento)

**[Baixe a versão mais recente](https://github.com/saycodedevelop/FREEMIC/releases/latest)** · [Histórico de versões](CHANGELOG.md)

| Usar em | Baixar / abrir |
|---|---|
| 📱 Celular Android 9+ (dispositivo principal e transmissores; enviar música requer Android 10+) | `KaraokeLink-<version>.apk` em [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest) |
| 💻 PC Windows x64 (dispositivo principal) | Instalador `…-windows-x64-setup.exe` ou versão portátil `…-windows-x64.exe` em [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest) |
| 🎤 Microfone web para iPhone ou Android (sem instalar nada, funciona com um PC como dispositivo principal) | [saycodedevelop.github.io/FREEMIC](https://saycodedevelop.github.io/FREEMIC/) · abra escaneando o QR code no app para PC |

## Capturas de tela

<table><tr>
<td><img src="docs/screenshots/android-start-en.png" width="185" alt="Tela inicial: escolha Dispositivo principal ou Transmissor"></td>
<td><img src="docs/screenshots/android-mixer-en.png" width="185" alt="Mixer do dispositivo principal Android"></td>
<td><img src="docs/screenshots/android-mic-en.png" width="185" alt="Transmissor de microfone conectado"></td>
<td><img src="docs/screenshots/android-music-en.png" width="185" alt="Transmissor de Música e instrumentos"></td>
</tr></table>

<table><tr>
<td><img src="docs/screenshots/pc-mixer-en.png" width="560" alt="Mixer do dispositivo principal no PC"></td>
<td><img src="docs/screenshots/web-mic-en.png" width="185" alt="Microfone web"></td>
</tr></table>

App Android, app para PC e microfone web renderizados com dados de exemplo (as capturas mostram a interface em inglês) · [Guia do usuário (em tailandês)](docs/USER_GUIDE.md)

## Primeiros passos

**1. Celular Android como dispositivo principal + celulares Android como transmissores**

1. Instale o mesmo APK em todos os celulares e conecte todos ao mesmo Wi-Fi (sem Wi-Fi? o dispositivo principal pode criar um na aba **Conectar**).
2. No celular ligado à caixa de som, toque em **Usar como dispositivo principal** e deixe o app aberto. Cada transmissor que se conecta ganha seu próprio canal na aba **Mixer**.
3. No celular de cada cantor, toque em **Usar como transmissor** → **Enviar microfone**, permita o microfone e as notificações, escolha o dispositivo principal e espere aparecer **Microfone pronto**.
4. Em um celular que toca música (Android 10+), toque em **Usar como transmissor** → **Enviar música e instrumentos**, escolha o dispositivo principal, toque em **Começar agora** quando o Android pedir para compartilhar a tela e toque música em qualquer app.

**2. PC com Windows como dispositivo principal + transmissores Android e microfones web**

1. Instale e abra o KaraokeLink no PC. Ele começa a receber sozinho. Quando o Firewall do Windows perguntar, permita em redes privadas e escolha o **Alto-falante de saída**.
2. Celulares Android com o app: toque em **Usar como transmissor**, escolha **Microfone** ou **Música e instrumentos** e selecione **KaraokeLink PC**.
3. Celulares sem o app (iPhone ou Android): escaneie o QR code do cartão **Escaneie para conectar** no PC para abrir o microfone web.
4. Toque música no PC em qualquer app ou navegador (YouTube, Spotify etc.) e o Windows mistura com a saída do mixer, ou envie de um celular como **Música e instrumentos**.

**3. Microfone web no iPhone ou Android (requer um PC como dispositivo principal)**

1. Conecte o celular ao mesmo Wi-Fi do PC e escaneie o QR code do PC (Câmera no iPhone, Chrome no Android).
2. Toque em **Iniciar microfone** e permita o microfone (no Chrome do Android, permita também o acesso à Rede local).
3. Mantenha a página aberta e em primeiro plano enquanto canta.

No Android, um guia de 3 passos aparece na primeira vez. Pule, ou abra de novo quando quiser pelo botão **?** no topo.

---

_Toque em um tópico abaixo para expandi-lo._

<details>
<summary><b>Dispositivo principal, transmissores e canais</b></summary>

- O **dispositivo principal** fica ligado à caixa de som (um celular Android ou um PC com Windows). Ele recebe todos os transmissores e os mixa na caixa de som. Não tem player de música integrado.
- Um **transmissor** envia um canal ao dispositivo principal: **Microfone** (o APK ou o microfone web) ou **Música e instrumentos** (o APK no Android 10+).
- Cada canal do mixer mostra o tipo (microfone ou música), o endereço IP, um medidor de nível e o buffer aproximado (≈ ms). Ajuste o volume de 0 a 200% e toque em **Silenciar** para calar o canal sem desconectar. Um transmissor novo que ocupa um canal começa em 100% e com som.
- O **Volume geral**, acima dos canais, ajusta a mixagem inteira.
- Todo o som é processado no dispositivo principal. O volume, os graves/agudos, o reverb e o silenciamento de cada canal são uma configuração compartilhada, ajustável no dispositivo principal e no próprio celular do microfone (um lado acompanha o outro; o dispositivo principal decide). Os celulares sempre enviam o microfone sem processamento.

</details>

<details>
<summary><b>Encontrar o dispositivo principal e conectar por IP</b></summary>

Os transmissores encontram automaticamente os dispositivos principais Android e PC no mesmo Wi-Fi (mDNS, broadcast UDP e, se ninguém responder ainda, uma breve varredura unicast da sub-rede Wi-Fi local). A lista mostra o fabricante, o modelo e o endereço IP de cada aparelho. Encontrar um PC desse jeito pode levar alguns segundos.

Se o dispositivo principal não aparecer:

1. Verifique se o dispositivo principal está em execução e se todos os aparelhos estão no mesmo Wi-Fi, depois toque em **Buscar novamente**.
2. Em um dispositivo principal Android, veja o IP na aba **Conectar** (ou abaixo do status, no topo). No PC, veja em **Conectar por IP**.
3. No transmissor, abra **Conectar por IP** e digite esse endereço.

Wi-Fi de visitantes, isolamento de AP/cliente, alguns hotspots de celular e VPNs podem impedir que os aparelhos se comuniquem.

- **Escanear QR code (Android):** no transmissor, toque em **Escanear QR code** e escaneie o QR da aba **Conectar** do dispositivo principal Android ou o QR do microfone web no app para PC para conectar na hora, mesmo quando a rede bloqueia a descoberta automática.

</details>

<details>
<summary><b>Música e instrumentos (Android 10+)</b></summary>

Um transmissor de **Música e instrumentos** envia o que outros apps do celular estão tocando (um app de música, de piano, de bateria etc.) ao dispositivo principal, em um canal próprio.

- O Android pede para compartilhar ou gravar a tela **a cada conexão**. Toque em **Começar agora**. Só o áudio é usado; a tela nunca é gravada.
- Alguns apps (geralmente de streaming e com DRM) bloqueiam a captura de áudio e ficam em silêncio. O app avisa quando nenhum som chega por um tempo; tente outro app.
- Chamadas telefônicas nunca são capturadas. **Silenciar este celular ao enviar** (ligado por padrão) coloca o volume de mídia do transmissor em 0 durante o envio; em celulares que também silenciam o áudio capturado, o app restaura o volume e sugere fones de ouvido.
- A música é enviada em **estéreo** (cerca do dobro do uso de Wi-Fi de um microfone); um dispositivo principal 0.5.0 recebe em mono.
- O dispositivo principal precisa usar o KaraokeLink 0.5 ou mais recente. Com um dispositivo principal 0.4, o app pede para atualizar o dispositivo principal depois que a tentativa de conexão expira.
- O Android 9 não envia música (o botão fica desativado, com uma explicação), mas ainda pode ser dispositivo principal ou transmissor de microfone.
- Parar o compartilhamento pela notificação do sistema interrompe a música. Escolha o dispositivo principal de novo para continuar.

</details>

<details>
<summary><b>Microfone web (iPhone e Android)</b></summary>

O microfone web é a página [saycodedevelop.github.io/FREEMIC](https://saycodedevelop.github.io/FREEMIC/). Ele é um transmissor de **Microfone** que funciona **só com um PC com Windows como dispositivo principal** (não com um dispositivo principal Android). Abra escaneando o QR code no app para PC; o código traz o endereço LAN do PC e uma chave de uso único. A página tem botões de iniciar, silenciar e parar, controles de volume, graves, agudos e reverb do seu canal (sincronizados com o PC), um medidor de nível, uma seção **Diagnóstico** e 14 idiomas.

- **Android (Chrome):** a página se conecta direto ao PC na LAN e lê a voz diretamente do microfone, com menos atraso. Na primeira vez, o Chrome pede acesso à **Rede local**; permita junto com o microfone.
- **iPhone (Safari):** o Safari não deixa páginas web acessarem diretamente um PC na LAN, então o pareamento passa pelo relay público [ntfy.sh](https://ntfy.sh). As mensagens de pareamento têm criptografia de ponta a ponta (AES-256-GCM) com a chave do QR code, então o relay só vê dados ilegíveis. O celular e o PC precisam de internet durante esses poucos segundos.
- **Nos dois casos**, a internet só é usada para carregar a página e parear. O áudio vai direto do celular ao PC pela LAN (WebRTC criptografado), sem servidores STUN/TURN.
- O ntfy.sh limita o uso anônimo por endereço IP público (hoje cerca de 250 mensagens por dia). Cada pareamento de iPhone usa 3 mensagens, então uma casa com uma só conexão de internet pode parear iPhones cerca de 80 vezes por dia. O pareamento direto no Android não usa essa cota.
- Mantenha a página aberta e em primeiro plano enquanto canta. Bloquear a tela ou trocar de app pode fazer o navegador parar o microfone. Enquanto está ativa, a página pede ao navegador para manter a tela ligada.
- Sempre que a recepção reinicia no PC, o QR code muda. Se o PC acabou de ser reiniciado, escaneie de novo.

</details>

<details>
<summary><b>PC com Windows como dispositivo principal</b></summary>

- **Requisitos:** Windows x64. O instalador (`…-windows-x64-setup.exe`) cuida do Microsoft Edge WebView2; o portátil `…-windows-x64.exe` precisa que o WebView2 já esteja instalado.
- **Firewall:** quando o Windows perguntar, permita o KaraokeLink em redes **Privadas** e defina o Wi-Fi do PC como rede privada. O app usa UDP 40100 (controle), 40101 (descoberta), 40102 (áudio do Android), TCP 40103 (pareamento do microfone web) e UDP 5353 (mDNS). O áudio do microfone web usa WebRTC em portas UDP aleatórias.
- Chave **Receber áudio**: ligada por padrão quando o app abre. Desligue para liberar o alto-falante e a rede (ela fica desligada até você ligá-la de novo).
- **Alto-falante de saída:** todos os canais do mixer tocam nesse alto-falante (a escolha fica salva). Clique em **Atualizar dispositivos** depois de conectar uma caixa de som USB. Ele precisa suportar áudio de 48 kHz. Dá para trocar durante a recepção; o som pode pausar por um instante.
- **Mixer de 8 canais:** o cartão de cada canal mostra o tipo (Microfone ou Música e instrumentos), a origem (Android ou Navegador), o endereço IP, o medidor de nível, o buffer, um controle de volume de 0–200% e um botão de silenciar.
- O **Volume geral** ajusta a mixagem inteira. Desligue **Todo o som** para silenciar de uma vez todos os canais no PC sem desconectar ninguém; o som sempre volta ligado quando o app reinicia.
- **Silenciar microfones (0.8)** silencia todos os microfones de uma vez para uma pausa ou um anúncio enquanto a música continua tocando; o mesmo botão ativa todos de novo. No PC, as Configurações do PC (modo de baixa latência, dispositivos lembrados) ficam no botão de engrenagem do cabeçalho; o cartão **Escaneie para conectar** reúne o QR, o Wi-Fi integrado e os endereços IP.
- **Transporte de áudio (0.8.3):** nas Configurações do PC ou na aba Configurações (Android). **Automático** (padrão) envia o som sem compressão e passa para Opus comprimido o celular cujo som falha com frequência; **Menor latência** nunca comprime; **Economizar Wi-Fi** comprime todos os celulares 0.8.3+ (cerca de um sexto dos dados, metade dos pacotes, ~7 ms a mais de atraso), para um Wi-Fi lotado ou distante. **Qualidade da música** Padrão / Alta define a taxa de bits da música comprimida. Celulares antigos e o microfone web sempre enviam sem compressão. Canais comprimidos mostram **Opus**. A partir da 0.8.7 (celular e dispositivo principal), cada pacote comprimido também leva o anterior, então perder um único pacote não custa nada; a música comprimida pede de novo os pacotes perdidos; e o **Automático** só muda o modo de um celular depois que o som dele falha por um tempo (3 das últimas 6 janelas de cinco segundos).
- **Música:** o PC não tem player integrado. Toque música em qualquer app ou navegador no PC (o Windows mistura o som) ou envie de um celular como Música e instrumentos.
- **Botões da janela:** **–** minimiza para a barra de tarefas, **Ocultar na bandeja** esconde a janela e a recepção continua (clique no ícone da bandeja para reabrir), **□** maximiza, **×** sai, perguntando antes se houver transmissores conectados ou uma gravação em andamento.
- **Instância única:** abrir o KaraokeLink de novo traz a janela existente para a frente (mesmo a partir da bandeja), em vez de iniciar uma segunda cópia.
- **Atualizações no app:** a versão instalada procura novas versões sozinha (ou clique em **Procurar atualizações** em Sobre e ajuda); clique em **Atualizar** para baixar, instalar e reiniciar. A recepção de áudio para por um instante e os transmissores se reconectam sozinhos. O portátil `…-windows-x64.exe` mostra um link para a página de download. A primeira versão com atualizações no app precisa ser instalada manualmente uma vez.
- Sem roteador, ou ele está longe da sala? Ative o **Wi-Fi integrado** no cartão **Escaneie para conectar** e o PC cria a própria rede Wi-Fi (o Hotspot Móvel do Windows quando o PC tem internet; senão, Wi-Fi Direct). O PC não precisa de permissão de microfone porque só recebe áudio.

Mais detalhes (em inglês): [desktop/README.md](desktop/README.md)

</details>

<details>
<summary><b>Até 8 canais, e por que esse limite</b></summary>

Um dispositivo principal (celular Android ou PC) recebe até **8 canais** ao mesmo tempo. Microfones, transmissores de Música e instrumentos e microfones web dividem esses 8 lugares. O dispositivo principal mostra quantos estão conectados (por exemplo, **3/8**). O nono transmissor é avisado de que o dispositivo principal está cheio. Cada transmissor se conecta e para por conta própria.

Por que 8: cada canal envia 200 pacotes de 504 bytes por segundo (cada um com 5 ms de áudio mono de 48 kHz). Isso dá cerca de 0,8 Mbps de áudio, ou cerca de 1 Mbps no Wi-Fi com os cabeçalhos, enviados sem parar. Oito canais são, portanto, cerca de 8 Mbps de tráfego constante e sensível a atraso. Acima disso, um Wi-Fi doméstico comum tende mais a estalar e atrasar. Com muitos transmissores, fique perto do roteador, use 5 GHz se puder e evite redes de visitantes lotadas.

</details>

<details>
<summary><b>Configurações do canal, latência e nomes</b></summary>

Toque no botão de configurações de um canal no mixer do dispositivo principal (Android ou PC) para abrir **Configurações do canal**.
- **Nome:** os transmissores enviam o nome automaticamente (mude o seu no app Android ou no microfone web). O dispositivo principal pode renomear um canal, com até 32 caracteres.
- **Graves / Agudos:** ±12 dB em todos os canais.
- **Reverb:** um reverb compartilhado; cada canal escolhe quanto envia para ele, 0–100%.
- **Eco (0.8):** um eco de karaokê compartilhado, que repete a voz a cada 200 ms e vai sumindo, sem atrasá-la; cada canal escolhe quanto envia, 0–100%. Assim como volume, graves/agudos e reverb, ele é compartilhado com o celular e o microfone web (dispositivo principal 0.8 ou mais recente).
- **Predefinições de som (0.8):** canais de microfone: Natural, Quente, Brilhante, Sala, Auditório e Karaokê definem graves, agudos, reverb e eco com um toque; **Salvar como Meu som** guarda o seu ajuste nesse dispositivo. A partir da 0.8.1, celulares e o microfone web mostram as mesmas predefinições nos controles do próprio canal.
- **Abaixar sob as vozes (0.8):** só canais de música, desligado por padrão: a música abaixa 10 dB enquanto alguém canta ou fala no microfone e volta cerca de um segundo depois; enquanto isso, o canal mostra **Abaixada**.
- **Microfone do apresentador (talk-over, 0.8.8):** canais de microfone, aba Assistentes, desligado por padrão: enquanto o microfone do apresentador fala, todos os canais de música abaixam 18 dB e voltam cerca de 2 segundos depois que ele para; a música mostra **Abaixada** e o microfone, **Apresentador**. Lembrado por dispositivo.
- As configurações ficam em três abas: **Som** (timbre, reverb, eco, tom, predefinições), **Assistentes** (filtro anti-pop e vento, supressão de microfonia, nível automático, remoção de voz, abaixar sob as vozes) e **Dispositivo** (nome, buffer, latência, desconectar/banir, redefinir, esquecer).
- **Remover voz:** só canais de música estéreo. Reduz a voz no centro da música e mantém os graves; funciona com músicas em que a voz está centralizada.
- **Filtro anti-pop e vento · Supressão de microfonia · Nível automático:** só canais de microfone. Suaviza os estouros de p/b, detecta a microfonia quando um microfone está perto da caixa de som e corta só essa frequência (sem atraso extra), e aproxima o nível de quem canta baixo e de quem canta alto (Desligado / Leve / Médio). Ligados por padrão.
- **Tom:** só canais de música. Sobe ou desce o tom em ±6 semitons sem mudar o andamento; esse canal ganha cerca de 20–35 ms de atraso extra (os canais de microfone não são afetados).
- **Medir latência:** só canais de microfone. Toque em **Medir latência** e você terá 5 segundos para segurar o celular perto da caixa de som (dá para cancelar). O dispositivo principal toca 8 varreduras de teste em cerca de 10 segundos (enquanto isso, o canal fica sem som e o transmissor desliga por um momento o próprio gate e os efeitos) e mostra o atraso real de ida e volta em ms: caixa de som, ar, microfone e Wi-Fi. Se não conseguir medir, diz o motivo, por exemplo som baixo demais ou ruído demais.
- **Dispositivos lembrados:** o dispositivo principal lembra nome, volume, graves/agudos, reverb e remoção de voz de até 64 transmissores e os restaura na próxima conexão (o silenciamento não é lembrado). Use **Redefinir canal** para voltar ao padrão ou **Esquecer este dispositivo** para apagar o que foi lembrado.

</details>

<details>
<summary><b>Gravação</b></summary>

Toque em **Gravar**, ao lado do volume geral do dispositivo principal, para salvar tudo o que vai para a caixa de som (microfones, música e efeitos) como um arquivo M4A. Um ponto vermelho e o tempo decorrido aparecem durante a gravação; toque em **Parar** para salvar.

- **PC:** `Music\KaraokeLink`, com um botão Abrir pasta
- **Android 10+:** a pasta Music/KaraokeLink
- **Android 9:** a pasta do próprio app (removida quando o app é desinstalado)
- Quando o armazenamento está quase cheio, a gravação para e o arquivo é salvo e continua reproduzível.

</details>

<details>
<summary><b>Tela desligada e segundo plano (Android)</b></summary>

- **Transmissores:** depois de conectar, você pode desligar a tela ou trocar de app. Uma notificação mostra que o áudio está sendo enviado. **Silenciar mic** / **Silenciar música** pausa o som sem desconectar (toque de novo para retomar). Para parar de enviar, toque em **Desconectar** no app ou em **Parar mic** / **Parar música** na notificação.
- **Dispositivo principal:** um serviço em segundo plano mantém o mixer, as conexões e o hotspot do app ativos com a tela desligada ou com outro app aberto. Pare-o com **Parar dispositivo principal** no app (com confirmação) ou na notificação.
- Nem o dispositivo principal nem os transmissores iniciam sozinhos depois de reiniciar o aparelho ou depois que o Android fecha o app.

</details>

<details>
<summary><b>Hotspot do dispositivo principal e QR code do Wi-Fi (Android)</b></summary>

Sem Wi-Fi em comum? Deixe o dispositivo principal criar um: aba **Conectar** → **Criar Wi-Fi do dispositivo principal** e conceda a permissão solicitada (Dispositivos por perto no Android 13+ ou Localização em versões anteriores do Android). A tela mostra o nome do Wi-Fi, a senha e um QR code para entrar nele.

Em cada transmissor, abra as configurações de Wi-Fi, toque no botão de escanear QR, escaneie o código e confirme. Se for perguntado, continue conectado sem internet. Depois volte ao KaraokeLink e escolha o dispositivo principal. O código é gerado no celular; o app não precisa de permissão de câmera.

- Esse hotspot não compartilha internet, e alguns celulares se desconectam do Wi-Fi atual.
- Para compartilhar internet ou usar 5 GHz, use **Abrir config. de ponto de acesso**.
- Alguns hotspots de celular aceitam menos de 8 aparelhos.
- O hotspot para quando o dispositivo principal para.

</details>

<details>
<summary><b>Modo de baixa latência (Android e PC)</b></summary>

O **Modo de baixa latência** em um dispositivo principal Android vem ligado por padrão (na aba **Mixer**). Ele reduz o buffer inicial de recepção de cada canal de 30 para 15 ms. O buffer ainda cresce sozinho quando a rede está instável. Esses números são tamanhos de buffer, não o atraso total da boca até a caixa de som.

O dispositivo principal no PC tem o **Modo de baixa latência** em **Configurações do PC** (ligado por padrão), para o menor buffer do PC. Desligue (modo estável) se o som estalar.

Se as vozes estalarem ou falharem, desligue o modo. Para comparar o atraso, defina **Atraso extra do mic** como 0 no dispositivo principal Android ou use **Medir latência** em Configurações do canal. Veja [Teste de latência (em inglês)](docs/LATENCY.md).

</details>

<details>
<summary><b>Notas sobre som e rede, limitações</b></summary>

- Em um transmissor de microfone: controles de **Volume, Graves, Agudos e Reverb** do próprio canal no dispositivo principal e o silenciamento do mic (compartilhado com o dispositivo principal). O noise gate (desligado por padrão) fica em **Configurações de mic e aparelho**, onde você também escolhe o mic interno, com fio ou USB antes de conectar.
- Em um dispositivo principal Android: a aba **Configurações** escolhe uma saída com fio/USB ou Bluetooth e reúne as configurações avançadas e as informações de conexão. Escolha também a caixa de som correspondente na saída de mídia do Android.
- Para cantar ao vivo, use uma caixa de som com fio ou USB. **O Bluetooth adiciona atraso**, que depende do aparelho e não pode ser removido; **Atraso extra do mic** só consegue adicionar atraso.
- O dispositivo principal suaviza as instabilidades da rede (reordenação de pacotes, buffer adaptativo, ocultação curta de perdas, correção da deriva de clock), mas um Wi-Fi lotado ainda pode causar falhas no som.
- Os valores de RTT e fila nas configurações avançadas são informações de rede, não o atraso da boca até a caixa de som.
- Os microfones são mono de 48 kHz; Música e instrumentos é estéreo de 48 kHz (mono para um dispositivo principal 0.5.0).
- **O áudio dos transmissores Android é criptografado** na LAN desde a 0.9.1 (uma chave nova a cada conexão, XChaCha20-Poly1305); um canal de um app antigo mostra “Sem criptografia” no dispositivo principal. O áudio do microfone web é criptografado pelo WebRTC (DTLS).
- Wi-Fi de visitantes, isolamento de AP/cliente e VPNs podem impedir a descoberta ou o áudio.

</details>

<details>
<summary><b>Privacidade</b></summary>

- Sem conta, sem login e sem banco de dados próprio.
- O áudio trafega só na sua rede local, dos transmissores para o dispositivo principal.
- Música e instrumentos usa só o áudio; a tela nunca é gravada nem enviada.
- A internet é usada para carregar a página do microfone web (hospedada no GitHub Pages) e, no iPhone/Safari, por alguns segundos de pareamento criptografado pelo ntfy.sh.
- O app para PC só recebe áudio e não pede permissão de microfone.
- A câmera só é usada para escanear um QR code de conexão. O app pede permissão de câmera na primeira vez que você toca em Escanear; os códigos são lidos no celular e as imagens nunca são salvas nem enviadas.

</details>

<details>
<summary><b>Idiomas</b></summary>

O app Android, o app para PC e o microfone web estão disponíveis em 14 idiomas: tailandês, inglês, chinês simplificado, vietnamita, indonésio, russo, japonês, coreano, espanhol, português (Brasil), francês, alemão, hindi e árabe (da direita para a esquerda). O histórico de versões e as notas de versão existem nos 5 primeiros; os outros idiomas mostram o inglês.

- **Android:** segue o idioma do celular (inglês, se não houver suporte). Escolha **Idioma** na tela inicial ou use as configurações de idioma por app do Android 13+.
- **PC:** escolha o idioma no topo da janela (Idioma do sistema ou um dos 14 idiomas); a escolha fica salva.
- **Microfone web:** segue o idioma do navegador; mude pelo seletor no topo da página.

</details>

<details>
<summary><b>Sobre, Manual do usuário e Histórico de versões nos apps</b></summary>

- **Android:** na tela inicial: **Manual do usuário**, **Histórico de versões** e **Sobre o KaraokeLink** (número da versão e links).
- **PC:** o botão **Sobre e ajuda** no topo da janela, com as abas Sobre, Manual do usuário e Histórico de versões.
- **Microfone web:** links Sobre, Manual do usuário e Histórico de versões no fim da página.

Os três leem o histórico de versões do [CHANGELOG.md](CHANGELOG.md) e o mostram no idioma do app.

</details>

<details>
<summary><b>Instalação e atualização</b></summary>

- Baixe em [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest): `KaraokeLink-<version>.apk`, `KaraokeLink-<version>-windows-x64-setup.exe`, `KaraokeLink-<version>-windows-x64.exe` e `SHA256SUMS.txt` para verificar os arquivos.
- O APK é uma build de release assinada com uma chave permanente. As builds de prévia antigas usavam outras chaves, então desinstale uma vez; depois disso, as novas versões atualizam por cima.
- Atualize o dispositivo principal e todos os transmissores para a mesma versão. Transmissores 0.5 precisam de um dispositivo principal 0.5; enviar música para um dispositivo principal 0.4 mostra uma mensagem pedindo para atualizá-lo.
- Desde a 0.5.0, o app Android não tem mais o player de música, a busca no YouTube, a tela cheia nem o bloqueio de toque. Envie música de um transmissor de Música e instrumentos ou toque em um app no PC.

</details>

<details>
<summary><b>Apoiar o desenvolvedor</b></summary>

O KaraokeLink é gratuito e de código aberto. Se ele ajuda você, é possível apoiar o desenvolvimento aqui.

- 💵 **USDT · BEP20 (BNB Smart Chain):** `0x8993da4718C78DCF237c219A8EF5EC8cBc48Bd38`
- 💵 **USDT · TRC20 (Tron):** `TNZcck1BLEaGZZi5wCrKqzuv3snpYbmRVK`

> ⚠️ Envie só USDT na rede indicada. Tokens enviados por outra rede ou outras moedas são perdidos e não podem ser recuperados.

</details>

<details>
<summary><b>Para desenvolvedores</b></summary>

O codec Opus (libopus v1.5.2) é um submódulo git: clone com `git clone --recurse-submodules` ou rode `git submodule update --init` em um clone existente antes de compilar o app Android ou o app para PC.

**Android** (`app/`, Kotlin + Jetpack Compose + Oboe): JDK 17 ou 21 (o Gradle 8.11 não roda no JDK 25), Android SDK 35, NDK 27.0.12077973 e CMake 3.22.1. Defina `JAVA_HOME` e `ANDROID_HOME` e rode:

```powershell
.\gradlew.bat :app:assembleDebug :app:lintDebug :app:testDebugUnitTest
```

O APK de debug fica em `app/build/outputs/apk/debug/app-debug.apk`.

**PC com Windows** (`desktop/`, Tauri 2 + React/shadcn): Rust stable (MSVC), Visual Studio C++ Build Tools com o Windows SDK, WebView2 e Node.js LTS.

```powershell
cd desktop
npm ci
npm run dev           # build de desenvolvimento
npm test              # testes de protocolo e de áudio nativo (Rust)
npm run test:ui       # checagem de TypeScript e testes da interface (Vitest)
npm run test:browser  # compila a interface e a testa em um navegador
npm run build         # compila a interface React e depois o EXE + instalador NSIS
```

Compile a partir da raiz do repositório: `powershell -File scripts/build.ps1` (APK de debug do Android e o app para PC; passe `-Target Android` ou `-Target Desktop` para só um deles).

**Microfone web** (`web-mic/`, React/shadcn + Vite): Node 24 ou mais recente.

```powershell
cd web-mic
npm ci
npm test              # testes unitários
npm run test:browser  # testes no navegador
npm run build         # gera a página em dist/
```

**Lançamentos:** cada push para `main` escolhe um número de versão compartilhado, compila e testa Android e Windows em paralelo e, quando tudo passa, cria um único GitHub Release com o APK assinado, os dois arquivos EXE, `SHA256SUMS.txt` e notas de versão em 5 idiomas tiradas da seção `[Unreleased]` do [CHANGELOG.md](CHANGELOG.md). Pull requests só compilam e testam. O microfone web é publicado no GitHub Pages pelo próprio workflow.

Documentação: [Contrato do mixer (em inglês)](docs/MIXER.md) · [Arquitetura (em inglês)](docs/ARCHITECTURE.md) · [Protocolo de LAN (em inglês)](docs/PROTOCOL.md) · [Testes em aparelhos (em inglês)](docs/TESTING.md) · [Publicação de versões (em inglês)](docs/RELEASING.md) · [Teste de latência (em inglês)](docs/LATENCY.md) · [Guia do usuário (em tailandês)](docs/USER_GUIDE.md) · [App para PC (em inglês)](desktop/README.md) · [Microfone web (em inglês)](web-mic/README.md)

</details>
