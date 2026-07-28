import { wrapLatex } from './delimiters.js';
import { findKatexHits } from './sources/katex.js';
import { findMathJaxHits } from './sources/mathjax.js';
import { findMathmlHits } from './sources/mathml.js';
import { findDataAttrHits } from './sources/data-attrs.js';

/**
 * @typedef {import('./delimiters.js').DelimiterStyle} DelimiterStyle
 * @typedef {import('./sources/katex.js').MathHit} MathHit
 */

/**
 * Collect non-overlapping math hits (outermost roots win).
 * @param {ParentNode} scope
 * @returns {MathHit[]}
 */
export function collectMathHits(scope) {
  const katex = findKatexHits(scope);
  const mathjax = findMathJaxHits(scope);
  const mathml = findMathmlHits(scope);

  /** @type {Set<Element>} */
  const claimed = new Set();
  /** @type {MathHit[]} */
  const hits = [];

  const consider = (hit) => {
    if (!(hit.root instanceof Element)) return;
    for (const c of claimed) {
      if (c === hit.root || c.contains(hit.root) || hit.root.contains(c)) {
        if (c.contains(hit.root)) return;
      }
    }
    for (const c of [...claimed]) {
      if (hit.root.contains(c) && c !== hit.root) {
        claimed.delete(c);
        const idx = hits.findIndex((h) => h.root === c);
        if (idx >= 0) hits.splice(idx, 1);
      }
    }
    claimed.add(hit.root);
    hits.push(hit);
  };

  for (const h of katex) consider(h);
  for (const h of mathjax) consider(h);
  for (const h of mathml) consider(h);
  for (const h of findDataAttrHits(scope, claimed)) consider(h);

  return hits;
}

/**
 * Replace math roots in a cloned fragment with delimiter-wrapped text nodes.
 * @param {ParentNode} scope
 * @param {DelimiterStyle} [style='dollar']
 * @returns {number} number of replacements
 */
export function rewriteMathInPlace(scope, style = 'dollar') {
  const hits = collectMathHits(scope);
  for (const hit of hits) {
    const wrapped = wrapLatex(hit.tex, hit.display, style);
    if (!wrapped) continue;
    const textNode = document.createTextNode(wrapped);
    hit.root.replaceWith(textNode);
  }
  return hits.length;
}

/**
 * @param {ParentNode} scope
 * @returns {boolean}
 */
export function selectionHasMath(scope) {
  return collectMathHits(scope).length > 0;
}
