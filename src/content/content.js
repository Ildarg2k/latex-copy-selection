import { setAllowCopyActive } from '../lib/allow-copy.js';
import { cleanupText, plainTextToClipboardHtml } from '../lib/cleanup.js';
import { getFormControlCopyText } from '../lib/form-copy.js';
import { cloneSelectionFragment } from '../lib/selection.js';
import { buildCopyPayload } from '../lib/copy-payload.js';
import {
  DEFAULT_SETTINGS,
  isAllowCopyHost,
  loadSettings,
  watchSettings,
} from '../lib/settings.js';

/** @type {import('../lib/settings.js').ExtensionSettings} */
let settings = { ...DEFAULT_SETTINGS, allowCopyHosts: [] };

/** @type {DocumentFragment | null} */
let cachedFrag = null;
/** @type {string} */
let cachedPlain = '';

/**
 * @param {import('../lib/settings.js').ExtensionSettings} s
 */
function applyAllowCopy(s) {
  const host = typeof location !== 'undefined' ? location.hostname : '';
  const on = isAllowCopyHost(s.allowCopyHosts, host);
  // Clipboard unlock only when Allow Ctrl+C is off — otherwise capture stopPropagation
  // would prevent our window-bubble handler from running.
  setAllowCopyActive(on, { unlockClipboard: on && !s.enabled });
}

loadSettings().then((s) => {
  settings = s;
  applyAllowCopy(s);
});
watchSettings((s) => {
  settings = s;
  applyAllowCopy(s);
});

function cacheSelection() {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return;
  // Empty toString with a live range is often a form control — do not clobber cache.
  const plain = selection.toString();
  if (!plain) return;
  const frag = cloneSelectionFragment(selection);
  if (!frag) return;
  cachedFrag = frag;
  cachedPlain = plain;
}

/**
 * @returns {boolean}
 */
function hasLiveSelection() {
  const selection = window.getSelection();
  return Boolean(selection && selection.rangeCount > 0 && !selection.isCollapsed);
}

/**
 * @returns {{ plain: string, html: string } | null}
 */
function lastResortPayload() {
  const fromInput = getFormControlCopyText();
  const selection = window.getSelection();
  const raw =
    fromInput ||
    (selection && !selection.isCollapsed ? selection.toString() : '') ||
    cachedPlain ||
    '';
  const plain = cleanupText(raw);
  if (!plain) return null;
  return { plain, html: plainTextToClipboardHtml(plain) };
}

/**
 * @param {string} plain
 * @param {ClipboardEvent} e
 * @returns {boolean}
 */
function writeClipboard(e, plain, html) {
  try {
    e.clipboardData.setData('text/plain', plain);
  } catch {
    return false;
  }
  try {
    e.clipboardData.setData('text/html', html || plain);
  } catch {
    /* plain already set */
  }
  e.preventDefault();
  return true;
}

/**
 * @param {ClipboardEvent} e
 */
function onCopy(e) {
  if (!settings.enabled) return;
  if (!e.clipboardData) return;

  // Input/textarea selection is not in window.getSelection()
  const fromInput = getFormControlCopyText();
  if (fromInput) {
    const plain = cleanupText(fromInput);
    if (plain) {
      writeClipboard(e, plain, plainTextToClipboardHtml(plain));
      return;
    }
  }

  if (!hasLiveSelection() && !cachedPlain && !cachedFrag) return;

  /** @type {{ plain: string, html: string } | null} */
  let payload = null;
  try {
    payload = buildCopyPayload(settings, { cachedFrag, cachedPlain });
  } catch {
    payload = null;
  }
  if (!payload?.plain) {
    payload = lastResortPayload();
  }
  if (!payload?.plain) return;

  writeClipboard(e, payload.plain, payload.html || payload.plain);
}

// window bubble runs last in the event path — overwrites site attribution / empty preventDefault
window.addEventListener('copy', onCopy, false);
document.addEventListener('mouseup', cacheSelection, true);
document.addEventListener('keyup', cacheSelection, true);
document.addEventListener('selectionchange', cacheSelection);

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.type !== 'COPY_SELECTION') return undefined;

  try {
    const fromInput = getFormControlCopyText();
    if (fromInput) {
      const plain = cleanupText(fromInput);
      if (plain) {
        sendResponse({
          ok: true,
          plain,
          html: plainTextToClipboardHtml(plain),
        });
        return false;
      }
    }

    let payload = buildCopyPayload(settings, { cachedFrag, cachedPlain });
    if (!payload?.plain) {
      payload = lastResortPayload();
    }
    if (!payload?.plain) {
      sendResponse({ ok: false, error: 'Nothing selected' });
      return false;
    }
    sendResponse({ ok: true, plain: payload.plain, html: payload.html });
  } catch (err) {
    sendResponse({
      ok: false,
      error: err instanceof Error ? err.message : 'Copy failed',
    });
  }
  return false;
});
