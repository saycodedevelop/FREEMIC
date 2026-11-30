import { setNonce } from 'get-nonce';

// Tauri serves the page with a strict CSP and stamps a fresh nonce on every <style> element
// of index.html (adding it to style-src). index.html carries one empty <style> for exactly
// this reason: libraries that inject <style> at runtime (Radix ScrollArea, the dialog's
// scroll lock) reuse that nonce instead of needing 'unsafe-inline'.
export const styleNonce: string | undefined =
  (document.querySelector('style[nonce]') as HTMLStyleElement | null)?.nonce || undefined;
if (styleNonce) setNonce(styleNonce);
