import { cleanupTextNodesInPlace } from './cleanup.js';

/**
 * Clone the current selection into a document fragment.
 * @param {Selection | null} [selection=window.getSelection()]
 * @returns {DocumentFragment | null}
 */
export function cloneSelectionFragment(selection = window.getSelection()) {
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
    return null;
  }
  const frag = document.createDocumentFragment();
  for (let i = 0; i < selection.rangeCount; i++) {
    const range = selection.getRangeAt(i);
    const contents = range.cloneContents();
    if (isInsideCodeBlock(range)) {
      const pre = document.createElement('pre');
      pre.appendChild(contents);
      frag.appendChild(pre);
    } else {
      frag.appendChild(contents);
    }
  }
  return frag;
}

/**
 * `cloneContents()` drops the ancestors of a range, so a selection made inside
 * a code block would lose its `<pre>` and be reflowed as prose.
 * @param {Range} range
 * @returns {boolean}
 */
function isInsideCodeBlock(range) {
  const node = range.commonAncestorContainer;
  const el = node instanceof Element ? node : node.parentElement;
  if (!el) return false;
  if (el.closest('pre')) return true;
  // `<code>` styled as a block without `<pre>`; inline code has no line breaks.
  const code = el.closest('code');
  return Boolean(
    code &&
      range.toString().includes('\n') &&
      getComputedStyle(code).whiteSpace.startsWith('pre')
  );
}

/**
 * Original rich HTML (KaTeX/MathML intact) for LibreOffice / Word-like paste.
 * @param {DocumentFragment} frag
 * @returns {string}
 */
export function serializeRichHtml(frag) {
  cleanupTextNodesInPlace(frag);
  const container = document.createElement('div');
  container.appendChild(frag.cloneNode(true));
  return container.innerHTML;
}
