/**
 * Always-on unlock: disabled text controls → readonly so native selection works.
 * Independent of Allow copy (page blockers).
 */

const WAS_DISABLED_ATTR = 'data-lcs-was-disabled';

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

/** @type {MutationObserver | null} */
let observer = null;
/** @type {boolean} */
let active = false;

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
 * Restore fields we unlocked (tests / teardown).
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

function startObserver() {
  if (observer || typeof document === 'undefined' || !document.documentElement) {
    return;
  }
  observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === 'attributes' && m.target instanceof Element) {
        if (m.attributeName === 'disabled') {
          unlockDisabledTextControl(m.target);
        }
        continue;
      }
      for (const node of m.addedNodes) {
        if (!(node instanceof Element)) continue;
        unlockDisabledTextControlsIn(node);
      }
    }
  });
  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['disabled'],
  });
}

function stopObserver() {
  observer?.disconnect();
  observer = null;
}

/**
 * Start always-on form field unlock for this document.
 */
export function startFormFieldUnlock() {
  if (typeof document === 'undefined') return;
  if (active) {
    unlockDisabledTextControlsIn(document);
    return;
  }
  active = true;
  unlockDisabledTextControlsIn(document);
  startObserver();
}

/**
 * Stop unlock observer and restore (tests).
 */
export function stopFormFieldUnlock() {
  if (!active) return;
  active = false;
  stopObserver();
  restoreDisabledTextControls();
}

/**
 * @returns {boolean}
 */
export function isFormFieldUnlockActive() {
  return active;
}

export { WAS_DISABLED_ATTR };
