/**
 * @param {EventTarget | null | undefined} el
 * @returns {el is HTMLInputElement | HTMLTextAreaElement}
 */
function isTextField(el) {
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
}

/**
 * Resolve a text field from an event target (self or closest).
 * @param {EventTarget | null | undefined} t
 * @returns {HTMLInputElement | HTMLTextAreaElement | null}
 */
export function fieldFromEventTarget(t) {
  if (isTextField(t)) return t;
  if (t instanceof Element) {
    const el = t.closest('input, textarea');
    if (isTextField(el)) return el;
  }
  return null;
}

/**
 * @param {HTMLInputElement | HTMLTextAreaElement} el
 * @returns {boolean}
 */
function fieldHasValue(el) {
  try {
    return Boolean(el.value);
  } catch {
    return false;
  }
}

/**
 * @param {DOMRect} rect
 * @param {number} x
 * @param {number} y
 * @param {number} [pad=2]
 */
function rectContains(rect, x, y, pad = 2) {
  return (
    x >= rect.left - pad &&
    x <= rect.right + pad &&
    y >= rect.top - pad &&
    y <= rect.bottom + pad
  );
}

/**
 * Prefer non-empty .value among candidate fields (for hit-test / focus only).
 * @param {Iterable<Element>} candidates
 * @returns {HTMLInputElement | HTMLTextAreaElement | null}
 */
function pickTextField(candidates) {
  /** @type {HTMLInputElement | HTMLTextAreaElement | null} */
  let fallback = null;
  for (const el of candidates) {
    if (!isTextField(el)) continue;
    if (fieldHasValue(el)) return el;
    if (!fallback) fallback = el;
  }
  return fallback;
}

/**
 * Hit-test under overlays (focus aid). Does not imply a copy payload.
 *
 * @param {Document | null} [doc]
 * @param {number} x
 * @param {number} y
 * @returns {HTMLInputElement | HTMLTextAreaElement | null}
 */
export function findTextFieldAtPoint(
  doc = typeof document !== 'undefined' ? document : null,
  x,
  y
) {
  if (!doc) return null;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;

  try {
    if (typeof doc.elementsFromPoint === 'function') {
      const fromStack = pickTextField(doc.elementsFromPoint(x, y));
      if (fromStack) return fromStack;
    }
  } catch {
    /* fall through to geometric */
  }

  try {
    /** @type {HTMLInputElement | HTMLTextAreaElement[]} */
    const hits = [];
    for (const el of doc.querySelectorAll('input, textarea')) {
      if (!isTextField(el)) continue;
      let rect;
      try {
        rect = el.getBoundingClientRect();
      } catch {
        continue;
      }
      if (rect.width <= 0 || rect.height <= 0) continue;
      if (rectContains(rect, x, y)) hits.push(el);
    }
    return pickTextField(hits);
  } catch {
    return null;
  }
}

/**
 * Selected text inside a field only. Collapsed caret → "".
 * @param {HTMLInputElement | HTMLTextAreaElement} el
 * @returns {string}
 */
export function textFromField(el) {
  try {
    const { value, selectionStart: a, selectionEnd: b } = el;
    if (typeof a === 'number' && typeof b === 'number' && b > a) {
      return value.slice(a, b);
    }
    return '';
  } catch {
    return '';
  }
}

/**
 * Text currently selected in an input/textarea (not via window.getSelection).
 *
 * @param {Document | null} [doc]
 * @param {EventTarget | null} [eventTarget]
 * @returns {string}
 */
export function getFormControlCopyText(
  doc = typeof document !== 'undefined' ? document : null,
  eventTarget = null
) {
  if (!doc) return '';

  const direct = isTextField(eventTarget)
    ? eventTarget
    : isTextField(doc.activeElement)
      ? doc.activeElement
      : null;

  if (direct) {
    const t = textFromField(direct);
    if (t) return t;
  }

  return '';
}

/**
 * Focus a field under an overlay so native selection gestures can start.
 * @param {HTMLInputElement | HTMLTextAreaElement} field
 */
export function focusFieldForSelection(field) {
  try {
    if (typeof field.focus === 'function') {
      field.focus({ preventScroll: true });
    }
  } catch {
    try {
      field.focus();
    } catch {
      /* ignore */
    }
  }
}

export { isTextField };
