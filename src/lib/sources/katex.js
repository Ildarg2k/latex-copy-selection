import { stripInvisibleChars } from '../invisible.js';

/**
 * @typedef {{ tex: string, display: boolean, root: Element }} MathHit
 */

/**
 * KaTeX often encodes `\,` / `\:` / `\;` in annotation as `\` + a Unicode
 * space (U+2009 / U+200A / U+205F). A naive `\s+` collapse turns those into
 * broken `\ ` (backslash + ordinary space). Restore TeX spacing commands first.
 *
 * codege.ru (and similar) also inject U+200C into annotation TeX, which splits
 * commands (`\r` + `ightarrow`). Strip those before spacing fixes.
 *
 * @param {string} raw
 * @returns {string}
 */
export function normalizeAnnotationTex(raw) {
  let t = stripInvisibleChars(raw);
  // Restore thin/medium/thick space after a single backslash
  t = t.replace(/\\\u2009/g, '\\,');
  t = t.replace(/\\\u200a/gi, '\\:');
  t = t.replace(/\\\u205f/g, '\\;');
  // KaTeX strict mode rejects U+00A0 and other Unicode spaces inside TeX.
  t = t.replace(/[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/g, ' ');
  // Also: bare thin space right after `(` before `^` (KaTeX `(\,^\circ`)
  t = t.replace(/\(\u2009(?=[\^\\])/g, '(\\,');
  // Collapse newlines / tabs / runs of ordinary ASCII space only — keep `\,`
  t = t.replace(/[\t\r\n]+/g, ' ');
  t = t.replace(/ {2,}/g, ' ');
  return t.trim();
}

/**
 * Read TeX from a MathML annotation if present.
 * @param {ParentNode} root
 * @returns {string | null}
 */
export function texFromAnnotation(root) {
  const annotations = root.querySelectorAll?.('annotation') ?? [];
  for (const ann of annotations) {
    const enc = (ann.getAttribute('encoding') || '').trim().toLowerCase();
    if (
      enc === 'application/x-tex' ||
      enc === 'application/x-latex' ||
      enc === 'text/x-tex'
    ) {
      const tex = normalizeAnnotationTex(ann.textContent || '');
      if (tex) return tex;
    }
  }
  return null;
}

/**
 * @param {Element} el
 * @param {string} selector
 * @returns {boolean}
 */
export function isOutermostMatch(el, selector) {
  const parent = el.parentElement?.closest(selector);
  return !parent || parent === el;
}

/**
 * Prefer Stepik `.math-tex` / display wrapper when present.
 * @param {Element} katexEl
 * @returns {Element}
 */
export function katexReplaceRoot(katexEl) {
  const mathTex = katexEl.closest('.math-tex');
  if (mathTex) return mathTex;
  const display = katexEl.closest('.katex-display');
  return display || katexEl;
}

/**
 * @param {ParentNode} scope
 * @returns {MathHit[]}
 */
export function findKatexHits(scope) {
  /** @type {MathHit[]} */
  const hits = [];
  const nodes = scope.querySelectorAll?.('.katex') ?? [];
  for (const el of nodes) {
    if (!(el instanceof Element)) continue;
    if (!isOutermostMatch(el, '.katex')) continue;
    const tex = texFromAnnotation(el);
    if (!tex) continue;
    const root = katexReplaceRoot(el);
    const display = !!(
      root.classList?.contains('katex-display') ||
      el.closest('.katex-display')
    );
    hits.push({ tex, display, root });
  }
  return hits;
}
