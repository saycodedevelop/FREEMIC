// CSP-safe stand-in for `react-remove-scroll-bar` (used by Radix Dialog through
// react-remove-scroll), aliased in vite.config.ts. The original injects a <style> element at
// runtime, which `style-src 'self'` blocks. This version keeps the same lock counter attribute
// and leaves the styling to the static stylesheet (src/index.css: body[data-scroll-locked]).
// `html { scrollbar-gutter: stable }` there replaces the original's scrollbar gap padding.
import { useEffect } from 'react';
export { zeroRightClassName, fullWidthClassName, noScrollbarsClassName, removedBarSizeVariable } from 'react-remove-scroll-bar/constants';

export const lockAttribute = 'data-scroll-locked';
const count = () => { const value = parseInt(document.body.getAttribute(lockAttribute) || '0', 10); return Number.isFinite(value) ? value : 0; };

export function RemoveScrollBar(_props: { noRelative?: boolean; noImportant?: boolean; gapMode?: 'margin' | 'padding' }) {
  useEffect(() => {
    document.body.setAttribute(lockAttribute, String(count() + 1));
    return () => { const next = count() - 1; if (next <= 0) document.body.removeAttribute(lockAttribute); else document.body.setAttribute(lockAttribute, String(next)); };
  }, []);
  return null;
}

export const getGapWidth = () => ({ left: 0, top: 0, right: 0, gap: 0 });
