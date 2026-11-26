import { cleanupText, plainTextToClipboardHtml } from './cleanup.js';
import { renderSelection } from './render.js';
import { extractSegments } from './segments.js';
import { cloneSelectionFragment } from './selection.js';

/**
 * @typedef {import('./settings.js').ExtensionSettings} ExtensionSettings
 * @typedef {import('./render.js').ClipboardPayload} ClipboardPayload
 */

/**
 * @param {DocumentFragment} frag
 * @param {ExtensionSettings} settings
 * @returns {ClipboardPayload | null}
 */
export function payloadFromFragment(frag, settings) {
  return renderSelection(extractSegments(frag), {
    target: settings.target,
    delimiterStyle: settings.delimiterStyle,
  });
}

/**
 * Plain text that did not come from a DOM range (form fields, empty clones).
 * @param {string} raw
 * @param {ExtensionSettings} settings
 * @returns {ClipboardPayload | null}
 */
export function payloadFromText(raw, settings) {
  const plain = cleanupText(raw);
  if (!plain) return null;
  return {
    plain,
    html: settings.target === 'notion' ? null : plainTextToClipboardHtml(plain),
  };
}

/**
 * @param {ExtensionSettings} settings
 * @param {Selection | null} [selection]
 * @returns {ClipboardPayload | null}
 */
export function buildCopyPayload(
  settings,
  selection = typeof window !== 'undefined' ? window.getSelection() : null
) {
  const frag = cloneSelectionFragment(selection);
  if (frag) {
    const payload = payloadFromFragment(frag, settings);
    if (payload) return payload;
  }
  return payloadFromText(selection?.toString() || '', settings);
}
