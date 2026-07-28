/**
 * Strip Stepik soft-lock prompts and tidy invisible/empty noise from copied text.
 * @param {string} text
 * @returns {string}
 */
export function cleanupText(text) {
  let t = cleanupSoftLockAndZwsp(String(text ?? ''));

  // NBSP → space; all newlines (incl. false paragraph breaks from KaTeX chrome) → space
  t = t.replace(/\u00a0/g, ' ');
  t = t.replace(/\n+/g, ' ');
  t = t.replace(/[ \t]{2,}/g, ' ');

  return t.trim();
}

/**
 * Escape plain text for text/html clipboard so rich editors get LaTeX prose, not KaTeX DOM.
 * @param {string} plain
 * @returns {string}
 */
export function plainTextToClipboardHtml(plain) {
  const esc = String(plain ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  // Newlines are normally collapsed in cleanupText; keep a safe fallback
  return esc.replace(/\n+/g, '<br>');
}

/**
 * Soft-lock + ZWSP only (safe for individual DOM text nodes in rich HTML).
 * @param {string} text
 * @returns {string}
 */
export function cleanupSoftLockAndZwsp(text) {
  let t = String(text ?? '');

  t = t.replace(/[\u200b\u200c\u200d\ufeff]/g, '');

  t = t.replace(
    /откройте[\s\u00a0]*https?:\/\/(?:www\.)?stepik\.org\/lesson\S*/gi,
    ''
  );
  t = t.replace(
    /откройтеhttps?:\/\/(?:www\.)?stepik\.org\/lesson\S*/gi,
    ''
  );

  t = t.replace(/https?:\/\/(?:www\.)?stepik\.org\/lesson\S*/gi, (url, offset, whole) => {
    const before = whole.slice(Math.max(0, offset - 20), offset);
    if (/откройте\s*$/i.test(before)) return '';
    return url;
  });

  return t;
}

/**
 * Clean soft-lock / ZWSP in text nodes only; leave math element trees intact.
 * @param {ParentNode} root
 */
export function cleanupTextNodesInPlace(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  /** @type {Text[]} */
  const nodes = [];
  let n = walker.nextNode();
  while (n) {
    nodes.push(/** @type {Text} */ (n));
    n = walker.nextNode();
  }
  for (const textNode of nodes) {
    // Skip text inside math chrome so we never alter annotations / mjx internals
    const parent = textNode.parentElement;
    if (
      parent?.closest?.(
        '.katex, .katex-display, mjx-container, .MathJax, .MathJax_Display, math, annotation'
      )
    ) {
      continue;
    }
    const next = cleanupSoftLockAndZwsp(textNode.nodeValue || '');
    if (next !== textNode.nodeValue) {
      textNode.nodeValue = next;
    }
  }
}

/**
 * Remove empty elements that only contain NBSP/whitespace (in-place on a fragment/root).
 * @param {ParentNode} root
 */
export function removeEmptyNbspWrappers(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
  /** @type {Element[]} */
  const doomed = [];
  let node = /** @type {Element | null} */ (walker.nextNode());
  while (node) {
    const text = (node.textContent || '').replace(/[\u00a0\s]/g, '');
    if (!text && !node.querySelector('img, svg, video, iframe, canvas, math')) {
      if (!node.matches?.('br, hr, img, svg, wbr')) {
        doomed.push(node);
      }
    }
    node = /** @type {Element | null} */ (walker.nextNode());
  }
  doomed.sort((a, b) => (a.contains(b) ? 1 : b.contains(a) ? -1 : 0));
  for (const el of doomed) {
    if (el.isConnected || root.contains(el)) {
      el.remove();
    }
  }
}
