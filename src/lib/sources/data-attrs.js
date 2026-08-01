/**
 * @typedef {import('./katex.js').MathHit} MathHit
 */

const ATTRS = [
  'data-math',
  'data-latex',
  'data-tex',
  'data-xpm-latex',
  'data-formula',
  'data-equation',
];

/**
 * @param {Element} el
 * @returns {boolean}
 */
function isDisplayHint(el) {
  const d = (el.getAttribute('data-display') || '').toLowerCase();
  if (d === 'true' || d === 'block' || d === 'display') return true;
  if (
    el.classList?.contains('display') ||
    el.classList?.contains('math-display') ||
    el.classList?.contains('math-block')
  ) {
    return true;
  }
  if (el.getAttribute('display') === 'block') return true;
  return false;
}

/**
 * @param {Element} el
 * @returns {string | null}
 */
function ownTexAttr(el) {
  for (const name of ATTRS) {
    const v = (el.getAttribute(name) || '').trim();
    if (v) return v;
  }
  return null;
}

/**
 * Generic data-* TeX markers + LaTeXML `.ltx_Math` + Gemini/Google XPM.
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

    let tex = ownTexAttr(el);
    if (!tex && el.classList.contains('ltx_Math')) {
      tex = (el.getAttribute('alttext') || '').trim() || null;
    }
    if (!tex) continue;

    // Skip if this looks like a URL, not TeX
    if (/^https?:\/\//i.test(tex)) continue;

    // Gemini / Google XPM: replace the whole copy root (img + MathML + SVG).
    const xpmRoot = el.closest?.('[data-xpm-copy-root]');
    const root = xpmRoot instanceof Element ? xpmRoot : el;
    if (claimed.has(root)) continue;

    const display = isDisplayHint(root) || isDisplayHint(el);

    hits.push({ tex, display, root });
  }
  return hits;
}
