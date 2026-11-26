import { buildCopyPayload, payloadFromText } from './copy-payload.js';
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
 *   html: string | null,
 *   updatedAt: number,
 * }} CopySnapshot
 */

/** @type {CopySnapshot | null} */
let memorySnapshot = null;

/**
 * @param {import('./render.js').ClipboardPayload | null} payload
 * @param {'field' | 'dom'} source
 * @returns {CopySnapshot | null}
 */
function makeSnapshot(payload, source) {
  if (!payload?.plain) return null;
  return { source, plain: payload.plain, html: payload.html, updatedAt: Date.now() };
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
 * @param {ExtensionSettings} settings
 * @param {EventTarget | null} [eventTarget]
 * @returns {CopySnapshot | null}
 */
export function readLiveFieldPayload(settings, eventTarget = null) {
  const raw = getFormControlCopyText(
    typeof document !== 'undefined' ? document : null,
    eventTarget
  );
  if (!raw) return null;
  return makeSnapshot(payloadFromText(raw, settings), 'field');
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
    return makeSnapshot(buildCopyPayload(settings, sel), 'dom');
  } catch {
    return null;
  }
}

/**
 * Live selection: field range first, else DOM.
 * @param {ExtensionSettings} settings
 * @param {EventTarget | null} [eventTarget]
 * @returns {CopySnapshot | null}
 */
export function readLiveSelection(settings, eventTarget = null) {
  const active = typeof document !== 'undefined' ? document.activeElement : null;
  const field =
    readLiveFieldPayload(settings, eventTarget) ||
    (eventTarget == null && isTextField(active)
      ? readLiveFieldPayload(settings, active)
      : null);
  if (field) return field;

  // Focused field with caret: do not steal lingering DOM selection.
  if (isTextField(eventTarget) || (eventTarget == null && isTextField(active))) {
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
 * @param {ExtensionSettings} settings
 * @param {EventTarget | null} target
 * @returns {CopySnapshot | null}
 */
export function commitField(settings, target) {
  if (!isTextField(target)) return null;
  const snap = makeSnapshot(payloadFromText(textFromField(target), settings), 'field');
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
  if (live) return store(live);
  return memorySnapshot;
}

/**
 * @returns {CopySnapshot | null}
 */
export function getMemorySnapshot() {
  return memorySnapshot;
}

/** @internal test helper */
export function _resetCopySessionForTests() {
  memorySnapshot = null;
}
