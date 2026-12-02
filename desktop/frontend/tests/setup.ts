import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';

// jsdom lacks the layout APIs Radix primitives touch.
class ResizeObserverStub { observe() {} unobserve() {} disconnect() {} }
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= function scrollIntoView() {};
Element.prototype.hasPointerCapture ??= function hasPointerCapture() { return false; };
Element.prototype.releasePointerCapture ??= function releasePointerCapture() {};
Element.prototype.setPointerCapture ??= function setPointerCapture() {};

// Every test starts as a returning user; setup.test.tsx covers the first-run guide.
beforeEach(() => { localStorage.setItem('karaokelink.setupDone', '1'); });

afterEach(() => {
  cleanup();
  localStorage.clear();
  delete window.__TAURI__;
  delete window.KaraokeBoot;
});
