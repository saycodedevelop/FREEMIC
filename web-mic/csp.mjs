// Content Security Policy of the built page (injected into dist/index.html as a <meta> by
// vite.config.ts; GitHub Pages cannot send headers). No inline scripts or styles:
// - script-src 'self': Vite emits one external module script; workers/worklet are files.
// - style-src 'self': Tailwind compiles to one CSS file. React and Radix only set styles through
//   the CSSOM (element.style), which CSP does not restrict; the one Radix dependency that injects
//   a <style> element (react-remove-scroll-bar) is replaced by src/lib/remove-scroll-bar.ts.
// - connect-src: same origin (version.json, changelog.md), http: for the PC host on the LAN
//   (any private IPv4 from the QR) and the encrypted pairing relay https://ntfy.sh.
// - font-src 'self': the bundled Sarabun Thai font (src/fonts/sarabun), no font CDN.
export const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "connect-src 'self' http: https://ntfy.sh",
  "img-src 'self' data:",
  "worker-src 'self'",
  "media-src 'self' blob:",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

// Privacy Policy and Terms of Use pages (privacy.html, terms.html): static text, one script that
// picks the language and one stylesheet; no network access at all.
export const LEGAL_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');
