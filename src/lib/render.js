import { cleanupText, escapeHtml, plainTextToClipboardHtml } from './cleanup.js';
import { BLOCK_BREAK } from './segments.js';
import { stripEquationTags, wrapLatex } from './delimiters.js';

/**
 * @typedef {import('./segments.js').Segment} Segment
 * @typedef {import('./segments.js').MathSegment} MathSegment
 * @typedef {import('./segments.js').TableSegment} TableSegment
 * @typedef {import('./segments.js').TableCell} TableCell
 * @typedef {import('./segments.js').ExtractedSelection} ExtractedSelection
 * @typedef {import('./settings.js').ClipboardTarget} ClipboardTarget
 * @typedef {import('./delimiters.js').DelimiterStyle} DelimiterStyle
 * @typedef {{ plain: string, html: string | null }} ClipboardPayload
 */

const MATH_OPEN = '\uE000';
const MATH_CLOSE = '\uE001';
const IMAGE_OPEN = '\uE002';
const IMAGE_CLOSE = '\uE003';
const TABLE_OPEN = '\uE005';
const TABLE_CLOSE = '\uE006';
const TOKEN_RE = /\uE000(\d+)\uE001|\uE002(\d+)\uE003|\uE005(\d+)\uE006/g;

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
 * Flatten cell segments to a single plain string (no nested tables).
 * @param {Segment[]} segments
 * @param {ClipboardTarget} target
 * @param {DelimiterStyle} delimiterStyle
 * @returns {string}
 */
function cellPlain(segments, target, delimiterStyle) {
  let out = '';
  for (const seg of segments) {
    if (seg.kind === 'text') out += seg.text.replaceAll(BLOCK_BREAK, ' ');
    else if (seg.kind === 'math') out += mathText(seg, target, delimiterStyle);
    else if (seg.kind === 'image') {
      if (target === 'notion' && seg.src) out += ` ${seg.src} `;
    }
    // Nested tables inside cells: skip (rare); keep cell readable
  }
  return cleanupText(out);
}

/**
 * Notion keeps the old flat behavior: cells joined with spaces, no pipe table.
 * @param {TableSegment} table
 * @param {ClipboardTarget} target
 * @param {DelimiterStyle} delimiterStyle
 * @returns {string}
 */
function flattenTablePlain(table, target, delimiterStyle) {
  const parts = [];
  for (const row of table.rows) {
    for (const cell of row) {
      const text = cellPlain(cell.segments, target, delimiterStyle);
      if (text) parts.push(text);
    }
  }
  return parts.join(' ');
}

/**
 * GitHub-style pipe table for markdown / office plain text.
 * @param {TableSegment} table
 * @param {ClipboardTarget} target
 * @param {DelimiterStyle} delimiterStyle
 * @returns {string}
 */
function pipeTablePlain(table, target, delimiterStyle) {
  if (!table.rows.length) return '';
  const width = Math.max(...table.rows.map((r) => r.length));
  const lines = table.rows.map((row) => {
    const cells = [];
    for (let c = 0; c < width; c++) {
      const cell = row[c];
      cells.push(cell ? cellPlain(cell.segments, target, delimiterStyle) : '');
    }
    return `| ${cells.join(' | ')} |`;
  });
  const sep = `| ${Array.from({ length: width }, () => '---').join(' | ')} |`;
  const hasHeader = table.rows[0]?.some((c) => c.isHeader);
  if (hasHeader && lines.length) {
    return [lines[0], sep, ...lines.slice(1)].join('\n');
  }
  // No <th>: still emit a separator so Markdown parsers treat it as a table
  return [sep, ...lines].join('\n');
}

/**
 * @param {Segment[]} segments
 * @param {ClipboardTarget} target
 * @param {DelimiterStyle} delimiterStyle
 * @returns {string}
 */
function cellHtml(segments, target, delimiterStyle) {
  let out = '';
  for (const seg of segments) {
    if (seg.kind === 'text') {
      out += escapeHtml(seg.text.replaceAll(BLOCK_BREAK, ' '));
    } else if (seg.kind === 'math') {
      out += escapeHtml(mathText(seg, target, delimiterStyle));
    } else if (seg.kind === 'image') {
      out += seg.html;
    }
  }
  return out.trim();
}

/**
 * Real HTML table for markdown clipboard (formulas as $tex$).
 * @param {TableSegment} table
 * @param {ClipboardTarget} target
 * @param {DelimiterStyle} delimiterStyle
 * @returns {string}
 */
function tableHtml(table, target, delimiterStyle) {
  const body = table.rows
    .map((row) => {
      const cells = row
        .map((cell) => {
          const tag = cell.isHeader ? 'th' : 'td';
          return `<${tag}>${cellHtml(cell.segments, target, delimiterStyle)}</${tag}>`;
        })
        .join('');
      return `<tr>${cells}</tr>`;
    })
    .join('');
  return `<table>${body}</table>`;
}

/**
 * Prose with token placeholders, cleaned once so soft-lock and whitespace rules
 * see the whole selection.
 * @param {Segment[]} segments
 * @param {ClipboardTarget} target
 * @returns {{ cleaned: string, maths: MathSegment[], images: string[], imageSrcs: string[], tables: TableSegment[] }}
 */
function tokenize(segments, target) {
  /** @type {MathSegment[]} */
  const maths = [];
  /** @type {string[]} */
  const images = [];
  /** @type {string[]} */
  const imageSrcs = [];
  /** @type {TableSegment[]} */
  const tables = [];
  let joined = '';
  for (const seg of segments) {
    if (seg.kind === 'text') {
      joined += seg.text;
    } else if (seg.kind === 'math') {
      joined += `${MATH_OPEN}${maths.length}${MATH_CLOSE}`;
      maths.push(seg);
    } else if (seg.kind === 'table') {
      joined += `${TABLE_OPEN}${tables.length}${TABLE_CLOSE}`;
      tables.push(seg);
    } else {
      joined += `${IMAGE_OPEN}${images.length}${IMAGE_CLOSE}`;
      images.push(seg.html);
      imageSrcs.push(seg.src);
    }
  }
  const breaks = target === 'notion' ? joined : joined.replaceAll(BLOCK_BREAK, ' ');
  return { cleaned: cleanupText(breaks), maths, images, imageSrcs, tables };
}

/**
 * @param {string} text
 * @param {boolean} keepParagraphs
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
  const { cleaned, maths, images, imageSrcs, tables } = tokenize(extracted.segments, target);

  const plain = tidyLines(
    cleaned.replace(TOKEN_RE, (_, mathIndex, imageIndex, tableIndex) => {
      if (mathIndex !== undefined) {
        return mathText(maths[Number(mathIndex)], target, delimiterStyle);
      }
      if (tableIndex !== undefined) {
        const table = tables[Number(tableIndex)];
        if (target === 'notion') {
          return flattenTablePlain(table, target, delimiterStyle);
        }
        return `\n${pipeTablePlain(table, target, delimiterStyle)}\n`;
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

  const html = escapeHtml(cleaned).replace(TOKEN_RE, (_, mathIndex, imageIndex, tableIndex) => {
    if (mathIndex !== undefined) {
      return escapeHtml(mathText(maths[Number(mathIndex)], target, delimiterStyle));
    }
    if (tableIndex !== undefined) {
      return tableHtml(tables[Number(tableIndex)], target, delimiterStyle);
    }
    return images[Number(imageIndex)] || '';
  });
  return { plain, html };
}
