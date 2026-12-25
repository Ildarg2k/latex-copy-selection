import { describe, expect, it } from 'vitest';
import {
  findMathInText,
  isNotionHost,
  locateMathParts,
  textHasConvertibleMath,
} from '../src/lib/notion-math.js';
import { selectLocated } from '../src/lib/notion-paste.js';

describe('findMathInText', () => {
  it('finds inline $n$ and keeps the TeX body', () => {
    expect(findMathInText('длина равна $n$, алгоритм')).toEqual([
      { start: 12, end: 15, tex: 'n', display: false, raw: '$n$' },
    ]);
  });

  it('finds several inline formulas in one paragraph', () => {
    const text = 'равна $n$, пар $n -1$ и $n - 2$ сравнения';
    expect(findMathInText(text).map((m) => m.tex)).toEqual(['n', 'n -1', 'n - 2']);
  });

  it('finds display $$...$$ before treating dollars as inline', () => {
    expect(findMathInText('до $$E=mc^2$$ после')).toEqual([
      {
        start: 3,
        end: 13,
        tex: 'E=mc^2',
        display: true,
        raw: '$$E=mc^2$$',
      },
    ]);
  });

  it('finds \\(...\\) and \\[...\\]', () => {
    expect(findMathInText('см. \\(n-1\\) и \\[x^2\\]').map((m) => [m.tex, m.display])).toEqual([
      ['n-1', false],
      ['x^2', true],
    ]);
  });

  it('skips currency like $5 and $10', () => {
    expect(findMathInText('Costs $5 and $10')).toEqual([]);
  });

  it('skips math inside inline code and fenced blocks', () => {
    expect(findMathInText('код `$n$` и ещё $k$')).toEqual([
      { start: 16, end: 19, tex: 'k', display: false, raw: '$k$' },
    ]);
    expect(findMathInText('```\n$n$\n```\nпотом $m$').map((m) => m.tex)).toEqual(['m']);
  });

  it('skips escaped dollars', () => {
    expect(findMathInText('цена \\$n$')).toEqual([]);
  });
});

describe('locateMathParts', () => {
  it('maps a formula split across two text parts', () => {
    const located = locateMathParts(['длина $', 'n$ хвост']);
    expect(located).toHaveLength(1);
    expect(located[0].tex).toBe('n');
    expect(located[0].startPart).toBe(0);
    expect(located[0].endPart).toBe(1);
    expect(located[0].raw).toBe('$n$');
  });
});

describe('selectLocated', () => {
  it('selects a formula split across text nodes', () => {
    const wrap = document.createElement('div');
    const first = document.createTextNode('длина $');
    const second = document.createTextNode('n$ хвост');
    wrap.append(first, second);
    document.body.append(wrap);
    const located = locateMathParts([first.nodeValue || '', second.nodeValue || ''])[0];
    expect(selectLocated([first, second], located)).toBe('$n$');
    wrap.remove();
  });
});

describe('textHasConvertibleMath', () => {
  it('is true only when a convertible formula is present', () => {
    expect(textHasConvertibleMath('просто текст')).toBe(false);
    expect(textHasConvertibleMath('формула $n-1$')).toBe(true);
  });
});

describe('isNotionHost', () => {
  it('accepts web Notion hosts and rejects others', () => {
    expect(isNotionHost('www.notion.so')).toBe(true);
    expect(isNotionHost('notion.so')).toBe(true);
    expect(isNotionHost('www.notion.com')).toBe(true);
    expect(isNotionHost('app.notion.com')).toBe(true);
    expect(isNotionHost('foo.notion.site')).toBe(true);
    expect(isNotionHost('stepik.org')).toBe(false);
  });
});
