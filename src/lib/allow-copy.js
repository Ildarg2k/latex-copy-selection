/**
 * Allow copy: unlock page selection / context-menu blockers.
 * Form disabled→readonly lives in form-unlock.js (always on).
 */

const STYLE_ID = 'lcs-allow-copy-style';

/** Selection unlock — copy/cut only when Allow Ctrl+C is off (see unlockClipboard). */
const HANDLER_EVENTS = /** @type {const} */ ([
  'selectstart',
  'contextmenu',
  'dragstart',
]);

/** When Allow Ctrl+C is off, unlock clipboard so the page cannot empty Ctrl+C. */
const CLIPBOARD_EVENTS = /** @type {const} */ (['copy', 'cut']);

const INLINE_PROPS = ['oncontextmenu', 'onselectstart', 'oncopy', 'oncut', 'ondragstart'];

/**
 * Force selection everywhere, including inputs.
 */
export const STYLE_CSS = `
html, body, *, *::before, *::after {
  -webkit-user-select: text !important;
  user-select: text !important;
}
[unselectable] {
  -webkit-user-select: text !important;
  user-select: text !important;
}
`.trim();

/** @type {boolean} */
let active = false;
/** @type {boolean} */
let unlockClipboard = false;
/** @type {MutationObserver | null} */
let observer = null;

/**
 * @param {Event} e
 */
function unlockHandler(e) {
  e.stopPropagation();
}

/**
 * @param {Element | Document} node
 */
function clearInlineHandlers(node) {
  for (const prop of INLINE_PROPS) {
    if (node instanceof Element && node.hasAttribute(prop)) {
      node.removeAttribute(prop);
    }
    try {
      // @ts-expect-error dynamic handler props
      node[prop] = null;
    } catch {
      /* ignore */
    }
  }
}

function clearRootHandlers() {
  clearInlineHandlers(document);
  if (document.documentElement) clearInlineHandlers(document.documentElement);
  if (document.body) clearInlineHandlers(document.body);
}

function injectStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = STYLE_CSS;
  const parent = document.documentElement || document.head || document.body;
  if (parent) parent.appendChild(style);
}

function removeStyle() {
  document.getElementById(STYLE_ID)?.remove();
}

function addSelectionListeners() {
  for (const type of HANDLER_EVENTS) {
    document.addEventListener(type, unlockHandler, true);
    window.addEventListener(type, unlockHandler, true);
  }
}

function removeSelectionListeners() {
  for (const type of HANDLER_EVENTS) {
    document.removeEventListener(type, unlockHandler, true);
    window.removeEventListener(type, unlockHandler, true);
  }
}

function addClipboardListeners() {
  for (const type of CLIPBOARD_EVENTS) {
    document.addEventListener(type, unlockHandler, true);
    window.addEventListener(type, unlockHandler, true);
  }
}

function removeClipboardListeners() {
  for (const type of CLIPBOARD_EVENTS) {
    document.removeEventListener(type, unlockHandler, true);
    window.removeEventListener(type, unlockHandler, true);
  }
}

function syncClipboardUnlock(want) {
  if (want === unlockClipboard) return;
  if (unlockClipboard) removeClipboardListeners();
  unlockClipboard = want;
  if (unlockClipboard) addClipboardListeners();
}

function startObserver() {
  if (observer || !document.documentElement) return;
  observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === 'attributes' && m.target instanceof Element) {
        clearInlineHandlers(m.target);
        continue;
      }
      for (const node of m.addedNodes) {
        if (!(node instanceof Element)) continue;
        clearInlineHandlers(node);
        for (const el of node.querySelectorAll('*')) {
          for (const prop of INLINE_PROPS) {
            if (el.hasAttribute(prop)) {
              clearInlineHandlers(el);
              break;
            }
          }
        }
      }
    }
  });
  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: [...INLINE_PROPS],
  });
}

function stopObserver() {
  observer?.disconnect();
  observer = null;
}

/**
 * Enable or disable allow-copy unlock on this document.
 * @param {boolean} on
 * @param {{ unlockClipboard?: boolean }} [opts]
 */
export function setAllowCopyActive(on, { unlockClipboard: wantClip = false } = {}) {
  if (on) {
    if (active) {
      clearRootHandlers();
      syncClipboardUnlock(wantClip);
      return;
    }
    active = true;
    injectStyle();
    clearRootHandlers();
    addSelectionListeners();
    syncClipboardUnlock(wantClip);
    startObserver();
    return;
  }
  if (!active) return;
  active = false;
  removeSelectionListeners();
  syncClipboardUnlock(false);
  stopObserver();
  removeStyle();
}

/**
 * @returns {boolean}
 */
export function isAllowCopyActive() {
  return active;
}

// Re-export form unlock helpers for existing tests / callers
export {
  isCopyableTextControl,
  restoreDisabledTextControls,
  unlockDisabledTextControl,
  unlockDisabledTextControlsIn,
} from './form-unlock.js';
