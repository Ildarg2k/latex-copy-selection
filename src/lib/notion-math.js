/**
 * @typedef {{ start: number, end: number, tex: string, display: boolean, raw: string }} MathSpan
 * @typedef {MathSpan & { startPart: number, startOffset: number, endPart: number, endOffset: number }} LocatedMath
 */

/**
 * @param {string | null | undefined} host
 * @returns {boolean}
 */
export function isNotionHost(host) {
  const h = String(host || '')
    .trim()
    .toLowerCase()
    .replace(/\.$/, '');
  if (!h) return false;
  return (
    h === 'notion.so' ||
    h.endsWith('.notion.so') ||
    h === 'notion.com' ||
    h.endsWith('.notion.com') ||
    h.endsWith('.notion.site')
  );
}

/**
 * @param {string} text
 * @returns {{ start: number, end: number }[]}
 */
function codeSpans(text) {
  /** @type {{ start: number, end: number }[]} */
  const spans = [];
  for (const re of [/```[\s\S]*?```/g, /`[^`\n]*`/g]) {
    re.lastIndex = 0;
    let m = re.exec(text);
    while (m) {
      const start = m.index;
      const end = start + m[0].length;
      if (!spans.some((s) => start >= s.start && start < s.end)) {
        spans.push({ start, end });
      }
      m = re.exec(text);
    }
  }
  return spans;
}

/**
 * @param {{ start: number, end: number }[]} spans
 * @param {number} index
 * @returns {boolean}
 */
function insideSpan(spans, index) {
  return spans.some((s) => index >= s.start && index < s.end);
}

/**
 * @param {string} text
 * @param {number} from
 * @param {string} token
 * @param {{ start: number, end: number }[]} spans
 * @returns {number}
 */
function findToken(text, from, token, spans) {
  let j = from;
  while (j < text.length) {
    const span = spans.find((s) => j >= s.start && j < s.end);
    if (span) {
      j = span.end;
      continue;
    }
    if (text.startsWith(token, j) && text[j - 1] !== '\\') return j;
    j += 1;
  }
  return -1;
}

/**
 * @param {string} text
 * @returns {MathSpan[]}
 */
export function findMathInText(text) {
  const src = String(text ?? '');
  const spans = codeSpans(src);
  /** @type {MathSpan[]} */
  const out = [];
  let i = 0;
  while (i < src.length) {
    const span = spans.find((s) => i >= s.start && i < s.end);
    if (span) {
      i = span.end;
      continue;
    }
    if (src.startsWith('$$', i) && src[i - 1] !== '\\') {
      const close = findToken(src, i + 2, '$$', spans);
      const tex = close === -1 ? '' : src.slice(i + 2, close).trim();
      if (close !== -1 && tex && !src.slice(i, close).includes('```')) {
        out.push({ start: i, end: close + 2, tex, display: true, raw: src.slice(i, close + 2) });
        i = close + 2;
        continue;
      }
    }
    if (src.startsWith('\\[', i)) {
      const close = findToken(src, i + 2, '\\]', spans);
      const tex = close === -1 ? '' : src.slice(i + 2, close).trim();
      if (close !== -1 && tex) {
        out.push({ start: i, end: close + 2, tex, display: true, raw: src.slice(i, close + 2) });
        i = close + 2;
        continue;
      }
    }
    if (src.startsWith('\\(', i)) {
      const close = findToken(src, i + 2, '\\)', spans);
      const tex = close === -1 ? '' : src.slice(i + 2, close).trim();
      if (close !== -1 && tex && !src.slice(i + 2, close).includes('\n')) {
        out.push({ start: i, end: close + 2, tex, display: false, raw: src.slice(i, close + 2) });
        i = close + 2;
        continue;
      }
    }
    if (src[i] === '$' && src[i - 1] !== '\\' && !/\d/.test(src[i + 1] || '')) {
      const close = findToken(src, i + 1, '$', spans);
      if (close !== -1 && !src.slice(i + 1, close).includes('\n') && src[close - 1] !== '\\') {
        const tex = src.slice(i + 1, close).trim();
        if (tex && !/^\d[\d.,]*$/.test(tex)) {
          out.push({ start: i, end: close + 1, tex, display: false, raw: src.slice(i, close + 1) });
          i = close + 1;
          continue;
        }
      }
    }
    i += 1;
  }
  return out;
}

/**
 * @param {string} text
 * @returns {boolean}
 */
export function textHasConvertibleMath(text) {
  return findMathInText(text).length > 0;
}

/**
 * @param {number[]} lengths
 * @param {number} index
 * @returns {{ part: number, offset: number }}
 */
function locateIndex(lengths, index) {
  let pos = 0;
  for (let part = 0; part < lengths.length; part += 1) {
    const len = lengths[part];
    if (index <= pos + len) return { part, offset: index - pos };
    pos += len;
  }
  const part = Math.max(0, lengths.length - 1);
  return { part, offset: lengths[part] || 0 };
}

/**
 * Same formulas as {@link findMathInText}, mapped onto concatenated parts.
 * A formula may start in one part and end in the next.
 * @param {string[]} parts
 * @returns {LocatedMath[]}
 */
export function locateMathParts(parts) {
  const lengths = parts.map((part) => part.length);
  return findMathInText(parts.join('')).map((span) => {
    const start = locateIndex(lengths, span.start);
    const end = locateIndex(lengths, span.end);
    return {
      ...span,
      startPart: start.part,
      startOffset: start.offset,
      endPart: end.part,
      endOffset: end.offset,
    };
  });
}
