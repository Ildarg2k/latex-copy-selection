/**
 * @typedef {import('./delimiters.js').DelimiterStyle} DelimiterStyle
 * @typedef {'latex' | 'rich'} ClipboardMode
 * @typedef {{
 *   enabled: boolean,
 *   delimiterStyle: DelimiterStyle,
 *   clipboardMode: ClipboardMode,
 * }} ExtensionSettings
 */

/** @type {ExtensionSettings} */
export const DEFAULT_SETTINGS = {
  enabled: true,
  delimiterStyle: 'dollar',
  clipboardMode: 'latex',
};

/**
 * @param {unknown} value
 * @returns {ClipboardMode}
 */
export function normalizeClipboardMode(value) {
  return value === 'rich' ? 'rich' : 'latex';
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
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/**
 * @param {Partial<ExtensionSettings>} patch
 * @returns {Promise<void>}
 */
export async function saveSettings(patch) {
  await chrome.storage.sync.set(patch);
}

/**
 * @param {(settings: ExtensionSettings) => void} cb
 */
export function watchSettings(cb) {
  if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) return;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    if (!changes.enabled && !changes.delimiterStyle && !changes.clipboardMode) {
      return;
    }
    loadSettings().then(cb);
  });
}
