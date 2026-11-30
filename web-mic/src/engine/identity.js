// Web microphone identity for the main device (docs/PROTOCOL.md "hello"): a stable random
// device id kept in localStorage and a display name ("Web mic" + a short id until the user
// sets one). Sent once per session on the data channel as {type:'hello', deviceId, name}; the
// PC remembers the channel's name and settings for this browser (it only keeps a hash of the
// id). Name rules match the hosts: control/bidi characters removed, spaces collapsed, at most
// 32 characters.

export const DEVICE_ID_KEY = 'karaokelink.deviceId';
export const NAME_KEY = 'karaokelink.micName';
export const MAX_NAME_CHARS = 32;

let memoryId = '';

function storageOf(storage) {
  if (storage !== undefined) return storage;
  try { return globalThis.localStorage ?? null; } catch { return null; }
}
function read(storage, key) { try { return storage?.getItem(key) ?? null; } catch { return null; } }
function write(storage, key, value) {
  try { if (value === null) storage?.removeItem(key); else storage?.setItem(key, value); } catch { /* private mode: session only */ }
}

export function validDeviceId(id) { return typeof id === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(id); }

/** Stable random id (32 hex characters), created on first use. Without storage (private
 *  browsing) it lasts for this page load only. */
export function deviceId(storage) {
  const store = storageOf(storage);
  const saved = read(store, DEVICE_ID_KEY);
  if (validDeviceId(saved)) return saved;
  const id = memoryId && store === null ? memoryId : [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
  write(store, DEVICE_ID_KEY, id);
  if (store === null) memoryId = id;
  return id;
}

const INVISIBLE = /[\p{Cc}​-‏‪-‮⁠-⁩﻿]/gu;
/** Cleaned display name or '' (nothing left). */
export function cleanName(raw) {
  if (typeof raw !== 'string') return '';
  const collapsed = raw.replace(/\s+/gu, ' ').replace(INVISIBLE, '').replace(/ +/g, ' ').trim();
  return [...collapsed].slice(0, MAX_NAME_CHARS).join('').trimEnd();
}

/** While typing: at most MAX_NAME_CHARS characters (code points, like cleanName), nothing else
 *  changed so spaces can still be typed; cleanName runs on save. */
export function limitNameInput(raw) {
  return typeof raw === 'string' ? [...raw].slice(0, MAX_NAME_CHARS).join('') : '';
}

export function defaultName(id) { return 'Web mic ' + id.slice(0, 4).toUpperCase(); }

/** The custom name, else the default one. */
export function micName(storage) {
  const store = storageOf(storage);
  return cleanName(read(store, NAME_KEY)) || defaultName(deviceId(store));
}
/** Stores a cleaned custom name ('' or blank: back to the default). Returns the name in use. */
export function setMicName(name, storage) {
  const store = storageOf(storage);
  const clean = cleanName(name);
  write(store, NAME_KEY, clean || null);
  return micName(store);
}
/** The data channel message. */
export function helloMessage(storage) {
  const store = storageOf(storage);
  return JSON.stringify({ type: 'hello', deviceId: deviceId(store), name: micName(store) });
}
