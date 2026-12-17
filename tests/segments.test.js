import { describe, expect, it } from 'vitest';
import { extractSegments } from '../src/lib/segments.js';
import { fixtureFragment, htmlFragment } from './helpers.js';

const MATH_ITALIC_O = String.fromCodePoint(0x1d442);

/** KaTeX as Stepik ships it: MathML twin (math-italic unicode) + visible HTML. */
const STEPIK_KATEX = `<p>Помимо нотации <span class="math-tex"><span class="katex"><span class="katex-mathml"><math><semantics><mrow><mi>${MATH_ITALIC_O}</mi></mrow><annotation encoding="application/x-tex">O</annotation></semantics></math></span><span class="katex-html" aria-hidden="true"><span class="mord mathnormal">O</span></span></span></span>-большое</p>`;

describe('extractSegments', () => {
  it('turns a KaTeX formula into one math segment with TeX and visible text', () => {
    const { segments } = extractSegments(htmlFragment(STEPIK_KATEX));
    const maths = segments.filter((s) => s.kind === 'math');
    expect(maths).toEqual([{ kind: 'math', tex: 'O', visible: 'O', display: false }]);
  });

  it('never puts the MathML twin into prose', () => {
    const { segments } = extractSegments(htmlFragment(STEPIK_KATEX));
    const prose = segments
      .filter((s) => s.kind === 'text')
      .map((s) => s.text)
      .join('');
    expect(prose).not.toContain(MATH_ITALIC_O);
    expect(prose).toContain('Помимо нотации');
    expect(prose).toContain('-большое');
  });

  it('drops the MathML twin even when KaTeX has no TeX annotation', () => {
    const html = `<p>а <span class="katex"><span class="katex-mathml"><math><mi>${MATH_ITALIC_O}</mi></math></span><span class="katex-html">O</span></span> б</p>`;
    const { segments } = extractSegments(htmlFragment(html));
    const text = segments.map((s) => (s.kind === 'text' ? s.text : '')).join('');
    expect(text).not.toContain(MATH_ITALIC_O);
    expect(text.replace(/[\s\uE004]+/g, ' ').trim()).toBe('а O б');
  });

  it('keeps images as image segments in document order', () => {
    const { segments } = extractSegments(fixtureFragment('katex-with-img.html'));
    const kinds = segments.map((s) => s.kind).filter((k) => k !== 'text');
    expect(kinds).toEqual(['image', 'math']);
  });

  it('keeps HTML tables as table segments with header cells', () => {
    const { segments } = extractSegments(fixtureFragment('codege-truth-table.html'));
    const table = segments.find((s) => s.kind === 'table');
    expect(table?.kind).toBe('table');
    if (table?.kind !== 'table') return;
    expect(table.rows).toHaveLength(4);
    expect(table.rows[0]).toHaveLength(5);
    expect(table.rows[0][4]).toMatchObject({ kind: 'cell', isHeader: true });
    expect(table.rows[0][4].segments).toEqual([{ kind: 'text', text: 'F' }]);
    expect(table.rows[1][2].segments).toEqual([{ kind: 'text', text: '0' }]);
  });

  it('keeps original MathML in richHtml for Office paste', () => {
    const { richHtml } = extractSegments(htmlFragment(STEPIK_KATEX));
    expect(richHtml).toContain('katex-mathml');
  });

  it('does not mutate the fragment it reads', () => {
    const frag = htmlFragment(STEPIK_KATEX);
    const before = frag.textContent;
    extractSegments(frag);
    expect(frag.textContent).toBe(before);
  });
});
