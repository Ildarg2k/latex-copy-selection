/**
 * @typedef {import('./katex.js').MathHit} MathHit
 */

const ATTRS = ['data-math', 'data-latex', 'data-tex'];

/**
 * @param {Element} el
 * @returns {boolean}
 */
function isDisplayHint(el) {
  const d = (el.getAttribute('data-display') || '').toLowerCase();
  if (d === 'true' || d === 'block' || d === 'display') return true;
  if (el.classList?.contains('display') || el.classList?.contains('math-display')) return true;
  if (el.getAttribute('display') === 'block') return true;
  return false;
}

/**
 * Generic data-* TeX markers + LaTeXML `.ltx_Math` (skip KaTeX/MathJax trees).
 * @param {ParentNode} scope
 * @param {Set<Element>} claimed
 * @returns {MathHit[]}
 */
export function findDataAttrHits(scope, claimed) {
  /** @type {MathHit[]} */
  const hits = [];
  const selector = [...ATTRS.map((a) => `[${a}]`), '.ltx_Math[data-latex]', 'math.ltx_Math'].join(
    ','
  );
  const nodes = scope.querySelectorAll?.(selector) ?? [];

  for (const el of nodes) {
    if (!(el instanceof Element)) continue;
    if (claimed.has(el)) continue;
    if (
      el.closest(
        '.katex, .katex-display, mjx-container, .MathJax, .MathJax_Display, [data-lcs-mjax-group="1"]'
      )
    ) {
      if (
        el.classList.contains('katex') ||
        el.closest('.katex') ||
        el.tagName.toLowerCase() === 'mjx-container' ||
        el.classList.contains('MathJax')
      ) {
        continue;
      }
    }

    let tex = null;
    for (const name of ATTRS) {
      const v = el.getAttribute(name);
      if (v && v.trim()) {
        tex = v.trim();
        break;
      }
    }
    if (!tex && el.classList.contains('ltx_Math')) {
      tex = (el.getAttribute('alttext') || '').trim() || null;
    }
    if (!tex) continue;

    // Skip if this looks like a URL, not TeX
    if (/^https?:\/\//i.test(tex)) continue;

    hits.push({ tex, display: isDisplayHint(el), root: el });
  }
  return hits;
}
