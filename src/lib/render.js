import { cleanupText, escapeHtml, plainTextToClipboardHtml } from './cleanup.js';
import { BLOCK_BREAK } from './segments.js';
import { stripEquationTags, wrapLatex } from './delimiters.js';

/**
 * @typedef {import('./segments.js').Segment} Segment
 * @typedef {import('./segments.js').MathSegment} MathSegment
 * @typedef {import('./segments.js').ExtractedSelection} ExtractedSelection
 * @typedef {import('./settings.js').ClipboardTarget} ClipboardTarget
 * @typedef {import('./delimiters.js').DelimiterStyle} DelimiterStyle
 * @typedef {{ plain: string, html: string | null }} ClipboardPayload
 */

const MATH_OPEN = '\uE000';
const MATH_CLOSE = '\uE001';
const IMAGE_OPEN = '\uE002';
const IMAGE_CLOSE = '\uE003';
const TOKEN_RE = /\uE000(\d+)\uE001|\uE002(\d+)\uE003/g;

/**
 * Notion turns `$$tex$$` in pasted plain text into an inline equation.
 * A display formula gets its own line.
 * @param {MathSegment} math
 * @returns {string}
 */
function notionMath(math) {
  const tex = stripEquationTags(math.tex);
  if (!tex) return math.visible;
  return math.display ? `\n$$${tex}$$\n` : `$$${tex}$$`;
}

/**
 * @param {MathSegment} math
 * @param {ClipboardTarget} target
 * @param {DelimiterStyle} delimiterStyle
 * @returns {string}
 */
function mathText(math, target, delimiterStyle) {
  if (target === 'notion') return notionMath(math);
  if (target === 'office') return math.visible;
  return wrapLatex(math.tex, math.display, delimiterStyle) || math.visible;
}

/**
 * Prose with token placeholders, cleaned once so soft-lock and whitespace rules
 * see the whole selection.
 * @param {Segment[]} segments
 * @returns {{ cleaned: string, maths: MathSegment[], images: string[], imageSrcs: string[] }}
 */
function tokenize(segments, target) {
  /** @type {MathSegment[]} */
  const maths = [];
  /** @type {string[]} */
  const images = [];
  /** @type {string[]} */
  const imageSrcs = [];
  let joined = '';
  for (const seg of segments) {
    if (seg.kind === 'text') {
      joined += seg.text;
    } else if (seg.kind === 'math') {
      joined += `${MATH_OPEN}${maths.length}${MATH_CLOSE}`;
      maths.push(seg);
    } else {
      joined += `${IMAGE_OPEN}${images.length}${IMAGE_CLOSE}`;
      images.push(seg.html);
      imageSrcs.push(seg.src);
    }
  }
  const breaks = target === 'notion' ? joined : joined.replaceAll(BLOCK_BREAK, ' ');
  return { cleaned: cleanupText(breaks), maths, images, imageSrcs };
}

/**
 * @param {string} text
 * @returns {string}
 */
function tidyLines(text, keepParagraphs) {
  const breaks = keepParagraphs ? '\n\n' : '\n';
  return text
    .replaceAll(BLOCK_BREAK, breaks)
    .replace(/ *\n */g, '\n')
    .replace(keepParagraphs ? /\n{3,}/g : /\n{2,}/g, keepParagraphs ? '\n\n' : '\n')
    .replace(/ {2,}/g, ' ')
    .trim();
}

/**
 * @param {ExtractedSelection} extracted
 * @param {{ target: ClipboardTarget, delimiterStyle?: DelimiterStyle }} opts
 * @returns {ClipboardPayload | null}
 */
export function renderSelection(extracted, { target, delimiterStyle = 'dollar' }) {
  const { cleaned, maths, images, imageSrcs } = tokenize(extracted.segments, target);

  const plain = tidyLines(
    cleaned.replace(TOKEN_RE, (_, mathIndex, imageIndex) => {
      if (mathIndex !== undefined) {
        return mathText(maths[Number(mathIndex)], target, delimiterStyle);
      }
      const src = target === 'notion' ? imageSrcs[Number(imageIndex)] : '';
      return src ? `\n${src}\n` : '';
    }),
    target === 'notion'
  );
  if (!plain) return null;

  if (target === 'notion') return { plain, html: null };
  if (target === 'office') {
    return { plain, html: extracted.richHtml || plainTextToClipboardHtml(plain) };
  }

  const html = escapeHtml(cleaned).replace(TOKEN_RE, (_, mathIndex, imageIndex) =>
    mathIndex !== undefined
      ? escapeHtml(mathText(maths[Number(mathIndex)], target, delimiterStyle))
      : images[Number(imageIndex)] || ''
  );
  return { plain, html };
}
