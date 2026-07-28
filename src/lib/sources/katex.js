/**
 * @typedef {{ tex: string, display: boolean, root: Element }} MathHit
 */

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
      const tex = (ann.textContent || '').replace(/\s+/g, ' ').trim();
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
