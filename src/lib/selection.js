import {
  cleanupText,
  cleanupTextNodesInPlace,
  removeEmptyNbspWrappers,
} from './cleanup.js';
import { rewriteMathInPlace, selectionHasMath } from './extract.js';

/**
 * @typedef {import('./delimiters.js').DelimiterStyle} DelimiterStyle
 */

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
    frag.appendChild(selection.getRangeAt(i).cloneContents());
  }
  return frag;
}

/**
 * @param {DocumentFragment} frag
 * @returns {DocumentFragment}
 */
function cloneFragment(frag) {
  return /** @type {DocumentFragment} */ (frag.cloneNode(true));
}

/**
 * LaTeX-rewritten plain text for Markdown / Obsidian / Overleaf.
 * @param {DocumentFragment} frag
 * @returns {string}
 */
export function serializePlain(frag) {
  removeEmptyNbspWrappers(frag);
  const container = document.createElement('div');
  container.appendChild(frag.cloneNode(true));
  return cleanupText(container.innerText || container.textContent || '');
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

/**
 * @deprecated Use serializePlain; kept for older tests that expect `{ plain, html }`.
 * After math rewrite, both fields are LaTeX-oriented (html is not rich).
 * @param {DocumentFragment} frag
 * @returns {{ plain: string, html: string }}
 */
export function serializeFragment(frag) {
  const plain = serializePlain(frag);
  return { plain, html: plain };
}

/**
 * Build clipboard payloads from the current selection.
 * - text/plain → LaTeX delimiters
 * - text/html → original rich markup (so LibreOffice can parse math)
 *
 * @param {object} opts
 * @param {DelimiterStyle} [opts.style='dollar']
 * @param {Selection | null} [opts.selection]
 * @param {ParentNode | null} [opts.root] — test helper: use this DOM instead of window selection
 * @returns {{ plain: string, html: string } | null} null if no math / empty
 */
export function buildClipboardFromSelection({
  style = 'dollar',
  selection = typeof window !== 'undefined' ? window.getSelection() : null,
  root = null,
} = {}) {
  /** @type {DocumentFragment | null} */
  let frag = null;
  if (root) {
    frag = document.createDocumentFragment();
    const clone = /** @type {ParentNode} */ (root.cloneNode(true));
    while (clone.firstChild) frag.appendChild(clone.firstChild);
  } else {
    frag = cloneSelectionFragment(selection);
  }
  if (!frag) return null;
  if (!selectionHasMath(frag)) return null;

  const richFrag = cloneFragment(frag);
  rewriteMathInPlace(frag, style);
  const plain = serializePlain(frag);
  const html = serializeRichHtml(richFrag);
  if (!plain) return null;
  return { plain, html };
}
