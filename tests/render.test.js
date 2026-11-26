import { describe, expect, it } from 'vitest';
import { renderSelection } from '../src/lib/render.js';
import { fixtureFragment, render } from './helpers.js';

/** @type {import('../src/lib/segments.js').ExtractedSelection} */
const LESSON = {
  richHtml: '<p>rich<span class="katex-mathml">x</span></p>',
  segments: [
    { kind: 'text', text: 'Помимо нотации ' },
    { kind: 'math', tex: 'O', visible: 'O', display: false },
    { kind: 'text', text: '-большое и ' },
    { kind: 'math', tex: '\\boldsymbol{\\Omega}', visible: 'Ω', display: false },
    { kind: 'text', text: '-большое.\n Функция ' },
    { kind: 'math', tex: 'f(n)', visible: 'f(n)', display: false },
    { kind: 'text', text: ' есть.' },
  ],
};

describe('renderSelection: notion', () => {
  it('writes $$tex$$ in plain text and no html', () => {
    const payload = renderSelection(LESSON, { target: 'notion' });
    expect(payload).toEqual({
      plain:
        'Помимо нотации $$O$$-большое и $$\\boldsymbol{\\Omega}$$-большое. Функция $$f(n)$$ есть.',
      html: null,
    });
  });

  it('puts a display formula on its own line', () => {
    const payload = renderSelection(
      {
        richHtml: '',
        segments: [
          { kind: 'text', text: 'До ' },
          { kind: 'math', tex: 'E=mc^2', visible: 'E=mc2', display: true },
          { kind: 'text', text: ' после' },
        ],
      },
      { target: 'notion' }
    );
    expect(payload?.plain).toBe('До\n$$E=mc^2$$\nпосле');
  });

  it('ignores the delimiter style', () => {
    const payload = renderSelection(LESSON, { target: 'notion', delimiterStyle: 'parens' });
    expect(payload?.plain).toContain('$$O$$');
  });
});

describe('renderSelection: markdown', () => {
  it('uses delimiters in plain and escaped LaTeX prose in html', () => {
    const payload = renderSelection(LESSON, { target: 'markdown' });
    expect(payload?.plain).toBe(
      'Помимо нотации $O$-большое и $\\boldsymbol{\\Omega}$-большое. Функция $f(n)$ есть.'
    );
    expect(payload?.html).toContain('$f(n)$');
    expect(payload?.html).not.toContain('katex');
  });

  it('parens style', () => {
    const payload = renderSelection(LESSON, { target: 'markdown', delimiterStyle: 'parens' });
    expect(payload?.plain).toContain('\\(O\\)-большое');
  });

  it('keeps images in html, not in plain', () => {
    const payload = render(fixtureFragment('katex-with-img.html'), 'markdown');
    expect(payload?.plain).toContain('$a+b$');
    expect(payload?.plain).not.toContain('<img');
    expect(payload?.html).toContain('<img');
    expect(payload?.html).toContain('https://example.com/fig.png');
    expect(payload?.html).toContain('$a+b$');
  });
});

describe('renderSelection: office', () => {
  it('visible text in plain and original rich html', () => {
    const payload = renderSelection(LESSON, { target: 'office' });
    expect(payload?.plain).toBe('Помимо нотации O-большое и Ω-большое. Функция f(n) есть.');
    expect(payload?.html).toBe(LESSON.richHtml);
  });
});

describe('renderSelection: prose only', () => {
  it('returns cleaned text for every target', () => {
    const extracted = { richHtml: '', segments: [{ kind: 'text', text: '  Просто\n текст ' }] };
    for (const target of /** @type {const} */ (['notion', 'markdown', 'office'])) {
      expect(renderSelection(extracted, { target })?.plain).toBe('Просто текст');
    }
  });

  it('returns null for an empty selection', () => {
    expect(renderSelection({ richHtml: '', segments: [] }, { target: 'notion' })).toBeNull();
  });
});
