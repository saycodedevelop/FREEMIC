# Third-party notices

KaraokeLink itself is MIT licensed (see [LICENSE](LICENSE)). This file lists third-party material
bundled with the apps whose licence asks for a notice beyond the package manifests.

## Sarabun font

- Used for: Thai text in the Android app (Thai UI), the PC app and the web microphone
- Copyright 2018 The Sarabun Project Authors (https://github.com/cadsondemak/Sarabun)
- Licence: SIL Open Font License, Version 1.1 (no Reserved Font Name)
- Source: https://github.com/google/fonts/tree/e774067705989f0bcb5e32eb0e8f76c24d679f92/ofl/sarabun,
  version 1.000, weights 400/500/600
- Files, checksums and licence text:
  - Android: [app/src/main/fonts/sarabun/](app/src/main/fonts/sarabun/) (fonts in `app/src/main/res/font/`,
    unmodified TTF)
  - PC app: [desktop/frontend/src/fonts/sarabun/](desktop/frontend/src/fonts/sarabun/) (Thai-only WOFF2
    subset)
  - Web microphone: [web-mic/src/fonts/sarabun/](web-mic/src/fonts/sarabun/) (Thai-only WOFF2 subset)

The fonts are bundled with each app and served from it; no app loads fonts from Google Fonts or any
other CDN.
