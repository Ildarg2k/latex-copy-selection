import { describe, expect, it } from 'vitest';
import { cleanupText, plainTextToClipboardHtml } from '../src/lib/cleanup.js';
import { stripEquationTags, wrapLatex } from '../src/lib/delimiters.js';
import { normalizeAnnotationTex } from '../src/lib/sources/katex.js';
import {
  isAllowCopyHost,
  normalizeAllowCopyHosts,
  normalizeTarget,
  withAllowCopyHost,
} from '../src/lib/settings.js';
import { fixtureFragment, render } from './helpers.js';

/**
 * @param {string} name
 * @param {import('../src/lib/delimiters.js').DelimiterStyle} [style]
 */
function markdownPlain(name, style = 'dollar') {
  return render(fixtureFragment(name), 'markdown', style)?.plain ?? '';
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
    const plain = markdownPlain('katex-inline.html');
    expect(plain).toContain('$x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}$');
    expect(plain).toContain('The quadratic formula is');
    expect(plain).toContain('which everyone knows');
    expect(plain).not.toContain('katex');
  });

  it('extracts display KaTeX as $$', () => {
    const plain = markdownPlain('katex-display.html');
    expect(plain).toContain('$$E=mc^2$$');
    expect(plain).toContain('Display equation');
  });

  it('handles mixed inline and display', () => {
    const plain = markdownPlain('katex-mixed.html');
    expect(plain).toContain('$a+b$');
    expect(plain).toContain('$$c=d$$');
  });

  it('supports parens style', () => {
    const plain = markdownPlain('katex-inline.html', 'parens');
    expect(plain).toContain('\\(x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}\\)');
  });
});

describe('MathJax and data-attrs', () => {
  it('extracts MathJax v3 data-latex', () => {
    const plain = markdownPlain('mathjax-v3.html');
    expect(plain).toContain('$\\alpha+\\beta$');
    expect(plain).toContain('$$\\int_0^1 x\\,dx$$');
  });

  it('extracts MathJax v2 script + frame groups', () => {
    const plain = markdownPlain('mathjax-v2.html');
    expect(plain).toContain('$a+b$');
    expect(plain).toContain('$$E=mc^2$$');
    expect(plain).not.toContain('MathJax');
  });

  it('extracts data-math / data-latex / data-tex', () => {
    const plain = markdownPlain('data-attrs.html');
    expect(plain).toContain('$n^2$');
    expect(plain).toContain('$$\\sum_{i=1}^n i$$');
    expect(plain).toContain('$x_1$');
    expect(plain).toContain('$a_n$');
    expect(plain).toContain('$$E=mc^2$$');
  });

  it('extracts Gemini / Google XPM data-xpm-latex', () => {
    const plain = markdownPlain('gemini-xpm.html');
    expect(plain).toContain('$0.5$');
    expect(plain).toContain('$\\frac{1}{2}$');
    expect(plain).toMatch(/вероятность\s*\$0\.5\$\s*\)/);
    expect(plain).not.toContain('data-xpm');
    expect(plain).not.toContain('user-select');
  });
});

describe('Wikipedia MathML and arXiv-like', () => {
  it('extracts Wikipedia mwe-math MathML', () => {
    const plain = markdownPlain('wikipedia-mathml.html');
    expect(plain).toContain('$a^{2}+b^{2}$');
    expect(plain).toContain('$$E=mc^{2}$$');
  });

  it('extracts LaTeXML/arXiv markers and strips tags', () => {
    const plain = markdownPlain('arxiv-ltx.html');
    expect(plain).toContain('$\\alpha$');
    expect(plain).toContain('$$F=ma$$');
    expect(plain).not.toContain('\\tag');
    expect(plain).toContain('$$x+y$$');
  });
});

describe('Stepik KaTeX', () => {
  it('.math-tex with annotation whitespace stays one line', () => {
    const plain = markdownPlain('stepik-math-tex.html');
    expect(plain).not.toMatch(/\n/);
    expect(plain).toMatch(/равна \$7\$, высота равна \$6\$\. Найдите/);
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
    expect(normalizeAnnotationTex('f(n) \\geq\u00a0c\\cdot g(n)')).toBe('f(n) \\geq c\\cdot g(n)');
  });

  it('strips zero-width anti-copy chars that split TeX commands (codege)', () => {
    const raw =
      '((y\u200c \\r\u200cigh\u200ctar\u200crow\u200c x)\u200c \\r\u200cigh\u200ctar\u200crow\u200c z)\u200c \\l\u200cor \u200c(w \u200c\\ri\u200cght\u200carr\u200cow \u200cz)';
    expect(normalizeAnnotationTex(raw)).toBe(
      '((y \\rightarrow x) \\rightarrow z) \\lor (w \\rightarrow z)'
    );
  });

  it('rail expansion keeps \\, not broken \\ space', () => {
    const plain = markdownPlain('stepik-rail-expansion.html');
    expect(plain).toContain('$0\\,^\\circ \\textrm{C}$');
    expect(plain).not.toMatch(/\$0\\ \^/);
    expect(plain).toContain('$l_0 =10$');
    expect(plain).toContain('$l(t^\\circ ) = l_0 (1 + \\alpha \\cdot t^\\circ )$');
    expect(plain).toContain('$\\alpha= 1.2\\cdot 10^{ - 5}(\\,^\\circ \\textrm{C})^{-1}$');
    expect(plain).not.toMatch(/\{\\ \^/);
    expect(plain).toContain('$t^\\circ$');
    expect(plain).toContain('$3$');
    expect(plain).not.toMatch(/\n/);
  });
});

describe('codege truth-table fixture', () => {
  it('markdown: clean TeX, clean prose, pipe table + HTML table', () => {
    const payload = render(fixtureFragment('codege-truth-table.html'), 'markdown');
    expect(payload?.plain).toContain(
      '$((y \\rightarrow x) \\rightarrow z) \\lor (w \\rightarrow z)$'
    );
    expect(payload?.plain).toContain('Миша заполнял таблицу истинности логической функции F');
    expect(payload?.plain).not.toContain('\u200c');
    expect(payload?.plain).toMatch(/\|\s*---/);
    expect(payload?.plain).toMatch(/\|\s*F\s*\|/);
    expect(payload?.plain).toMatch(/\|\s*0\s*\|\s*0\s*\|\s*0\s*\|/);
    expect(payload?.html).toContain('<table>');
    expect(payload?.html).toContain('<th>F</th>');
    expect(payload?.html).toContain(
      '$((y \\rightarrow x) \\rightarrow z) \\lor (w \\rightarrow z)$'
    );
  });

  it('notion: clean TeX, flat table (no pipe / no html)', () => {
    const payload = render(fixtureFragment('codege-truth-table.html'), 'notion');
    expect(payload?.plain).toContain(
      '$$((y \\rightarrow x) \\rightarrow z) \\lor (w \\rightarrow z)$$'
    );
    expect(payload?.plain).not.toContain('|');
    expect(payload?.plain).toMatch(/F/);
    expect(payload?.html).toBeNull();
  });
});

describe('codege paragraphs and <pre>', () => {
  const frag = () => fixtureFragment('codege-turtle-task.html');

  it('markdown: separate <p> blocks and a <pre><code> with line breaks', () => {
    const { plain, html } = render(frag(), 'markdown') ?? {};
    expect(html?.match(/<p>/g)).toHaveLength(3);
    expect(html).toMatch(/<pre><code>Повтори 6 \[Вперёд 27 Направо 90 Вперёд 45 Направо 90\]\n/);
    expect(html?.match(/<pre>/g)).toHaveLength(1);
    expect(html?.split('<pre><code>')[1].split('</code></pre>')[0].split('\n')).toHaveLength(5);
    expect(html).toContain('  Опустить хвост');
    expect(html).not.toContain('\u200c');
    expect(plain).not.toContain('\u200c');
    expect(plain?.split('\n\n').length).toBeGreaterThanOrEqual(4);
    expect(plain).toContain('```\nПовтори 6');
    expect(plain).toContain('Определите количество точек.');
  });

  it('markdown: keeps bold as <strong> in html and ** in plain', () => {
    const { plain, html } = render(frag(), 'markdown') ?? {};
    expect(html).toContain('<strong>Поднять хвост</strong>');
    expect(html).toContain('<strong>Вперёд n</strong>');
    expect(plain).toContain('**Поднять хвост**');
    expect(html).not.toMatch(/[\uE010-\uE01D]/);
    expect(plain).not.toMatch(/[\uE010-\uE01D]/);
  });

  it('notion and office plain: no markers, no ** (formatting dropped)', () => {
    for (const target of /** @type {const} */ (['notion', 'office'])) {
      const { plain } = render(frag(), target) ?? {};
      expect(plain).toContain('Поднять хвост, означающая');
      expect(plain).not.toContain('**');
      expect(plain).not.toMatch(/[\uE010-\uE01D]/);
    }
  });

  it('notion: unchanged flat paragraphs, no html', () => {
    const payload = render(frag(), 'notion');
    expect(payload?.html).toBeNull();
    expect(payload?.plain).not.toContain('```');
    expect(payload?.plain).not.toContain('\u200c');
  });
});

describe('cleanup', () => {
  it('strips Stepik soft-lock including glued and ZWSP', () => {
    const plain = render(fixtureFragment('stepik-softlock.html'), 'markdown')?.plain ?? '';
    expect(plain).not.toMatch(/откройте/i);
    expect(plain).not.toMatch(/stepik\.org\/lesson/);
    expect(plain).toContain('real text stays');
  });

  it('cleanupText removes ZWSP and collapses NBSP noise', () => {
    expect(cleanupText('a\u200b b\u00a0\u00a0c')).toBe('a b c');
    expect(cleanupText('a\u2060b')).toBe('ab');
  });

  it('cleanupText collapses all newlines from math chrome', () => {
    expect(cleanupText('равен\n7\n, высота')).toBe('равен 7 , высота');
    expect(cleanupText('para one\n\npara two')).toBe('para one para two');
  });

  it('plainTextToClipboardHtml escapes markup', () => {
    expect(plainTextToClipboardHtml('a < b & c')).toBe('a &lt; b &amp; c');
  });
});

describe('settings', () => {
  it('normalizes target and migrates the old clipboardMode', () => {
    expect(normalizeTarget('notion')).toBe('notion');
    expect(normalizeTarget('office')).toBe('office');
    expect(normalizeTarget(undefined, 'latex')).toBe('markdown');
    expect(normalizeTarget(undefined, 'rich')).toBe('office');
    expect(normalizeTarget('nope')).toBe('notion');
    expect(normalizeTarget(undefined, undefined)).toBe('notion');
  });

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

describe('allow-copy CSS', () => {
  it('forces user-select on all elements including inputs', async () => {
    const { STYLE_CSS } = await import('../src/lib/allow-copy.js');
    expect(STYLE_CSS).toMatch(/html,\s*body,\s*\*/);
    expect(STYLE_CSS).toMatch(/user-select:\s*text\s*!important/);
    expect(STYLE_CSS).not.toMatch(/:not\(input\)/);
  });
});
