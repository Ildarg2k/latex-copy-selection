import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { cleanupText, plainTextToClipboardHtml } from '../src/lib/cleanup.js';
import { stripEquationTags, wrapLatex } from '../src/lib/delimiters.js';
import { rewriteMathInPlace, selectionHasMath } from '../src/lib/extract.js';
import { normalizeAnnotationTex } from '../src/lib/sources/katex.js';
import { buildClipboardFromSelection, serializePlain } from '../src/lib/selection.js';
import { buildLatexPayload, buildRichPayload } from '../src/lib/copy-payload.js';
import { normalizeClipboardMode, isAllowCopyHost, normalizeAllowCopyHosts, withAllowCopyHost } from '../src/lib/settings.js';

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
    expect(plain).toContain('$a_n$');
    expect(plain).toContain('$$E=mc^2$$');
  });

  it('extracts Gemini / Google XPM data-xpm-latex', () => {
    const root = loadFixture('gemini-xpm.html');
    const plain = rewriteAndPlain(root);
    expect(plain).toContain('$0.5$');
    expect(plain).toContain('$\\frac{1}{2}$');
    expect(plain).toMatch(/вероятность\s*\$0\.5\$\s*\)/);
    expect(plain).not.toContain('data-xpm');
    expect(plain).not.toContain('user-select');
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

  it('cleanupText collapses all newlines from math chrome', () => {
    expect(cleanupText('равен\n7\n, высота')).toBe('равен 7 , высота');
    expect(cleanupText('равен\n\n$7$, высота\n\n$6$\n\n.')).toBe(
      'равен $7$, высота $6$ .'
    );
    expect(cleanupText('para one\n\npara two')).toBe('para one para two');
  });
});

describe('clipboard dual formats', () => {
  it('plain is LaTeX; html has rewritten math without katex chrome', () => {
    const root = loadFixture('katex-inline.html');
    const payload = buildClipboardFromSelection({ root, style: 'dollar' });
    expect(payload).not.toBeNull();
    expect(payload.plain).toContain('$x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}$');
    expect(payload.plain).not.toContain('class="katex"');
    expect(payload.plain).not.toMatch(/\n/);
    expect(payload.html).not.toContain('class="katex"');
    expect(payload.html).not.toContain('katex-mathml');
    expect(payload.html).toContain('$x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}$');
    expect(payload.html).toContain('The quadratic formula is');
  });

  it('display KaTeX: plain and html use $$', () => {
    const root = loadFixture('katex-display.html');
    const payload = buildClipboardFromSelection({ root });
    expect(payload).not.toBeNull();
    expect(payload.plain).toContain('$$E=mc^2$$');
    expect(payload.html).toContain('$$E=mc^2$$');
    expect(payload.html).not.toContain('katex-display');
  });

  it('Stepik .math-tex with annotation whitespace stays one line', () => {
    const root = loadFixture('stepik-math-tex.html');
    const payload = buildClipboardFromSelection({ root, style: 'dollar' });
    expect(payload).not.toBeNull();
    expect(payload.plain).toContain('$7$');
    expect(payload.plain).toContain('$6$');
    expect(payload.plain).not.toMatch(/\n/);
    expect(payload.plain).toMatch(
      /равна \$7\$, высота равна \$6\$\. Найдите/
    );
    expect(payload.html).not.toContain('math-tex');
    expect(payload.html).not.toContain('class="katex"');
  });

  it('restores KaTeX thin-space commands from Unicode spaces in annotation', () => {
    expect(normalizeAnnotationTex(`0\\\u2009^\\circ \\textrm{C}`)).toBe(
      '0\\,^\\circ \\textrm{C}'
    );
    expect(
      normalizeAnnotationTex(`\\alpha= 1.2\\cdot 10^{ - 5}(\\\u2009^\\circ \\textrm{C})^{-1}`)
    ).toBe('\\alpha= 1.2\\cdot 10^{ - 5}(\\,^\\circ \\textrm{C})^{-1}');
    expect(normalizeAnnotationTex(`a\\\u200A b`)).toBe('a\\: b');
    expect(normalizeAnnotationTex(`a\\\u205F b`)).toBe('a\\; b');
  });

  it('Stepik rail expansion keeps \\, not broken \\ space', () => {
    const root = loadFixture('stepik-rail-expansion.html');
    const payload = buildClipboardFromSelection({ root, style: 'dollar' });
    expect(payload).not.toBeNull();
    expect(payload.plain).toContain('$0\\,^\\circ \\textrm{C}$');
    expect(payload.plain).not.toMatch(/\$0\\ \^/);
    expect(payload.plain).toContain('$l_0 =10$');
    expect(payload.plain).toContain(
      '$l(t^\\circ ) = l_0 (1 + \\alpha \\cdot t^\\circ )$'
    );
    expect(payload.plain).toContain(
      '$\\alpha= 1.2\\cdot 10^{ - 5}(\\,^\\circ \\textrm{C})^{-1}$'
    );
    expect(payload.plain).not.toMatch(/\{\\ \^/);
    expect(payload.plain).toContain('$t^\\circ$');
    expect(payload.plain).toContain('$3$');
    expect(payload.plain).not.toMatch(/\n/);
    expect(payload.html).not.toContain('class="katex"');
  });

  it('keeps images in html while rewriting math to $...$', () => {
    const root = loadFixture('katex-with-img.html');
    const payload = buildClipboardFromSelection({ root, style: 'dollar' });
    expect(payload).not.toBeNull();
    expect(payload.plain).toContain('$a+b$');
    expect(payload.plain).toContain('See the figure');
    expect(payload.html).toContain('<img');
    expect(payload.html).toContain('https://example.com/fig.png');
    expect(payload.html).toContain('$a+b$');
    expect(payload.html).not.toContain('class="katex"');
  });
});

describe('copy payload ownership', () => {
  it('prose-only soft-lock becomes cleaned plain/html without tail', () => {
    const raw = loadFixture('stepik-softlock.html').innerText;
    const plain = cleanupText(raw);
    const html = plainTextToClipboardHtml(plain);
    expect(plain).not.toMatch(/откройте/i);
    expect(plain).not.toMatch(/stepik\.org\/lesson/);
    expect(plain).toContain('real text stays');
    expect(html).not.toMatch(/откройте/i);
    expect(html).toContain('real text stays');
  });

  it('prose-only latex payload uses cachedPlain when no math', () => {
    const root = loadFixture('prose-only.html');
    expect(buildClipboardFromSelection({ root })).toBeNull();

    const payload = buildLatexPayload({
      cachedPlain: root.innerText,
      cachedFrag: null,
    });
    expect(payload).not.toBeNull();
    expect(payload.plain).toContain('Just a normal paragraph');
    expect(payload.plain).not.toMatch(/\n/);
    expect(payload.html).toContain('Just a normal paragraph');
  });

  it('prose-only falls back to cachedPlain when live toString is empty', () => {
    const payload = buildLatexPayload({
      cachedPlain: 'cached prose without math',
      cachedFrag: null,
    });
    expect(payload).not.toBeNull();
    expect(payload.plain).toBe('cached prose without math');
  });

  it('rich prose-only uses cache when no live selection', () => {
    const payload = buildRichPayload({
      cachedPlain: 'rich prose text',
      cachedFrag: null,
    });
    expect(payload).not.toBeNull();
    expect(payload.plain).toBe('rich prose text');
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

describe('allow-copy CSS', () => {
  it('forces user-select on all elements including inputs', async () => {
    const { STYLE_CSS } = await import('../src/lib/allow-copy.js');
    expect(STYLE_CSS).toMatch(/html,\s*body,\s*\*/);
    expect(STYLE_CSS).toMatch(/user-select:\s*text\s*!important/);
    expect(STYLE_CSS).not.toMatch(/:not\(input\)/);
  });
});

describe('allowCopyHosts', () => {
  it('normalizes hosts and checks membership', () => {
    expect(normalizeAllowCopyHosts([' Example.COM ', 'example.com', 1, ''])).toEqual([
      'example.com',
    ]);
    expect(isAllowCopyHost(['example.com'], 'Example.com')).toBe(true);
    expect(isAllowCopyHost(['example.com'], 'other.com')).toBe(false);
    expect(isAllowCopyHost(['example.com'], '')).toBe(false);
  });

  it('adds and removes hosts', () => {
    expect(withAllowCopyHost([], 'Stepik.org', true)).toEqual(['stepik.org']);
    expect(withAllowCopyHost(['stepik.org'], 'stepik.org', false)).toEqual([]);
    expect(withAllowCopyHost(['a.com'], 'b.com', true)).toEqual(['a.com', 'b.com']);
  });
});
