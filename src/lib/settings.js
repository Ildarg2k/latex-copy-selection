/**
 * @typedef {import('./delimiters.js').DelimiterStyle} DelimiterStyle
 * @typedef {'latex' | 'rich'} ClipboardMode
 * @typedef {{
 *   enabled: boolean,
 *   delimiterStyle: DelimiterStyle,
 *   clipboardMode: ClipboardMode,
 *   allowCopyHosts: string[],
 * }} ExtensionSettings
 */

/** @type {ExtensionSettings} */
export const DEFAULT_SETTINGS = {
  enabled: true,
  delimiterStyle: 'dollar',
  clipboardMode: 'latex',
  allowCopyHosts: [],
};

/**
 * @param {unknown} value
 * @returns {ClipboardMode}
 */
export function normalizeClipboardMode(value) {
  return value === 'rich' ? 'rich' : 'latex';
}

/**
 * @param {unknown} value
 * @returns {string[]}
 */
export function normalizeAllowCopyHosts(value) {
  if (!Array.isArray(value)) return [];
  /** @type {string[]} */
  const out = [];
  /** @type {Set<string>} */
  const seen = new Set();
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const host = item.trim().toLowerCase();
    if (!host || seen.has(host)) continue;
    seen.add(host);
    out.push(host);
  }
  return out;
}

/**
 * @param {string | null | undefined} host
 * @returns {string}
 */
export function normalizeHost(host) {
  if (!host || typeof host !== 'string') return '';
  return host.trim().toLowerCase();
}

/**
 * @param {string[]} hosts
 * @param {string | null | undefined} host
 * @returns {boolean}
 */
export function isAllowCopyHost(hosts, host) {
  const h = normalizeHost(host);
  if (!h) return false;
  return normalizeAllowCopyHosts(hosts).includes(h);
}

/**
 * @param {string[]} hosts
 * @param {string} host
 * @param {boolean} on
 * @returns {string[]}
 */
export function withAllowCopyHost(hosts, host, on) {
  const h = normalizeHost(host);
  if (!h) return normalizeAllowCopyHosts(hosts);
  const set = new Set(normalizeAllowCopyHosts(hosts));
  if (on) set.add(h);
  else set.delete(h);
  return [...set].sort();
}

/**
 * @returns {Promise<ExtensionSettings>}
 */
export async function loadSettings() {
  try {
    const raw = await chrome.storage.sync.get(DEFAULT_SETTINGS);
    return {
      enabled: raw.enabled !== false,
      delimiterStyle: raw.delimiterStyle === 'parens' ? 'parens' : 'dollar',
      clipboardMode: normalizeClipboardMode(raw.clipboardMode),
      allowCopyHosts: normalizeAllowCopyHosts(raw.allowCopyHosts),
    };
  } catch {
    return { ...DEFAULT_SETTINGS, allowCopyHosts: [] };
  }
}

/**
 * @param {Partial<ExtensionSettings>} patch
 * @returns {Promise<void>}
 */
export async function saveSettings(patch) {
  /** @type {Partial<ExtensionSettings>} */
  const next = { ...patch };
  if (patch.allowCopyHosts !== undefined) {
    next.allowCopyHosts = normalizeAllowCopyHosts(patch.allowCopyHosts);
  }
  await chrome.storage.sync.set(next);
}

/**
 * @param {string} host
 * @param {boolean} on
 * @returns {Promise<string[]>}
 */
export async function setAllowCopyHost(host, on) {
  const s = await loadSettings();
  const allowCopyHosts = withAllowCopyHost(s.allowCopyHosts, host, on);
  await saveSettings({ allowCopyHosts });
  return allowCopyHosts;
}

/**
 * @param {(settings: ExtensionSettings) => void} cb
 */
export function watchSettings(cb) {
  if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) return;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    if (
      !changes.enabled &&
      !changes.delimiterStyle &&
      !changes.clipboardMode &&
      !changes.allowCopyHosts
    ) {
      return;
    }
    loadSettings().then(cb);
  });
}
