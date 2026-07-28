/**
 * Text selected inside an input/textarea (not available via window.getSelection).
 * @param {Document} [doc]
 * @returns {string}
 */
export function getFormControlCopyText(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc) return '';
  const el = doc.activeElement;
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) {
    return '';
  }
  try {
    const { value, selectionStart: a, selectionEnd: b } = el;
    if (typeof a === 'number' && typeof b === 'number' && b > a) {
      return value.slice(a, b);
    }
  } catch {
    /* some input types throw on selectionStart */
  }
  return '';
}
