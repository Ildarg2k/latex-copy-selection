const STYLE_ID = 'lcs-allow-copy-style';
const WAS_DISABLED_ATTR = 'data-lcs-was-disabled';

/** Selection unlock — copy/cut only when Allow Ctrl+C is off (see unlockClipboard). */
const HANDLER_EVENTS = /** @type {const} */ ([
  'selectstart',
  'contextmenu',
  'dragstart',
]);

/** When Allow Ctrl+C is off, unlock clipboard so the page cannot empty Ctrl+C. */
const CLIPBOARD_EVENTS = /** @type {const} */ (['copy', 'cut']);

const INLINE_PROPS = ['oncontextmenu', 'onselectstart', 'oncopy', 'oncut', 'ondragstart'];

/** Input types whose `.value` is meaningful to copy as text. */
const COPYABLE_INPUT_TYPES = new Set([
  '',
  'text',
  'search',
  'number',
  'email',
  'url',
  'tel',
  'password',
]);

/**
 * Force selection everywhere, including inputs (needed to copy disabled quiz fields).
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
 * @param {Element} el
 * @returns {boolean}
 */
export function isCopyableTextControl(el) {
  if (el instanceof HTMLTextAreaElement) return true;
  if (!(el instanceof HTMLInputElement)) return false;
  const t = String(el.getAttribute('type') ?? el.type ?? 'text').toLowerCase();
  return COPYABLE_INPUT_TYPES.has(t);
}

/**
 * disabled → readonly so the value can be focused, selected, and copied.
 * @param {Element} el
 */
export function unlockDisabledTextControl(el) {
  if (!isCopyableTextControl(el)) return;
  const control = /** @type {HTMLInputElement | HTMLTextAreaElement} */ (el);
  if (!(control.disabled || control.hasAttribute('disabled'))) return;
  control.removeAttribute('disabled');
  control.disabled = false;
  control.setAttribute('readonly', '');
  control.readOnly = true;
  control.setAttribute(WAS_DISABLED_ATTR, '1');
}

/**
 * @param {ParentNode | Element | Document} root
 */
export function unlockDisabledTextControlsIn(root) {
  if (root instanceof Element && isCopyableTextControl(root)) {
    unlockDisabledTextControl(root);
  }
  const scope = /** @type {ParentNode} */ (root);
  if (typeof scope.querySelectorAll !== 'function') return;
  for (const el of scope.querySelectorAll('input, textarea')) {
    unlockDisabledTextControl(el);
  }
}

/**
 * Restore fields we unlocked when Allow copy turns off.
 */
export function restoreDisabledTextControls() {
  if (typeof document === 'undefined') return;
  for (const el of document.querySelectorAll(`[${WAS_DISABLED_ATTR}]`)) {
    const control = /** @type {HTMLInputElement | HTMLTextAreaElement} */ (el);
    control.removeAttribute(WAS_DISABLED_ATTR);
    control.removeAttribute('readonly');
    control.readOnly = false;
    control.setAttribute('disabled', '');
    control.disabled = true;
  }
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
        if (m.attributeName === 'disabled') {
          unlockDisabledTextControl(m.target);
        } else {
          clearInlineHandlers(m.target);
        }
        continue;
      }
      for (const node of m.addedNodes) {
        if (!(node instanceof Element)) continue;
        clearInlineHandlers(node);
        unlockDisabledTextControlsIn(node);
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
    attributeFilter: [...INLINE_PROPS, 'disabled'],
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
 *   When Allow Ctrl+C is off, pass unlockClipboard:true so capture-phase stopPropagation
 *   lets the browser default Ctrl+C run. When Allow Ctrl+C is on, leave false — otherwise
 *   capture stopPropagation would block our window-bubble handler.
 */
export function setAllowCopyActive(on, { unlockClipboard: wantClip = false } = {}) {
  if (on) {
    if (active) {
      clearRootHandlers();
      unlockDisabledTextControlsIn(document);
      syncClipboardUnlock(wantClip);
      return;
    }
    active = true;
    injectStyle();
    clearRootHandlers();
    unlockDisabledTextControlsIn(document);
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
  restoreDisabledTextControls();
  removeStyle();
}

/**
 * @returns {boolean}
 */
export function isAllowCopyActive() {
  return active;
}
