import {
  cleanupSoftLockAndZwsp,
  cleanupText,
  escapeHtml,
  plainTextToClipboardHtml,
} from './cleanup.js';
import { BLOCK_BREAK, FORMAT_MARKS, FORMAT_MARK_RE } from './segments.js';
import { stripEquationTags, wrapLatex } from './delimiters.js';

/**
 * @typedef {import('./segments.js').Segment} Segment
 * @typedef {import('./segments.js').MathSegment} MathSegment
 * @typedef {import('./segments.js').TableSegment} TableSegment
 * @typedef {import('./segments.js').CodeSegment} CodeSegment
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
const CODE_OPEN = '\uE007';
const CODE_CLOSE = '\uE008';
const TOKEN_RE =
  /\uE000(\d+)\uE001|\uE002(\d+)\uE003|\uE005(\d+)\uE006|\uE007(\d+)\uE008/g;
const BLOCK_TOKEN_SPLIT_RE = /(\uE005\d+\uE006|\uE007\d+\uE008)/;

/** @param {string} text */
const stripMarks = (text) => text.replace(FORMAT_MARK_RE, '');

/** Escaped text with formatting markers → inline HTML tags. */
function marksToHtml(escaped) {
  let out = escaped;
  for (const m of Object.values(FORMAT_MARKS)) {
    out = out.replaceAll(m.open, `<${m.tag}>`).replaceAll(m.close, `</${m.tag}>`);
  }
  return out;
}

/** Plain text with formatting markers → Markdown emphasis. */
function marksToMarkdown(text) {
  let out = text;
  for (const m of Object.values(FORMAT_MARKS)) {
    out = out.replaceAll(m.open, m.md).replaceAll(m.close, m.md);
  }
  return out;
}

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
 * Raw text of a `<pre>` (line breaks kept), formulas as for the target.
 * @param {CodeSegment} code
 * @param {ClipboardTarget} target
 * @param {DelimiterStyle} delimiterStyle
 * @returns {string}
 */
function codeText(code, target, delimiterStyle) {
  let raw = '';
  for (const seg of code.segments) {
    if (seg.kind === 'text') raw += stripMarks(seg.text).replaceAll(BLOCK_BREAK, '\n');
    else if (seg.kind === 'math') raw += mathText(seg, target, delimiterStyle);
    else if (seg.kind === 'code') raw += codeText(seg, target, delimiterStyle);
  }
  const lines = raw
    .split(/\r?\n/)
    .map((line) => cleanupSoftLockAndZwsp(line).replace(/\u00a0/g, ' ').trimEnd());
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  return lines.join('\n');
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
    if (seg.kind === 'text') out += stripMarks(seg.text).replaceAll(BLOCK_BREAK, ' ');
    else if (seg.kind === 'math') out += mathText(seg, target, delimiterStyle);
    else if (seg.kind === 'code') out += ` ${cellPlain(seg.segments, target, delimiterStyle)} `;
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
      out += marksToHtml(escapeHtml(seg.text.replaceAll(BLOCK_BREAK, ' ')));
    } else if (seg.kind === 'math') {
      out += escapeHtml(mathText(seg, target, delimiterStyle));
    } else if (seg.kind === 'code') {
      out += cellHtml(seg.segments, target, delimiterStyle);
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
 *
 * Notion flattens everything (blocks become BLOCK_BREAK paragraphs, `<pre>` is
 * inline prose). Markdown/office keep BLOCK_BREAK so paragraphs survive.
 *
 * @param {Segment[]} segments
 * @param {ClipboardTarget} target
 * @returns {{ cleaned: string, maths: MathSegment[], images: string[], imageSrcs: string[], tables: TableSegment[], codes: CodeSegment[] }}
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
  /** @type {CodeSegment[]} */
  const codes = [];
  let joined = '';

  /** @param {Segment} seg */
  const append = (seg) => {
    if (seg.kind === 'text') {
      joined += seg.text;
    } else if (seg.kind === 'math') {
      joined += `${MATH_OPEN}${maths.length}${MATH_CLOSE}`;
      maths.push(seg);
    } else if (seg.kind === 'table') {
      joined += `${TABLE_OPEN}${tables.length}${TABLE_CLOSE}`;
      tables.push(seg);
    } else if (seg.kind === 'code') {
      if (target === 'notion') {
        joined += BLOCK_BREAK;
        for (const inner of seg.segments) append(inner);
        joined += BLOCK_BREAK;
      } else {
        joined += `${BLOCK_BREAK}${CODE_OPEN}${codes.length}${CODE_CLOSE}${BLOCK_BREAK}`;
        codes.push(seg);
      }
    } else {
      joined += `${IMAGE_OPEN}${images.length}${IMAGE_CLOSE}`;
      images.push(seg.html);
      imageSrcs.push(seg.src);
    }
  };
  for (const seg of segments) append(seg);

  const prepared = target === 'markdown' ? joined : stripMarks(joined);
  return { cleaned: cleanupText(prepared), maths, images, imageSrcs, tables, codes };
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
  const { cleaned, maths, images, imageSrcs, tables, codes } = tokenize(
    extracted.segments,
    target
  );

  const plainTokens = tidyLines(
    cleaned.replace(TOKEN_RE, (match, mathIndex, imageIndex, tableIndex, codeIndex) => {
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
      if (codeIndex !== undefined) return match; // expanded after tidyLines (keeps indentation)
      const src = target === 'notion' ? imageSrcs[Number(imageIndex)] : '';
      return src ? `\n${src}\n` : '';
    }),
    true
  );
  // A selection that is nothing but code pastes as code, without Markdown fences.
  const codeOnly = new RegExp(`^${CODE_OPEN}\\d+${CODE_CLOSE}$`).test(plainTokens);
  const fence = codeOnly ? ['', ''] : ['```\n', '\n```'];
  const plain = marksToMarkdown(plainTokens).replace(
    new RegExp(`${CODE_OPEN}(\\d+)${CODE_CLOSE}`, 'g'),
    (_, index) =>
      `${fence[0]}${codeText(codes[Number(index)], target, delimiterStyle)}${fence[1]}`
  );
  if (!plain) return null;

  if (target === 'notion') return { plain, html: null };
  if (target === 'office') {
    return { plain, html: extracted.richHtml || plainTextToClipboardHtml(plain) };
  }

  const inline = (chunk) =>
    marksToHtml(escapeHtml(chunk)).replace(TOKEN_RE, (_, mathIndex, imageIndex) =>
      mathIndex !== undefined
        ? escapeHtml(mathText(maths[Number(mathIndex)], target, delimiterStyle))
        : images[Number(imageIndex)] || ''
    );

  /** @type {string[]} */
  const parts = [];
  for (const chunk of cleaned.split(BLOCK_BREAK)) {
    for (const piece of chunk.split(BLOCK_TOKEN_SPLIT_RE)) {
      const trimmed = piece.trim();
      if (!trimmed) continue;
      const table = /^\uE005(\d+)\uE006$/.exec(trimmed);
      if (table) {
        parts.push(tableHtml(tables[Number(table[1])], target, delimiterStyle));
        continue;
      }
      const code = /^\uE007(\d+)\uE008$/.exec(trimmed);
      if (code) {
        const body = escapeHtml(codeText(codes[Number(code[1])], target, delimiterStyle));
        parts.push(`<pre><code>${body}</code></pre>`);
        continue;
      }
      parts.push(`<p>${inline(trimmed)}</p>`);
    }
  }
  const single = parts.length === 1 && parts[0].startsWith('<p>');
  const html = single ? parts[0].slice(3, -4) : parts.join('');
  return { plain, html };
}
