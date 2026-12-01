# Sarabun (Thai subset)

Thai glyphs of [Sarabun](https://github.com/cadsondemak/Sarabun) by Cadson Demak / Suppakit
Chalermlarp, self-hosted with the web microphone on GitHub Pages (no font CDN at runtime). Licensed under the SIL Open
Font License 1.1: see [OFL.txt](OFL.txt) (no Reserved Font Name). Listed in
[THIRD_PARTY_NOTICES.md](../../../../THIRD_PARTY_NOTICES.md).

- Source: https://github.com/google/fonts/tree/e774067705989f0bcb5e32eb0e8f76c24d679f92/ofl/sarabun
  (upstream https://github.com/cadsondemak/Sarabun at 854cdbc6afa002ff8c2ce6aa7b86f99c7f71c9eb)
- Font version: `Version 1.000; ttfautohint (v1.6)`
- Weights: 400, 500, 600 (the page uses Tailwind `font-normal`, `font-medium` and
  `font-semibold` only)
- Original files (SHA-256):
  - `Sarabun-Regular.ttf` 226d4f368fbc0457990ddef2692679badfd2c1a4e89e5ac4d43c10ba7743b2f1
  - `Sarabun-Medium.ttf` cc7c3016daab3321674fdf6e2ef59850dc0c07503de1cbdb8b90fe8080ada2b4
  - `Sarabun-SemiBold.ttf` c0bb057d86e4a12097d701ac0953597e315788d47a446f5b63a6604ab21dceba
  - `OFL.txt` b26cae1321380296ba8311b632a397d5eac11b47197f9d0aa0b9310f1531ad60

The `.woff2` files are a subset to the Thai block U+0E00–0E7F (all 87 assigned Thai characters,
with every OpenType layout feature and the full name table, so the copyright and licence stay in
the font), made with fontTools 4.69.1 + brotli:

```
pyftsubset Sarabun-<Weight>.ttf --unicodes=U+0E00-0E7F --layout-features='*' --name-IDs='*' \
  --name-languages='*' --name-legacy --flavor=woff2 --output-file=sarabun-thai-<weight>.woff2
```

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| `sarabun-thai-regular.woff2` | 9660 | 60ec702fdecfca804fe747dc44dfc4d52e327dc149a3accfb18ea92a46d029c6 |
| `sarabun-thai-medium.woff2` | 9720 | 33177bdd2a94b0a054570b3f218f30795ce9a67b37d37bb443ef7f7eee6a4cf4 |
| `sarabun-thai-semibold.woff2` | 9748 | c5a9772211f9f173d55a5b655caa720cba5d5b5d4727bfa649c940ca4253b0ee |

`index.css` declares them with `unicode-range: U+0E00-0E7F`, so Sarabun draws Thai text in every
UI language (for example a Thai name typed in the English UI) while other scripts keep the
phone's system fonts. Only the regular weight is preloaded. The same files are in
`desktop/frontend/src/fonts/sarabun/`.
