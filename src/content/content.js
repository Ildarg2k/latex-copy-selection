import { setAllowCopyActive } from '../lib/allow-copy.js';
import {
  commitSelection,
  getCopyPayload,
  getLiveCopyPayload,
} from '../lib/copy-session.js';
import {
  fieldFromEventTarget,
  findTextFieldAtPoint,
  focusFieldForSelection,
  isTextField,
  textFromField,
} from '../lib/form-copy.js';
import { startFormFieldUnlock } from '../lib/form-unlock.js';
import { installNotionPaste } from '../lib/notion-paste.js';
import {
  DEFAULT_SETTINGS,
  isAllowCopyHost,
  loadSettings,
  watchSettings,
} from '../lib/settings.js';

/** @type {import('../lib/settings.js').ExtensionSettings} */
let settings = { ...DEFAULT_SETTINGS, allowCopyHosts: [] };

const SELECTIONCHANGE_DEBOUNCE_MS = 120;

/** @type {ReturnType<typeof setTimeout> | null} */
let selectionChangeTimer = null;

/**
 * Focus aid only — never commits .value.
 * @param {MouseEvent} e
 */
function focusFieldUnderPointer(e) {
  const fromTarget = fieldFromEventTarget(e.target);
  if (fromTarget) {
    focusFieldForSelection(fromTarget);
    return;
  }
  const fromPoint = findTextFieldAtPoint(document, e.clientX, e.clientY);
  if (fromPoint) focusFieldForSelection(fromPoint);
}

/**
 * @param {import('../lib/settings.js').ExtensionSettings} s
 */
function applyAllowCopy(s) {
  const host = typeof location !== 'undefined' ? location.hostname : '';
  const on = isAllowCopyHost(s.allowCopyHosts, host);
  setAllowCopyActive(on, { unlockClipboard: on && !s.enabled });
}

/**
 * Any frame with a selection publishes; the SW remembers which frame it was.
 * @param {import('../lib/copy-session.js').CopySnapshot | null} snap
 */
function publishSnapshot(snap) {
  if (!snap?.plain) return;
  try {
    chrome.runtime.sendMessage({
      type: 'PUBLISH_COPY_SNAPSHOT',
      snapshot: {
        source: snap.source,
        plain: snap.plain,
        html: snap.html,
        updatedAt: snap.updatedAt,
      },
    });
  } catch {
    /* SW may be asleep; memory snapshot still works in-frame */
  }
}

/**
 * @param {EventTarget | null} [eventTarget]
 */
function writeSelection(eventTarget = null) {
  const snap = commitSelection(settings, eventTarget);
  if (snap) publishSnapshot(snap);
  return snap;
}

function flushSelectionChange() {
  selectionChangeTimer = null;
  writeSelection();
}

function scheduleSelectionChange() {
  if (selectionChangeTimer != null) clearTimeout(selectionChangeTimer);
  selectionChangeTimer = setTimeout(
    flushSelectionChange,
    SELECTIONCHANGE_DEBOUNCE_MS
  );
}

// Always unlock disabled text fields so native selection works.
startFormFieldUnlock();

loadSettings().then((s) => {
  settings = s;
  applyAllowCopy(s);
});
watchSettings((s) => {
  settings = s;
  applyAllowCopy(s);
});

/**
 * Copy writes the formats we set. On web Notion, pasted `$...$` is converted
 * after the paste; see notion-paste.js.
 * @param {ClipboardEvent} e
 * @param {{ plain: string, html: string | null }} payload
 * @returns {boolean}
 */
function writeClipboard(e, { plain, html }) {
  try {
    e.clipboardData.setData('text/plain', plain);
    if (html) e.clipboardData.setData('text/html', html);
  } catch {
    return false;
  }
  e.preventDefault();
  e.stopPropagation();
  e.stopImmediatePropagation();
  return true;
}

/**
 * e2e builds only: what the copy handler decided, readable from the page world.
 * @param {Record<string, unknown>} info
 */
function publishE2eCopyMarker(info) {
  if (typeof __LCS_E2E__ === 'undefined' || !__LCS_E2E__) return;
  document.documentElement?.setAttribute('data-lcs-last-copy', JSON.stringify(info));
}

/**
 * Ctrl+C: live selection only (no memory invent).
 * @param {ClipboardEvent} e
 */
function onCopy(e) {
  if (!settings.enabled || !e.clipboardData) return;
  const payload = getLiveCopyPayload(settings, e.target);
  const wrote = payload?.plain ? writeClipboard(e, payload) : false;
  publishE2eCopyMarker({ wrote, plain: payload?.plain ?? null });
  if (wrote) publishSnapshot(payload);
}

/** Freeze field selection before focus leaves (popup). */
function onFocusOut(e) {
  if (!isTextField(e.target)) return;
  if (!textFromField(e.target)) return;
  if (selectionChangeTimer != null) {
    clearTimeout(selectionChangeTimer);
    selectionChangeTimer = null;
  }
  writeSelection(e.target);
}

/**
 * @param {MouseEvent} e
 */
function onMouseDown(e) {
  focusFieldUnderPointer(e);
}

/**
 * @param {MouseEvent} e
 */
function onMouseUp(e) {
  if (selectionChangeTimer != null) {
    clearTimeout(selectionChangeTimer);
    selectionChangeTimer = null;
  }
  writeSelection(e.target);
}

/**
 * @param {KeyboardEvent} e
 */
function onKeyUp(e) {
  if (selectionChangeTimer != null) {
    clearTimeout(selectionChangeTimer);
    selectionChangeTimer = null;
  }
  writeSelection(e.target);
}

function onSelectionChange() {
  scheduleSelectionChange();
}

installNotionPaste();

window.addEventListener('copy', onCopy, true);
document.addEventListener('focusout', onFocusOut, true);
document.addEventListener('mousedown', onMouseDown, true);
document.addEventListener('mouseup', onMouseUp, true);
document.addEventListener('keyup', onKeyUp, true);
document.addEventListener('selectionchange', onSelectionChange);

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.type !== 'COPY_SELECTION') return undefined;

  try {
    const payload = getCopyPayload(settings);
    if (!payload?.plain) {
      sendResponse({ ok: false, error: 'Nothing selected' });
      return false;
    }
    sendResponse({
      ok: true,
      plain: payload.plain,
      html: payload.html,
      source: payload.source,
      updatedAt: payload.updatedAt,
    });
  } catch (err) {
    sendResponse({
      ok: false,
      error: err instanceof Error ? err.message : 'Copy failed',
    });
  }
  return false;
});
