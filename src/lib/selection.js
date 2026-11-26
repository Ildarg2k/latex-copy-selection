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
    frag.appendChild(selection.getRangeAt(i).cloneContents());
  }
  return frag;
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
