import { stripInvisibleChars } from './invisible.js';

/**
 * Strip Stepik soft-lock prompts and tidy invisible/empty noise from copied text.
 * @param {string} text
 * @returns {string}
 */
export function cleanupText(text) {
  let t = cleanupSoftLockAndZwsp(String(text ?? ''));

  // NBSP → space; all newlines (incl. false paragraph breaks from KaTeX chrome) → space
  t = t.replace(/\u00a0/g, ' ');
  t = t.replace(/[\t\r\n]+/g, ' ');
  t = t.replace(/[ \t]{2,}/g, ' ');

  return t.trim();
}

/**
 * Escape plain text for a text/html clipboard entry.
 * @param {string} plain
 * @returns {string}
 */
export function plainTextToClipboardHtml(plain) {
  return escapeHtml(plain).replace(/\n+/g, '<br>');
}

/**
 * @param {string} text
 * @returns {string}
 */
export function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Soft-lock + ZWSP only (safe for individual DOM text nodes in rich HTML).
 * @param {string} text
 * @returns {string}
 */
export function cleanupSoftLockAndZwsp(text) {
  let t = stripInvisibleChars(text);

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
