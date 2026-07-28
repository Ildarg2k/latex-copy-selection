import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { cleanupText } from '../src/lib/cleanup.js';
import { stripEquationTags, wrapLatex } from '../src/lib/delimiters.js';
import { rewriteMathInPlace, selectionHasMath } from '../src/lib/extract.js';
import { buildClipboardFromSelection, serializePlain } from '../src/lib/selection.js';
import { normalizeClipboardMode } from '../src/lib/settings.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * @param {string} name
 * @returns {HTMLDivElement}
 */
function loadFixture(name) {
  const html = readFileSync(join(__dirname, 'fixtures', name), 'utf8');
  const wrap = document.createElement('div');
  wrap.innerHTML = html;
  return wrap;
}

/**
 * @param {HTMLElement} root
 * @param {import('../src/lib/delimiters.js').DelimiterStyle} [style]
 */
function rewriteAndPlain(root, style = 'dollar') {
  const frag = document.createDocumentFragment();
  while (root.firstChild) frag.appendChild(root.firstChild);
  expect(selectionHasMath(frag)).toBe(true);
  rewriteMathInPlace(frag, style);
  return serializePlain(frag);
}

describe('wrapLatex', () => {
  it('uses dollar delimiters by default', () => {
    expect(wrapLatex('x', false)).toBe('$x$');
    expect(wrapLatex('x', true)).toBe('$$x$$');
  });

  it('uses paren delimiters', () => {
    expect(wrapLatex('x', false, 'parens')).toBe('\\(x\\)');
    expect(wrapLatex('x', true, 'parens')).toBe('\\[x\\]');
  });

  it('strips \\tag before wrapping', () => {
    expect(stripEquationTags('F=ma\\tag{1}')).toBe('F=ma');
    expect(wrapLatex('x+y\\tag*{2}', true)).toBe('$$x+y$$');
  });
});

describe('KaTeX extraction', () => {
  it('extracts inline KaTeX annotation', () => {
    const root = loadFixture('katex-inline.html');
    const plain = rewriteAndPlain(root);
    expect(plain).toContain('$x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}$');
    expect(plain).toContain('The quadratic formula is');
    expect(plain).toContain('which everyone knows');
    expect(plain).not.toContain('katex');
  });

  it('extracts display KaTeX as $$', () => {
    const root = loadFixture('katex-display.html');
    const plain = rewriteAndPlain(root);
    expect(plain).toContain('$$E=mc^2$$');
    expect(plain).toContain('Display equation');
  });

  it('handles mixed inline and display', () => {
    const root = loadFixture('katex-mixed.html');
    const plain = rewriteAndPlain(root);
    expect(plain).toContain('$a+b$');
    expect(plain).toContain('$$c=d$$');
  });

  it('supports parens style', () => {
    const root = loadFixture('katex-inline.html');
    const plain = rewriteAndPlain(root, 'parens');
    expect(plain).toContain('\\(x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}\\)');
  });
});

describe('MathJax and data-attrs', () => {
  it('extracts MathJax v3 data-latex', () => {
    const root = loadFixture('mathjax-v3.html');
    const plain = rewriteAndPlain(root);
    expect(plain).toContain('$\\alpha+\\beta$');
    expect(plain).toContain('$$\\int_0^1 x\\,dx$$');
  });

  it('extracts MathJax v2 script + frame groups', () => {
    const root = loadFixture('mathjax-v2.html');
    const plain = rewriteAndPlain(root);
    expect(plain).toContain('$a+b$');
    expect(plain).toContain('$$E=mc^2$$');
    expect(plain).not.toContain('MathJax');
  });

  it('extracts data-math / data-latex / data-tex', () => {
    const root = loadFixture('data-attrs.html');
    const plain = rewriteAndPlain(root);
    expect(plain).toContain('$n^2$');
    expect(plain).toContain('$$\\sum_{i=1}^n i$$');
    expect(plain).toContain('$x_1$');
  });
});

describe('Wikipedia MathML and arXiv-like', () => {
  it('extracts Wikipedia mwe-math MathML', () => {
    const root = loadFixture('wikipedia-mathml.html');
    const plain = rewriteAndPlain(root);
    expect(plain).toContain('$a^{2}+b^{2}$');
    expect(plain).toContain('$$E=mc^{2}$$');
  });

  it('extracts LaTeXML/arXiv markers and strips tags', () => {
    const root = loadFixture('arxiv-ltx.html');
    const plain = rewriteAndPlain(root);
    expect(plain).toContain('$\\alpha$');
    expect(plain).toContain('$$F=ma$$');
    expect(plain).not.toContain('\\tag');
    expect(plain).toContain('$$x+y$$');
  });
});

describe('cleanup', () => {
  it('strips Stepik soft-lock including glued and ZWSP', () => {
    const raw = loadFixture('stepik-softlock.html').innerText;
    const cleaned = cleanupText(raw);
    expect(cleaned).not.toMatch(/откройте/i);
    expect(cleaned).not.toMatch(/stepik\.org\/lesson/);
    expect(cleaned).toContain('real text stays');
  });

  it('cleanupText removes ZWSP and collapses NBSP noise', () => {
    expect(cleanupText('a\u200b b\u00a0\u00a0c')).toBe('a b c');
  });
});

describe('clipboard dual formats', () => {
  it('plain is LaTeX while html keeps KaTeX structure', () => {
    const root = loadFixture('katex-inline.html');
    const payload = buildClipboardFromSelection({ root, style: 'dollar' });
    expect(payload).not.toBeNull();
    expect(payload.plain).toContain('$x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}$');
    expect(payload.plain).not.toContain('class="katex"');
    expect(payload.html).toContain('katex');
    expect(payload.html).toMatch(/annotation[^>]*encoding=["']application\/x-tex["']/);
    expect(payload.html).not.toContain('$x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}$');
  });

  it('display KaTeX: plain uses $$ and html keeps katex-display', () => {
    const root = loadFixture('katex-display.html');
    const payload = buildClipboardFromSelection({ root });
    expect(payload).not.toBeNull();
    expect(payload.plain).toContain('$$E=mc^2$$');
    expect(payload.html).toContain('katex-display');
    expect(payload.html).toContain('E=mc^2');
  });
});

describe('clipboardMode', () => {
  it('normalizes unknown values to latex', () => {
    expect(normalizeClipboardMode('rich')).toBe('rich');
    expect(normalizeClipboardMode('latex')).toBe('latex');
    expect(normalizeClipboardMode(undefined)).toBe('latex');
    expect(normalizeClipboardMode('nope')).toBe('latex');
  });
});
