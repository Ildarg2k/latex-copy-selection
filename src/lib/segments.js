import { collectMathHits } from './extract.js';
import { serializeRichHtml } from './selection.js';

/**
 * @typedef {{ kind: 'text', text: string }} TextSegment
 * @typedef {{ kind: 'math', tex: string, visible: string, display: boolean }} MathSegment
 * @typedef {{ kind: 'image', html: string, src: string }} ImageSegment
 * @typedef {TextSegment | MathSegment | ImageSegment} Segment
 * @typedef {{ segments: Segment[], richHtml: string }} ExtractedSelection
 */

/** Screen-reader / source copies of a formula. Never part of the visible text. */
const MATH_TWIN_SELECTOR = [
  '.katex-mathml',
  'annotation',
  '.MJX_Assistive_MathML',
  'mjx-assistive-mml',
  'script',
  'style',
  '.MathJax_Preview',
].join(', ');

const BLOCK_SELECTOR =
  'p, div, li, ul, ol, h1, h2, h3, h4, h5, h6, blockquote, pre, tr, table, section, article, br';

/** Survives cleanupText; Notion render turns it into a paragraph break. */
export const BLOCK_BREAK = '\uE004';

const MATH_PLACEHOLDER = 'lcs-math';

/**
 * Visible text of a rendered formula (KaTeX HTML, MathJax glyph text).
 * @param {Element} root
 * @returns {string}
 */
function visibleMathText(root) {
  const clone = /** @type {Element} */ (root.cloneNode(true));
  for (const el of [...clone.querySelectorAll(MATH_TWIN_SELECTOR)]) el.remove();
  return (clone.textContent || '').replace(/\s+/g, ' ').trim();
}

/**
 * @param {string | null} raw
 * @returns {string}
 */
function absoluteUrl(raw) {
  if (!raw) return '';
  try {
    const url = new URL(raw, document.baseURI);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

/**
 * Absolute http(s) image URL, including lazy-loaded `data-src` / `srcset`.
 * @param {HTMLImageElement} img
 * @returns {string}
 */
function imageSrc(img) {
  const srcset = img.getAttribute('srcset') || img.getAttribute('data-srcset');
  const fromSrcset = srcset?.split(',')[0]?.trim().split(/\s+/)[0] || null;
  return (
    absoluteUrl(img.getAttribute('src')) ||
    absoluteUrl(img.getAttribute('data-src')) ||
    absoluteUrl(fromSrcset)
  );
}

/**
 * @param {Segment[]} segments
 * @param {string} text
 */
function pushText(segments, text) {
  if (!text) return;
  const last = segments[segments.length - 1];
  if (last?.kind === 'text') {
    last.text += text;
    return;
  }
  segments.push({ kind: 'text', text });
}

/**
 * @param {Node} node
 * @param {MathSegment[]} maths
 * @param {Segment[]} segments
 */
function walk(node, maths, segments) {
  if (node.nodeType === Node.TEXT_NODE) {
    pushText(segments, node.nodeValue || '');
    return;
  }
  if (!(node instanceof Element) && node.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return;

  if (node instanceof Element) {
    const tag = node.tagName.toLowerCase();
    if (tag === MATH_PLACEHOLDER) {
      const math = maths[Number(node.getAttribute('data-i'))];
      if (math) segments.push(math);
      return;
    }
    if (tag === 'img') {
      segments.push({
        kind: 'image',
        html: node.outerHTML,
        src: imageSrc(/** @type {HTMLImageElement} */ (node)),
      });
      return;
    }
    if (node.matches(MATH_TWIN_SELECTOR)) return;
  }

  const isBlock = node instanceof Element && node.matches(BLOCK_SELECTOR);
  if (isBlock) pushText(segments, BLOCK_BREAK);
  for (const child of node.childNodes) walk(child, maths, segments);
  if (isBlock) pushText(segments, BLOCK_BREAK);
}

/**
 * One pass over a selection clone: prose, formulas (TeX + visible text), images.
 * @param {DocumentFragment} frag cloned selection; not mutated
 * @returns {ExtractedSelection}
 */
export function extractSegments(frag) {
  const richHtml = serializeRichHtml(
    /** @type {DocumentFragment} */ (frag.cloneNode(true))
  );
  const work = /** @type {DocumentFragment} */ (frag.cloneNode(true));

  /** @type {MathSegment[]} */
  const maths = [];
  for (const hit of collectMathHits(work)) {
    if (!hit.root.parentNode) continue;
    const visible = visibleMathText(hit.root) || hit.tex;
    const placeholder = document.createElement(MATH_PLACEHOLDER);
    placeholder.setAttribute('data-i', String(maths.length));
    maths.push({ kind: 'math', tex: hit.tex, visible, display: hit.display });
    hit.root.replaceWith(placeholder);
  }

  /** @type {Segment[]} */
  const segments = [];
  walk(work, maths, segments);
  return { segments, richHtml };
}
