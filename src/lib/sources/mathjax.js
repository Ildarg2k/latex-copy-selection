import { texFromAnnotation } from './katex.js';

/**
 * @typedef {import('./katex.js').MathHit} MathHit
 */

/**
 * @param {Element} el
 * @returns {string | null}
 */
function texFromDataAttrs(el) {
  for (const name of ['data-latex', 'data-tex', 'data-math']) {
    const v = el.getAttribute?.(name);
    if (v && v.trim()) return v.trim();
  }
  return null;
}

/**
 * @param {Element} el
 * @returns {boolean}
 */
function isDisplayMathJax(el) {
  if (el.getAttribute('display') === 'true') return true;
  if (el.classList?.contains('MathJax_Display')) return true;
  if (el.tagName?.toLowerCase() === 'mjx-container' && el.getAttribute('display') === 'true') {
    return true;
  }
  const type = el.getAttribute('type') || '';
  if (/mode\s*=\s*display/i.test(type)) return true;
  return false;
}

/**
 * @param {Element} el
 * @returns {boolean}
 */
function isMathJaxChrome(el) {
  if (!(el instanceof Element)) return false;
  if (el.matches?.('mjx-container, .MathJax_Preview, .MathJax_Display, .MathJax_SVG, .MathJax_CHTML')) {
    return true;
  }
  return !!el.classList?.contains('MathJax');
}

/**
 * Group MathJax v2 preview + frame + source script into one replaceable root.
 * @param {Element} script
 * @returns {Element}
 */
function groupMathJaxV2Root(script) {
  /** @type {Element[]} */
  const nodes = [];
  let el = script.previousElementSibling;
  while (el && isMathJaxChrome(el)) {
    nodes.unshift(el);
    if (el.classList.contains('MathJax_Display')) break;
    el = el.previousElementSibling;
  }
  nodes.push(script);

  if (nodes.length === 1) return script;

  const wrap = document.createElement('span');
  wrap.setAttribute('data-lcs-mjax-group', '1');
  nodes[0].before(wrap);
  for (const n of nodes) wrap.appendChild(n);
  return wrap;
}

/**
 * @param {ParentNode} scope
 * @returns {MathHit[]}
 */
export function findMathJaxHits(scope) {
  /** @type {MathHit[]} */
  const hits = [];
  /** @type {Set<Element>} */
  const seen = new Set();
  /** @type {Set<Element>} */
  const claimedScripts = new Set();

  // MathJax v2: script[type^=math/tex] is the source of truth
  const scripts = scope.querySelectorAll?.('script[type^="math/tex"]') ?? [];
  for (const script of scripts) {
    if (!(script instanceof Element)) continue;
    const tex = (script.textContent || '').trim();
    if (!tex) continue;
    const root = groupMathJaxV2Root(script);
    claimedScripts.add(script);
    seen.add(root);
    hits.push({
      tex,
      display: isDisplayMathJax(script),
      root,
    });
  }

  // MathJax v3 / containers without a paired script
  const containers = scope.querySelectorAll?.(
    'mjx-container, .MathJax, .MathJax_Display, .MathJax_SVG, .MathJax_CHTML'
  ) ?? [];

  for (const el of containers) {
    if (!(el instanceof Element)) continue;
    if (el.classList.contains('MathJax_Preview')) continue;
    if (seen.has(el)) continue;
    if (el.closest('[data-lcs-mjax-group="1"]')) continue;

    // Prefer outermost mjx-container
    if (el.closest('mjx-container') && el.tagName.toLowerCase() !== 'mjx-container') {
      continue;
    }
    // Skip nested MathJax frames inside another MathJax chrome
    const outerMj = el.parentElement?.closest(
      'mjx-container, .MathJax, .MathJax_Display, .MathJax_SVG, .MathJax_CHTML'
    );
    if (outerMj && outerMj !== el) continue;

    let tex = texFromDataAttrs(el) || texFromAnnotation(el);

    if (!tex) {
      const script =
        el.previousElementSibling?.matches?.('script[type^="math/tex"]')
          ? el.previousElementSibling
          : null;
      if (script && !claimedScripts.has(script)) {
        tex = (script.textContent || '').trim();
      }
    }

    if (!tex) continue;
    seen.add(el);
    hits.push({
      tex,
      display: isDisplayMathJax(el),
      root: el,
    });
  }

  return hits;
}
