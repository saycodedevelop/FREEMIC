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

## libopus (Opus audio codec)

- Used for: the Opus audio transport (0.8.3) in the Android app (sender and main device) and the PC
  app (main device); see docs/PROTOCOL.md "CODECS / CODEC"
- Source: https://github.com/xiph/opus, tag v1.5.2 (commit ddbe48383984d56acd9e1ab6a090c54ca6b735a6),
  as the git submodule [third_party/opus](third_party/opus), compiled unmodified into each app
- Licence: BSD 3-Clause (below). Opus is also covered by royalty-free patent licences from its
  contributors (see https://opus-codec.org/license/).

```text
Copyright 2001-2023 Xiph.Org, Skype Limited, Octasic,
                    Jean-Marc Valin, Timothy B. Terriberry,
                    CSIRO, Gregory Maxwell, Mark Borgerding,
                    Erik de Castro Lopo, Mozilla, Amazon

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions
are met:

- Redistributions of source code must retain the above copyright
notice, this list of conditions and the following disclaimer.

- Redistributions in binary form must reproduce the above copyright
notice, this list of conditions and the following disclaimer in the
documentation and/or other materials provided with the distribution.

- Neither the name of Internet Society, IETF or IETF Trust, nor the
names of specific contributors, may be used to endorse or promote
products derived from this software without specific prior written
permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
``AS IS'' AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER
OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL,
EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO,
PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR
PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF
LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING
NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

Opus is subject to the royalty-free patent licenses which are
specified at:

Xiph.Org Foundation:
https://datatracker.ietf.org/ipr/1524/

Microsoft Corporation:
https://datatracker.ietf.org/ipr/1914/

Broadcom Corporation:
https://datatracker.ietf.org/ipr/1526/
```

## Monocypher (cryptography)

- Used for: encrypted audio from Android senders (0.9.1) in the Android app (sender and main device)
  and the PC app (main device); see docs/PROTOCOL.md "KEY: encrypted audio"
- Source: https://monocypher.org, version 4.0.2, vendored unmodified in
  [third_party/monocypher](third_party/monocypher)
- Licence: dual-licensed, BSD 2-Clause (below) or CC0 1.0; KaraokeLink uses it under either.

```text
Copyright (c) 2017-2023, Loup Vaillant
Copyright (c) 2017-2019, Michael Savage
Copyright (c) 2017-2023, Fabio Scotoni
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are
met:

1. Redistributions of source code must retain the above copyright
   notice, this list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright
   notice, this list of conditions and the following disclaimer in the
   documentation and/or other materials provided with the
   distribution.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```
