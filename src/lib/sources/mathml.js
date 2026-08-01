import { isOutermostMatch, texFromAnnotation } from './katex.js';

/**
 * @typedef {import('./katex.js').MathHit} MathHit
 */

/**
 * Standalone MathML (Wikipedia mwe-math, LaTeXML, etc.) — skip trees already
 * owned by KaTeX / MathJax.
 * @param {ParentNode} scope
 * @returns {MathHit[]}
 */
export function findMathmlHits(scope) {
  /** @type {MathHit[]} */
  const hits = [];
  const nodes = scope.querySelectorAll?.('math') ?? [];

  for (const math of nodes) {
    if (!(math instanceof Element)) continue;
    if (
      math.closest(
        '.katex, .katex-display, mjx-container, .MathJax, .MathJax_Display, [data-lcs-mjax-group="1"], [data-xpm-copy-root]'
      )
    ) {
      continue;
    }
    if (!isOutermostMatch(math, 'math')) continue;

    const tex =
      texFromAnnotation(math) ||
      (math.getAttribute('alttext') || '').trim() ||
      null;
    if (!tex) continue;

    const wikiWrap = math.closest('.mwe-math-element, .mwe-math-mathml-inline, .mwe-math-mathml-display');
    const root = wikiWrap || math;
    const display =
      math.getAttribute('display') === 'block' ||
      !!wikiWrap?.classList?.contains('mwe-math-mathml-display') ||
      !!math.closest('.mwe-math-mathml-display');

    hits.push({ tex, display, root });
  }

  return hits;
}
