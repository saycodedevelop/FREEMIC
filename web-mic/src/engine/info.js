// Build information and version history bundled next to index.html by scripts/build.mjs.
import { WebMicChangelog } from './changelog.js';

async function bundled(path) { const response = await fetch(path, { cache: 'no-store' }); if (!response.ok) throw new Error(path); return response.text(); }

export const prefixed = (version) => (/^\d/.test(version) ? 'v' : '') + version;

/** Validated { version, commit, time } from version.json (time: commit time, ISO 8601, or ''), or the dev defaults. */
export async function loadBuild() {
  const value = JSON.parse(await bundled('version.json'));
  if (typeof value.version === 'string' && /^[\w.+-]{1,40}$/.test(value.version)) {
    return {
      version: value.version,
      commit: typeof value.commit === 'string' && /^[0-9a-f]{7,12}$/.test(value.commit) ? value.commit : '',
      time: WebMicChangelog.timestamp(value.time) || '',
    };
  }
  return { version: 'dev', commit: '', time: '' };
}

/** Parsed CHANGELOG.md, or [] when it is missing. */
export function loadChangelog() {
  return bundled('changelog.md').then(text => WebMicChangelog.parse(text)).catch(() => []);
}
