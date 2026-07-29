import { cleanupText, plainTextToClipboardHtml } from './cleanup.js';
import { buildCopyPayload } from './copy-payload.js';
import {
  getFormControlCopyText,
  isTextField,
  textFromField,
} from './form-copy.js';

/**
 * @typedef {import('./settings.js').ExtensionSettings} ExtensionSettings
 *
 * @typedef {{
 *   source: 'field' | 'dom',
 *   plain: string,
 *   html: string,
 *   updatedAt: number,
 * }} CopySnapshot
 */

/** @type {CopySnapshot | null} */
let memorySnapshot = null;

/**
 * @param {string} plain
 * @param {string} [html]
 * @param {'field' | 'dom'} source
 * @returns {CopySnapshot | null}
 */
function makeSnapshot(plain, html, source) {
  const cleaned = cleanupText(plain);
  if (!cleaned) return null;
  return {
    source,
    plain: cleaned,
    html: html || plainTextToClipboardHtml(cleaned),
    updatedAt: Date.now(),
  };
}

/**
 * @param {CopySnapshot} snap
 * @returns {CopySnapshot}
 */
function store(snap) {
  memorySnapshot = snap;
  return memorySnapshot;
}

/**
 * Live field selection only (non-empty range).
 * @param {EventTarget | null} [eventTarget]
 * @returns {CopySnapshot | null}
 */
export function readLiveFieldPayload(eventTarget = null) {
  const raw = getFormControlCopyText(
    typeof document !== 'undefined' ? document : null,
    eventTarget
  );
  if (!raw) return null;
  return makeSnapshot(raw, plainTextToClipboardHtml(cleanupText(raw)), 'field');
}

/**
 * Live DOM selection payload (page selection only).
 * @param {ExtensionSettings} settings
 * @returns {CopySnapshot | null}
 */
export function readLiveDomPayload(settings) {
  const sel =
    typeof window !== 'undefined' ? window.getSelection?.() ?? null : null;
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
  if (!String(sel).trim()) return null;

  try {
    const payload = buildCopyPayload(settings, {
      cachedFrag: null,
      cachedPlain: '',
    });
    if (!payload?.plain) return null;
    return makeSnapshot(payload.plain, payload.html, 'dom');
  } catch {
    return null;
  }
}

/**
 * Live selection: field range first, else DOM (+ LaTeX rewrite).
 * @param {ExtensionSettings} settings
 * @param {EventTarget | null} [eventTarget]
 * @returns {CopySnapshot | null}
 */
export function readLiveSelection(settings, eventTarget = null) {
  const field =
    readLiveFieldPayload(eventTarget) ||
    (eventTarget == null &&
    isTextField(
      typeof document !== 'undefined' ? document.activeElement : null
    )
      ? readLiveFieldPayload(document.activeElement)
      : null);
  if (field) return field;

  // Focused field with caret: do not steal lingering DOM selection.
  if (
    isTextField(eventTarget) ||
    (eventTarget == null &&
      isTextField(
        typeof document !== 'undefined' ? document.activeElement : null
      ))
  ) {
    return null;
  }

  return readLiveDomPayload(settings);
}

/**
 * Writer: commit whatever is currently selected (field or DOM).
 * Empty live selection → no-op (keeps memory).
 * @param {ExtensionSettings} settings
 * @param {EventTarget | null} [eventTarget]
 * @returns {CopySnapshot | null}
 */
export function commitSelection(settings, eventTarget = null) {
  const snap = readLiveSelection(settings, eventTarget);
  if (!snap) return null;
  return store(snap);
}

/**
 * Writer: commit selected text inside a field (no full-value fallback).
 * @param {EventTarget | null} target
 * @returns {CopySnapshot | null}
 */
export function commitField(target) {
  if (!isTextField(target)) return null;
  const raw = textFromField(target);
  const snap = makeSnapshot(
    raw,
    plainTextToClipboardHtml(cleanupText(raw)),
    'field'
  );
  if (!snap) return null;
  return store(snap);
}

/**
 * Writer: commit from live DOM selection only.
 * @param {ExtensionSettings} settings
 * @returns {CopySnapshot | null}
 */
export function commitDom(settings) {
  const snap = readLiveDomPayload(settings);
  if (!snap) return null;
  return store(snap);
}

/**
 * Ctrl+C path: live selection only (never invent from memory).
 * @param {ExtensionSettings} settings
 * @param {EventTarget | null} [eventTarget]
 * @returns {CopySnapshot | null}
 */
export function getLiveCopyPayload(settings, eventTarget = null) {
  const live = readLiveSelection(settings, eventTarget);
  if (live) store(live);
  return live;
}

/**
 * Popup / COPY_SELECTION: live if any, else durable memory.
 * @param {ExtensionSettings} settings
 * @param {EventTarget | null} [eventTarget]
 * @returns {CopySnapshot | null}
 */
export function getCopyPayload(settings, eventTarget = null) {
  const live = readLiveSelection(settings, eventTarget);
  if (live) {
    store(live);
    return live;
  }
  return memorySnapshot;
}

/**
 * @returns {CopySnapshot | null}
 */
export function getMemorySnapshot() {
  return memorySnapshot;
}

/**
 * Top frame only — avoid iframe session races for one tab key.
 * @param {Window | null} [win]
 * @returns {boolean}
 */
export function shouldPublishSnapshot(win = typeof window !== 'undefined' ? window : null) {
  if (!win) return false;
  try {
    return win === win.top;
  } catch {
    // Cross-origin frame access to .top can throw; still publish from that frame
    // only if we cannot tell — prefer not publishing from nested unknowns.
    return false;
  }
}

/** @internal test helper */
export function _resetCopySessionForTests() {
  memorySnapshot = null;
}
