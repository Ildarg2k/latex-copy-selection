import {
  buildClipboardFromSelection,
  cloneSelectionFragment,
  serializePlain,
  serializeRichHtml,
} from '../lib/selection.js';
import { rewriteMathInPlace, selectionHasMath } from '../lib/extract.js';
import { DEFAULT_SETTINGS, loadSettings, watchSettings } from '../lib/settings.js';

/** @type {import('../lib/settings.js').ExtensionSettings} */
let settings = { ...DEFAULT_SETTINGS };

/** @type {DocumentFragment | null} */
let cachedFrag = null;
/** @type {string} */
let cachedPlain = '';

loadSettings().then((s) => {
  settings = s;
});
watchSettings((s) => {
  settings = s;
});

function cacheSelection() {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return;
  const frag = cloneSelectionFragment(selection);
  if (!frag) return;
  cachedFrag = frag;
  cachedPlain = selection.toString();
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
function buildLatexPayload() {
  if (hasLiveSelection()) {
    const live = buildClipboardFromSelection({
      style: settings.delimiterStyle,
    });
    if (live) return live;
    const plain = window.getSelection()?.toString() || '';
    if (!plain) return null;
    return { plain, html: plain };
  }

  if (cachedFrag && selectionHasMath(cachedFrag)) {
    const frag = /** @type {DocumentFragment} */ (cachedFrag.cloneNode(true));
    const richFrag = /** @type {DocumentFragment} */ (cachedFrag.cloneNode(true));
    rewriteMathInPlace(frag, settings.delimiterStyle);
    const plain = serializePlain(frag);
    const html = serializeRichHtml(richFrag);
    if (plain) return { plain, html };
  }

  if (cachedPlain) return { plain: cachedPlain, html: cachedPlain };
  return null;
}

/**
 * @returns {{ plain: string, html: string } | null}
 */
function buildRichPayload() {
  const selection = window.getSelection();
  const frag = hasLiveSelection()
    ? cloneSelectionFragment(selection)
    : cachedFrag
      ? /** @type {DocumentFragment} */ (cachedFrag.cloneNode(true))
      : null;
  const plain = hasLiveSelection()
    ? selection?.toString() || ''
    : cachedPlain;

  if (!plain && !frag) return null;
  const html = frag ? serializeRichHtml(frag) : plain;
  return { plain: plain || html, html };
}

/**
 * @param {ClipboardEvent} e
 */
function onCopy(e) {
  if (!settings.enabled) return;
  // Rich/Office: leave the browser clipboard alone (LibreOffice-friendly).
  if (settings.clipboardMode === 'rich') return;
  if (!e.clipboardData) return;

  let payload;
  try {
    payload = buildClipboardFromSelection({
      style: settings.delimiterStyle,
    });
  } catch {
    return;
  }
  if (!payload) return;

  e.preventDefault();
  e.clipboardData.setData('text/plain', payload.plain);
  e.clipboardData.setData('text/html', payload.html);
}

document.addEventListener('copy', onCopy, true);
document.addEventListener('mouseup', cacheSelection, true);
document.addEventListener('keyup', cacheSelection, true);
document.addEventListener('selectionchange', cacheSelection);

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.type !== 'COPY_SELECTION') return undefined;
  if (!settings.enabled) {
    sendResponse({ ok: false, error: 'Extension is disabled' });
    return false;
  }

  try {
    const payload =
      settings.clipboardMode === 'rich' ? buildRichPayload() : buildLatexPayload();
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
