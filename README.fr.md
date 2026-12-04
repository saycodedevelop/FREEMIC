# KaraokeLink

🌐 [English](README.md) · [ไทย](README.th.md) · [简体中文](README.zh-CN.md) · [Tiếng Việt](README.vi.md) · [Bahasa Indonesia](README.id.md) · [Русский](README.ru.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md) · **[Français](README.fr.md)** · [Deutsch](README.de.md) · [हिन्दी](README.hi.md) · [العربية](README.ar.md)

[![Build](https://github.com/saycodedevelop/FREEMIC/actions/workflows/android.yml/badge.svg)](https://github.com/saycodedevelop/FREEMIC/actions/workflows/android.yml)
[![Release](https://img.shields.io/github/v/release/saycodedevelop/FREEMIC)](https://github.com/saycodedevelop/FREEMIC/releases/latest)

Un mixeur karaoké sans fil fait de téléphones, pour une fête à la maison.
Un téléphone Android ou un PC Windows sert d’**appareil principal** : il est relié à l’enceinte et mixe jusqu’à **8 canaux**.
Les autres téléphones sont des **émetteurs** : chacun envoie, via le même Wi-Fi, son **Micro** ou, en **Musique et instruments**, le son des apps du téléphone.
Pas de compte ni de serveur à nous : le son reste sur votre réseau local.

Développé par **saycode development** · 💵 [Soutenir le développeur](docs/SUPPORT.md)

Licence [MIT](LICENSE) · [Politique de signature du code](CODE_SIGNING_POLICY.md) · [Politique de confidentialité](docs/PRIVACY.md#fr) · [Conditions d’utilisation](docs/TERMS.md#fr) · Si Windows affiche « Windows protected your PC », choisissez **More info → Run anyway** (les fichiers ne sont pas encore signés par certificat ; c’est en cours)

**[Télécharger la dernière version](https://github.com/saycodedevelop/FREEMIC/releases/latest)** · [Historique des versions](CHANGELOG.md)

| Pour | Télécharger / ouvrir |
|---|---|
| 📱 Téléphone Android 9+ (appareil principal et émetteurs ; l’envoi de musique nécessite Android 10+) | `KaraokeLink-<version>.apk` depuis [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest) |
| 💻 PC Windows x64 (appareil principal) | Installateur `…-windows-x64-setup.exe` ou version portable `…-windows-x64.exe` depuis [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest) |
| 🎤 Micro web pour iPhone ou Android (sans installation, avec un PC comme appareil principal) | [saycodedevelop.github.io/FREEMIC](https://saycodedevelop.github.io/FREEMIC/) · s’ouvre en scannant le QR code de l’app PC |

## Captures d’écran

<table><tr>
<td><img src="docs/screenshots/android-start-en.png" width="185" alt="Écran d’accueil : choisir Appareil principal ou Émetteur"></td>
<td><img src="docs/screenshots/android-mixer-en.png" width="185" alt="Mixeur de l’appareil principal Android"></td>
<td><img src="docs/screenshots/android-mic-en.png" width="185" alt="Émetteur Micro connecté"></td>
<td><img src="docs/screenshots/android-music-en.png" width="185" alt="Émetteur Musique et instruments"></td>
</tr></table>

<table><tr>
<td><img src="docs/screenshots/pc-mixer-en.png" width="560" alt="Mixeur de l’appareil principal PC"></td>
<td><img src="docs/screenshots/web-mic-en.png" width="185" alt="Micro web"></td>
</tr></table>

App Android, app PC et micro web rendus avec des données d’exemple (interface en anglais) · [Guide de l’utilisateur (en thaï)](docs/USER_GUIDE.md)

## Prise en main

**1. Téléphone Android comme appareil principal + téléphones Android comme émetteurs**

1. Installez le même APK sur chaque téléphone et connectez-les tous au même Wi-Fi (pas de Wi-Fi ? l’appareil principal peut en créer un dans son onglet **Connexion**).
2. Sur le téléphone relié à l’enceinte, touchez **Utiliser comme appareil principal** et gardez l’app ouverte. Chaque émetteur qui se connecte obtient sa propre tranche dans l’onglet **Mixeur**.
3. Sur le téléphone de chaque chanteur, touchez **Utiliser comme émetteur** → **Envoyer le micro**, autorisez le micro et les notifications, choisissez l’appareil principal et attendez **Micro prêt**.
4. Sur un téléphone qui joue de la musique (Android 10+), touchez **Utiliser comme émetteur** → **Envoyer musique et instruments**, choisissez l’appareil principal, touchez **Commencer** quand Android demande à partager l’écran, puis lancez la musique dans n’importe quelle app.

**2. PC Windows comme appareil principal + émetteurs Android et micros web**

1. Installez et ouvrez KaraokeLink sur le PC. La réception démarre toute seule. Quand le pare-feu Windows le demande, autorisez l’app sur les réseaux privés, puis choisissez le **Haut-parleur de sortie**.
2. Téléphones Android avec l’app : touchez **Utiliser comme émetteur**, choisissez **Micro** ou **Musique et instruments**, puis **KaraokeLink PC**.
3. Téléphones sans l’app (iPhone ou Android) : scannez le QR code de la carte **Connexion par QR** sur le PC pour ouvrir le micro web.
4. Lancez la musique sur le PC depuis n’importe quelle app ou navigateur (YouTube, Spotify, etc.) et Windows la mélange à la sortie du mixeur, ou envoyez-la depuis un téléphone en **Musique et instruments**.

**3. Micro web sur iPhone ou Android (nécessite un PC comme appareil principal)**

1. Connectez le téléphone au même Wi-Fi que le PC et scannez le QR code du PC (Appareil photo sur iPhone, Chrome sur Android).
2. Touchez **Démarrer le micro** et autorisez le micro (dans Chrome sur Android, autorisez aussi l’accès au réseau local).
3. Gardez la page ouverte et au premier plan pendant que vous chantez.

Sur Android, un guide en 3 étapes s’affiche la première fois. Passez-le, ou rouvrez-le à tout moment avec le bouton **?** en haut.

---

_Touchez un sujet ci-dessous pour le déplier._

<details>
<summary><b>Appareil principal, émetteurs et canaux</b></summary>

- L’**appareil principal** est relié à l’enceinte (un téléphone Android ou un PC Windows). Il reçoit tous les émetteurs et les mixe vers l’enceinte. Il n’a pas de lecteur de musique intégré.
- Un **émetteur** envoie un canal à l’appareil principal : **Micro** (l’APK ou le micro web) ou **Musique et instruments** (l’APK sur Android 10+).
- Chaque canal du mixeur affiche son type (micro ou musique), son adresse IP, un vumètre et le tampon approximatif (≈ ms). Réglez son volume de 0 à 200 % et touchez **Couper** pour le couper sans le déconnecter. Un nouvel émetteur qui prend une place démarre à 100 %, sans coupure.
- Le **Volume général**, au-dessus des canaux, règle l’ensemble du mix.
- Tout le son est traité sur l’appareil principal. Le volume, les graves/aigus, la réverbération et la coupure de chaque canal forment un seul réglage partagé, modifiable sur l’appareil principal comme sur le téléphone-micro lui-même (chaque côté suit l’autre ; l’appareil principal a le dernier mot). Les téléphones envoient toujours le son brut de leur micro.

</details>

<details>
<summary><b>Trouver l’appareil principal et se connecter par IP</b></summary>

Les émetteurs trouvent automatiquement les appareils principaux Android et PC sur le même Wi-Fi (mDNS, broadcast UDP et, si personne ne répond encore, un bref balayage unicast du sous-réseau Wi-Fi local). La liste affiche la marque, le modèle et l’adresse IP de chaque appareil. Trouver un PC de cette façon peut prendre quelques secondes.

Si l’appareil principal n’apparaît pas :

1. Vérifiez que l’appareil principal fonctionne et que tous les appareils sont sur le même Wi-Fi, puis touchez **Rechercher à nouveau**.
2. Sur un appareil principal Android, lisez l’IP dans l’onglet **Connexion** (ou sous l’état, en haut). Sur le PC, regardez sous **Connexion par IP**.
3. Sur l’émetteur, ouvrez **Connexion par IP** et saisissez cette adresse.

Un Wi-Fi invité, l’isolation AP/client, certains points d’accès de téléphone et les VPN peuvent empêcher les appareils de se joindre.

- **Scanner un QR code (Android) :** sur l’émetteur, touchez **Scanner un QR code** et scannez le QR code de l’onglet **Connexion** de l’appareil principal Android ou le QR code du micro web dans l’app PC pour vous connecter aussitôt, même quand le réseau bloque la détection automatique.

</details>

<details>
<summary><b>Musique et instruments (Android 10+)</b></summary>

Un émetteur **Musique et instruments** envoie ce que jouent les autres apps du téléphone (app de musique, de piano, de batterie, etc.) à l’appareil principal, sur son propre canal.

- Android demande à partager ou à enregistrer l’écran **à chaque connexion**. Touchez **Commencer**. Seul le son est utilisé ; l’écran n’est jamais enregistré.
- Certaines apps (souvent de streaming ou protégées par DRM) bloquent la capture audio et restent muettes. L’app vous prévient quand aucun son n’arrive pendant un moment ; essayez une autre app.
- Les appels téléphoniques ne sont jamais capturés. **Rendre ce téléphone silencieux pendant l’envoi** (activé par défaut) met le volume multimédia de l’émetteur à 0 pendant l’envoi ; sur les téléphones qui coupent aussi le son capturé, l’app rétablit le volume et suggère des écouteurs.
- La musique est envoyée en **stéréo** (environ deux fois la consommation Wi-Fi d’un micro) ; un appareil principal 0.5.0 la reçoit en mono.
- L’appareil principal doit exécuter KaraokeLink 0.5 ou plus récent. Avec un appareil principal 0.4, l’app vous demande de le mettre à jour une fois le délai de connexion expiré.
- Android 9 ne peut pas envoyer de musique (le bouton est désactivé, avec une explication), mais il peut toujours servir d’appareil principal ou d’émetteur micro.
- Arrêter le partage depuis la notification système arrête la musique. Choisissez de nouveau l’appareil principal pour continuer.

</details>

<details>
<summary><b>Micro web (iPhone et Android)</b></summary>

Le micro web est la page [saycodedevelop.github.io/FREEMIC](https://saycodedevelop.github.io/FREEMIC/). C’est un émetteur **Micro** qui fonctionne **uniquement avec un PC Windows comme appareil principal** (pas avec un appareil principal Android). Ouvrez-le en scannant le QR code de l’app PC ; le code contient l’adresse LAN du PC et une clé à usage unique. La page propose des boutons pour démarrer, couper et arrêter, des curseurs de volume, graves, aigus et réverbération pour son canal (synchronisés avec le PC), un vumètre, une section **Diagnostic** et 14 langues.

- **Android (Chrome) :** la page se connecte directement au PC sur le LAN et capte la voix directement depuis le micro pour réduire la latence. La première fois, Chrome demande l’accès au **Réseau local** (Local Network) ; autorisez-le en même temps que le micro.
- **iPhone (Safari) :** Safari ne laisse pas les pages web joindre directement un PC sur le LAN ; l’appairage passe donc par le relais public [ntfy.sh](https://ntfy.sh). Les messages d’appairage sont chiffrés de bout en bout (AES-256-GCM) avec la clé du QR code : le relais ne voit que des données illisibles. Le téléphone et le PC ont tous deux besoin d’Internet pendant ces quelques secondes.
- **Dans les deux cas**, Internet ne sert qu’à charger la page et à l’appairage. Le son va directement du téléphone au PC sur le LAN (WebRTC chiffré), sans serveur STUN/TURN.
- ntfy.sh limite l’usage anonyme par adresse IP publique (actuellement environ 250 messages par jour). Un appairage d’iPhone utilise 3 messages : un foyer sur une seule connexion Internet peut donc appairer des iPhone environ 80 fois par jour. L’appairage direct sur Android n’entame pas ce quota.
- Gardez la page ouverte et au premier plan pendant que vous chantez. Verrouiller l’écran ou changer d’app peut amener le navigateur à couper le micro. Tant qu’elle est active, la page demande au navigateur de garder l’écran allumé.
- À chaque redémarrage de la réception sur le PC, le QR code change. Si le PC vient de redémarrer, scannez à nouveau.

</details>

<details>
<summary><b>PC Windows comme appareil principal</b></summary>

- **Configuration requise :** Windows x64. L’installateur (`…-windows-x64-setup.exe`) s’occupe de Microsoft Edge WebView2 ; la version portable `…-windows-x64.exe` nécessite que WebView2 soit déjà installé.
- **Pare-feu :** quand Windows le demande, autorisez KaraokeLink sur les réseaux **privés** et définissez le Wi-Fi du PC comme réseau privé. L’app utilise UDP 40100 (contrôle), 40101 (détection), 40102 (audio Android), TCP 40103 (appairage du micro web) et UDP 5353 (mDNS). L’audio du micro web passe par WebRTC sur des ports UDP aléatoires.
- Interrupteur **Recevoir l’audio** : activé par défaut à l’ouverture de l’app. Désactivez-le pour libérer le haut-parleur et le réseau (il reste désactivé jusqu’à ce que vous le réactiviez).
- **Haut-parleur de sortie :** chaque canal du mixeur est diffusé par ce haut-parleur (mémorisé). Appuyez sur **Actualiser les appareils** après avoir branché un haut-parleur USB. Il doit prendre en charge l’audio 48 kHz. Vous pouvez le changer pendant la réception ; le son peut s’interrompre brièvement.
- **Mixeur 8 canaux :** chaque carte de canal affiche son type (Micro ou Musique et instruments), sa source (Android ou Navigateur), son adresse IP, un vumètre, le tampon, un curseur de volume 0–200 % et un bouton pour couper le son.
- Le **Volume général** règle l’ensemble du mix. Désactivez **Tout le son** pour couper d’un coup tous les canaux sur le PC sans déconnecter personne ; le son est toujours rétabli au redémarrage de l’app.
- **Couper tous les micros (0.8)** coupe tous les micros d’un coup pour une pause ou une annonce, pendant que la musique continue ; le même bouton les réactive tous. Sur le PC, les Réglages du PC (mode faible latence, appareils mémorisés) se trouvent derrière le bouton en forme d’engrenage de l’en-tête ; la carte **Connexion par QR** regroupe le QR code, le Wi-Fi intégré et les adresses IP.
- **Transport audio (0.8.3) :** dans les Réglages du PC (PC) ou l’onglet Réglages (Android). **Auto** (par défaut) envoie le son non compressé et bascule en Opus compressé un téléphone dont le son coupe sans cesse ; **Latence minimale** ne compresse jamais ; **Économie Wi-Fi** compresse tous les téléphones 0.8.3+ (environ un sixième des données, moitié moins de paquets, ~7 ms de retard en plus) pour un Wi-Fi encombré ou éloigné. **Qualité de la musique** Standard / Haute règle le débit de la musique compressée. Les téléphones plus anciens et le micro web envoient toujours sans compression. Les canaux compressés affichent **Opus**. À partir de la 0.8.7 (téléphone et appareil principal), chaque paquet compressé transporte aussi le précédent, si bien qu’un paquet perdu isolé ne coûte rien ; la musique compressée redemande les paquets perdus ; et **Auto** ne bascule un téléphone qu’une fois que son son a coupé de façon répétée pendant un moment (3 des 6 dernières fenêtres de cinq secondes).
- **Musique :** le PC n’a pas de lecteur intégré. Lancez la musique dans n’importe quelle app ou navigateur sur le PC (Windows la mélange), ou envoyez-la depuis un téléphone en Musique et instruments.
- **Boutons de la fenêtre :** **–** réduit dans la barre des tâches, **Masquer dans la zone de notification** cache la fenêtre pendant que la réception continue (cliquez sur l’icône de la zone de notification pour la rouvrir), **□** agrandit, **×** quitte, avec confirmation si des émetteurs sont connectés ou si un enregistrement est en cours.
- **Instance unique :** rouvrir KaraokeLink ramène la fenêtre existante au premier plan (même depuis la zone de notification) au lieu de lancer une deuxième copie.
- **Mises à jour intégrées :** la version installée recherche elle-même les nouvelles versions (ou appuyez sur **Rechercher des mises à jour** dans À propos et aide) ; appuyez sur **Mettre à jour** pour télécharger, installer et redémarrer. La réception audio s’interrompt un instant et les émetteurs se reconnectent d’eux-mêmes. La version portable `…-windows-x64.exe` affiche à la place un lien vers la page de téléchargement. La première version dotée des mises à jour intégrées doit être installée manuellement une fois.
- Pas de routeur, ou il est loin de la pièce ? Activez **Wi-Fi intégré** sur la carte **Connexion par QR** et le PC crée son propre Wi-Fi (le point d’accès sans fil mobile de Windows si le PC a internet, sinon Wi-Fi Direct). Le PC n’a pas besoin de l’autorisation d’accès au micro, car il ne fait que recevoir l’audio.

Plus de détails (en anglais) : [desktop/README.md](desktop/README.md)

</details>

<details>
<summary><b>Jusqu’à 8 canaux, et pourquoi cette limite</b></summary>

Un appareil principal (téléphone Android ou PC) accepte jusqu’à **8 canaux** à la fois. Les micros, les émetteurs Musique et instruments et les micros web se partagent ces 8 places. L’appareil principal indique combien sont connectés (par exemple **3/8**). Le neuvième émetteur est informé que l’appareil principal est complet. Chaque émetteur se connecte et s’arrête indépendamment.

Pourquoi 8 : chaque canal envoie 200 paquets de 504 octets par seconde (5 ms d’audio mono 48 kHz chacun). Cela représente environ 0,8 Mbps d’audio, soit environ 1 Mbps sur le Wi-Fi avec les en-têtes, envoyés en continu. Huit canaux représentent donc environ 8 Mbps de trafic continu et sensible au retard. Au-delà, un Wi-Fi domestique ordinaire risque davantage de grésiller et de prendre du retard. Avec de nombreux émetteurs, restez près du routeur, utilisez le 5 GHz si possible et évitez les réseaux invités encombrés.

</details>

<details>
<summary><b>Réglages du canal, latence et noms</b></summary>

Touchez le bouton de réglages d’un canal dans le mixeur de l’appareil principal (Android ou PC) pour ouvrir **Réglages du canal**.
- **Nom :** les émetteurs envoient leur nom automatiquement (modifiez le vôtre dans l’app Android ou le micro web). L’appareil principal peut renommer un canal, jusqu’à 32 caractères.
- **Graves / Aigus :** ±12 dB sur chaque canal.
- **Réverbération :** une réverbération partagée ; chaque canal choisit la quantité qu’il y envoie, 0–100 %.
- **Écho (0.8) :** un écho karaoké partagé qui répète la voix toutes les 200 ms en s’estompant, sans la retarder ; chaque canal choisit la quantité qu’il y envoie, 0–100 %. Comme le volume, les graves/aigus et la réverbération, il est partagé avec le téléphone et le micro web (appareil principal 0.8 ou plus récent).
- **Préréglages de son (0.8) :** canaux micro : Naturel, Chaud, Brillant, Pièce, Salle et Karaoké règlent graves, aigus, réverbération et écho d’une seule touche ; **Enregistrer comme Mon son** conserve le vôtre sur cet appareil. À partir de la 0.8.1, les téléphones et le micro web proposent les mêmes préréglages dans leurs propres commandes de canal.
- **Baisser sous les voix (0.8) :** canaux de musique uniquement, désactivé par défaut : la musique baisse de 10 dB pendant que quelqu’un chante ou parle dans un micro et remonte environ une seconde plus tard ; le canal affiche alors **Baissée**.
- **Micro de l’animateur (talk-over, 0.8.8) :** canaux micro, onglet Aides, désactivé par défaut : quand le micro de l’animateur parle, tous les canaux de musique baissent de 18 dB et remontent environ 2 secondes après la fin ; la musique affiche **Baissée** et le micro **Animateur**. Mémorisé par appareil.
- Les réglages sont répartis en trois onglets : **Son** (timbre, réverbération, écho, tonalité, préréglages), **Aides** (filtre anti-pop et vent, anti-larsen, niveau automatique, suppression de la voix, baisser sous les voix) et **Appareil** (nom, tampon, latence, déconnexion/bannissement, réinitialisation, oubli).
- **Supprimer la voix :** canaux de musique stéréo uniquement. Atténue la voix au centre du morceau tout en gardant les basses ; fonctionne avec les morceaux dont la voix est centrée.
- **Filtre anti-pop et vent · Anti-larsen · Niveau automatique :** canaux micro uniquement. Adoucit les plosives p/b, repère le larsen quand un micro est près de l’enceinte et atténue uniquement cette fréquence (sans retard ajouté), et rapproche le niveau des chanteurs discrets et puissants (Non / Léger / Moyen). Activés par défaut.
- **Tonalité :** canaux de musique uniquement. Montez ou baissez la tonalité de ±6 demi-tons sans changer le tempo ; ce canal prend environ 20–35 ms de retard supplémentaire (les canaux micro ne sont pas affectés).
- **Mesurer la latence :** canaux micro uniquement. Touchez **Mesurer la latence**, puis vous avez 5 secondes pour approcher le téléphone de l’enceinte (Annuler fonctionne). L’appareil principal joue 8 balayages de test en environ 10 secondes (le canal est coupé pendant ce temps et l’émetteur contourne brièvement son propre noise gate et ses effets) et affiche le vrai retard aller-retour en ms : enceinte, air, micro et Wi-Fi. S’il ne peut pas mesurer, il indique pourquoi, par ex. son trop faible ou trop de bruit.
- **Appareils mémorisés :** l’appareil principal mémorise le nom, le volume, les graves/aigus, la réverbération et la suppression de la voix pour jusqu’à 64 émetteurs et les restaure à la connexion suivante (la coupure n’est pas mémorisée). Utilisez **Réinitialiser le canal** pour revenir aux valeurs par défaut ou **Oublier cet appareil** pour effacer ce qui a été mémorisé.

</details>

<details>
<summary><b>Enregistrement</b></summary>

Touchez **Enregistrer** à côté du volume général sur l’appareil principal pour sauvegarder tout ce qui part vers l’enceinte (micros, musique et effets) dans un fichier M4A. Un point rouge et le temps écoulé s’affichent pendant l’enregistrement ; touchez **Arrêter** pour sauvegarder.

- **PC :** `Music\KaraokeLink`, avec un bouton Ouvrir le dossier
- **Android 10+ :** le dossier Music/KaraokeLink
- **Android 9 :** le dossier propre à l’app (supprimé lors de la désinstallation de l’app)
- Quand le stockage est presque plein, l’enregistrement s’arrête ; le fichier est sauvegardé et reste lisible.

</details>

<details>
<summary><b>Écran éteint et arrière-plan (Android)</b></summary>

- **Émetteurs :** une fois connecté, vous pouvez éteindre l’écran ou changer d’app. Une notification indique que le son est en cours d’envoi. **Couper le micro** / **Couper la musique** met le son en pause tout en restant connecté (touchez de nouveau pour reprendre). Pour arrêter l’envoi, touchez **Déconnecter** dans l’app ou **Arrêter le micro** / **Arrêter la musique** dans la notification.
- **Appareil principal :** un service en arrière-plan maintient le mixeur, les connexions et le point d’accès de l’app, écran éteint ou avec une autre app ouverte. Arrêtez-le avec **Arrêter l’appareil principal** dans l’app (avec confirmation) ou dans la notification.
- Ni l’appareil principal ni les émetteurs ne se relancent d’eux-mêmes après un redémarrage ou après la fermeture de l’app par Android.

</details>

<details>
<summary><b>Point d’accès de l’appareil principal et QR code Wi-Fi (Android)</b></summary>

Pas de Wi-Fi commun ? Laissez l’appareil principal en créer un : onglet **Connexion** → **Créer le Wi-Fi principal**, puis accordez l’autorisation demandée (Appareils à proximité sur Android 13+, ou Position sur les versions plus anciennes d’Android). L’écran affiche le nom du Wi-Fi, le mot de passe et un QR code pour le rejoindre.

Sur chaque émetteur, ouvrez les paramètres Wi-Fi, touchez le bouton de scan de QR code, scannez le code et confirmez. Si on vous le demande, restez connecté sans Internet. Revenez ensuite dans KaraokeLink et choisissez l’appareil principal. Le code est généré sur le téléphone ; l’app n’a pas besoin de l’autorisation d’accès à l’appareil photo.

- Ce point d’accès ne partage pas Internet, et certains téléphones se déconnectent de leur Wi-Fi actuel.
- Pour partager Internet ou utiliser le 5 GHz, utilisez plutôt **Réglages du point d’accès système**.
- Certains points d’accès de téléphone acceptent moins de 8 appareils.
- Le point d’accès s’arrête quand l’appareil principal s’arrête.

</details>

<details>
<summary><b>Mode faible latence (Android et PC)</b></summary>

Le **Mode faible latence** d’un appareil principal Android est activé par défaut (dans l’onglet **Mixeur**). Il abaisse le tampon de réception initial de chaque canal de 30 à 15 ms. Le tampon s’agrandit toujours de lui-même quand le réseau est instable. Ces valeurs sont des tailles de tampon, pas le retard total de la bouche à l’enceinte.

L’appareil principal PC propose le **Mode faible latence** dans les **Réglages du PC** (activé par défaut) pour le tampon PC le plus court. Désactivez-le (mode stable) si le son grésille.

Si les voix grésillent ou coupent, désactivez le mode. Pour comparer le retard, réglez **Délai ajouté au micro** à 0 sur l’appareil principal Android, ou utilisez **Mesurer la latence** dans Réglages du canal. Voir [Tests de latence (en anglais)](docs/LATENCY.md).

</details>

<details>
<summary><b>Son et réseau : remarques et limites</b></summary>

- Sur un émetteur micro : curseurs **Volume, Graves, Aigus et Réverbération** de son propre canal sur l’appareil principal, et la coupure du micro (partagée avec l’appareil principal). Le noise gate (désactivé par défaut) se trouve dans **Micro et appareils**, où vous choisissez aussi le micro intégré, filaire ou USB avant de vous connecter.
- Sur un appareil principal Android : l’onglet **Réglages** permet de choisir une sortie filaire/USB ou Bluetooth et regroupe les réglages avancés et les infos de connexion. Sélectionnez aussi l’enceinte correspondante dans la sortie multimédia d’Android.
- Pour chanter en direct, utilisez une enceinte filaire ou USB. **Le Bluetooth ajoute du retard**, qui dépend de l’appareil et ne peut pas être supprimé ; **Délai ajouté au micro** ne peut qu’ajouter du retard.
- L’appareil principal lisse les aléas du réseau (remise en ordre des paquets, tampon adaptatif, masquage bref des pertes, correction de la dérive d’horloge), mais un Wi-Fi encombré peut quand même provoquer des coupures.
- Les valeurs RTT et de file d’attente des réglages avancés sont des informations réseau, pas le retard de la bouche à l’enceinte.
- Les micros sont en 48 kHz mono ; Musique et instruments est en 48 kHz stéréo (mono vers un appareil principal 0.5.0).
- **L’audio des émetteurs Android est chiffré** sur le LAN depuis la 0.9.1 (une nouvelle clé à chaque connexion, XChaCha20-Poly1305) ; un canal venant d’une ancienne app affiche « Non chiffré » sur l’appareil principal. L’audio du micro web est chiffré par WebRTC (DTLS).
- Un Wi-Fi invité, l’isolation AP/client et les VPN peuvent empêcher la détection ou le son.

</details>

<details>
<summary><b>Confidentialité</b></summary>

- Pas de compte, pas de connexion et pas de base de données à nous.
- Le son ne circule que sur votre réseau local, des émetteurs vers l’appareil principal.
- Musique et instruments n’utilise que le son ; l’écran n’est jamais enregistré ni envoyé.
- Internet sert à charger la page du micro web (hébergée sur GitHub Pages) et, pour iPhone/Safari, à quelques secondes d’appairage chiffré via ntfy.sh.
- L’app PC ne fait que recevoir l’audio et ne demande pas l’autorisation d’accès au micro.
- L’appareil photo sert uniquement à scanner un QR code de connexion. L’app demande l’autorisation d’accès à l’appareil photo la première fois que vous touchez Scanner ; les codes sont lus sur le téléphone et les images ne sont jamais stockées ni envoyées.

</details>

<details>
<summary><b>Langues</b></summary>

L’app Android, l’app PC et le micro web sont disponibles en 14 langues : thaï, anglais, chinois simplifié, vietnamien, indonésien, russe, japonais, coréen, espagnol, portugais (Brésil), français, allemand, hindi et arabe (de droite à gauche). L’historique des versions et les notes de version existent dans les 5 premières ; les autres langues affichent l’anglais.

- **Android :** suit la langue du téléphone (anglais si elle n’est pas prise en charge). Choisissez **Langue** sur l’écran d’accueil, ou utilisez les réglages de langue par app d’Android 13+.
- **PC :** choisissez la langue en haut de la fenêtre (Langue du système ou l’une des 14 langues) ; elle est mémorisée.
- **Micro web :** suit la langue du navigateur ; changez-la avec le sélecteur en haut de la page.

</details>

<details>
<summary><b>À propos, Mode d’emploi et Historique des versions dans les apps</b></summary>

- **Android :** sur l’écran d’accueil : **Mode d’emploi**, **Historique des versions** et **À propos de KaraokeLink** (numéro de version et liens).
- **PC :** le bouton **À propos et aide** en haut de la fenêtre, avec les onglets À propos, Mode d’emploi et Historique des versions.
- **Micro web :** liens À propos, Mode d’emploi et Historique des versions en bas de la page.

Les trois lisent l’historique des versions dans [CHANGELOG.md](CHANGELOG.md) et l’affichent dans la langue de l’app.

</details>

<details>
<summary><b>Installation et mise à jour</b></summary>

- Téléchargez depuis [Releases](https://github.com/saycodedevelop/FREEMIC/releases/latest) : `KaraokeLink-<version>.apk`, `KaraokeLink-<version>-windows-x64-setup.exe`, `KaraokeLink-<version>-windows-x64.exe` et `SHA256SUMS.txt` pour vérifier les fichiers.
- L’APK est une build de release signée avec une clé permanente. Les anciennes préversions utilisaient d’autres clés : désinstallez une fois ; ensuite, les nouvelles versions s’installent par-dessus.
- Mettez l’appareil principal et tous les émetteurs à la même version. Les émetteurs 0.5 ont besoin d’un appareil principal 0.5 ; envoyer de la musique à un appareil principal 0.4 affiche un message invitant à le mettre à jour.
- Depuis la 0.5.0, l’app Android n’a plus le lecteur de musique, la recherche YouTube, le plein écran ni le verrouillage tactile. Envoyez la musique depuis un émetteur Musique et instruments ou lancez-la dans une app sur le PC.

</details>

<details>
<summary><b>Soutenir le développeur</b></summary>

KaraokeLink est gratuit et open source. S’il vous est utile, vous pouvez soutenir son développement ici.

- 💵 **USDT · BEP20 (BNB Smart Chain) :** `0x8993da4718C78DCF237c219A8EF5EC8cBc48Bd38`
- 💵 **USDT · TRC20 (Tron) :** `TNZcck1BLEaGZZi5wCrKqzuv3snpYbmRVK`

> ⚠️ N’envoyez que de l’USDT, sur le réseau indiqué. Les jetons envoyés sur un autre réseau ou les autres cryptomonnaies sont perdus et irrécupérables.

</details>

<details>
<summary><b>Pour les développeurs</b></summary>

Le codec Opus (libopus v1.5.2) est un sous-module git : clonez avec `git clone --recurse-submodules`, ou lancez `git submodule update --init` dans un clone existant, avant de compiler l’app Android ou PC.

**Android** (`app/`, Kotlin + Jetpack Compose + Oboe) : JDK 17 ou 21 (Gradle 8.11 ne fonctionne pas sous JDK 25), Android SDK 35, NDK 27.0.12077973 et CMake 3.22.1. Définissez `JAVA_HOME` et `ANDROID_HOME`, puis lancez :

```powershell
.\gradlew.bat :app:assembleDebug :app:lintDebug :app:testDebugUnitTest
```

L’APK de débogage se trouve dans `app/build/outputs/apk/debug/app-debug.apk`.

**PC Windows** (`desktop/`, Tauri 2 + React/shadcn) : Rust stable (MSVC), Visual Studio C++ Build Tools avec le Windows SDK, WebView2 et Node.js LTS.

```powershell
cd desktop
npm ci
npm run dev           # build de développement
npm test              # tests du protocole et de l’audio natif (Rust)
npm run test:ui       # vérification TypeScript et tests de l’interface (Vitest)
npm run test:browser  # compile l’interface et la teste dans un navigateur
npm run build         # compile l’interface React, puis l’EXE + l’installateur NSIS
```

Compiler depuis la racine du dépôt : `powershell -File scripts/build.ps1` (APK de débogage Android et app PC ; passez `-Target Android` ou `-Target Desktop` pour n’en compiler qu’un).

**Micro web** (`web-mic/`, React/shadcn + Vite) : Node 24 ou plus récent.

```powershell
cd web-mic
npm ci
npm test              # tests unitaires
npm run test:browser  # tests dans le navigateur
npm run build         # compile la page dans dist/
```

**Publication :** chaque push sur `main` choisit un numéro de version commun, compile et teste Android et Windows en parallèle et, quand tout passe, crée une seule GitHub Release avec l’APK signé, les deux fichiers EXE, `SHA256SUMS.txt` et des notes de version en 5 langues tirées de la section `[Unreleased]` de [CHANGELOG.md](CHANGELOG.md). Les pull requests ne font que compiler et tester. Le micro web se déploie sur GitHub Pages avec son propre workflow.

Documentation : [Contrat du mixeur (en anglais)](docs/MIXER.md) · [Architecture (en anglais)](docs/ARCHITECTURE.md) · [Protocole LAN (en anglais)](docs/PROTOCOL.md) · [Tests sur appareils (en anglais)](docs/TESTING.md) · [Publication (en anglais)](docs/RELEASING.md) · [Tests de latence (en anglais)](docs/LATENCY.md) · [Guide de l’utilisateur (en thaï)](docs/USER_GUIDE.md) · [App PC (en anglais)](desktop/README.md) · [Micro web (en anglais)](web-mic/README.md)

</details>
