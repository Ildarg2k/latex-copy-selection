import { describe, expect, it } from 'vitest';
import { fixtureFragment, render } from './helpers.js';

describe('notion target on Stepik markup', () => {
  it('keeps equations inline and puts image URLs on their own lines', () => {
    const out = render(fixtureFragment('stepik-omega.html'), 'notion');
    expect(out.html).toBeNull();
    expect(out.plain).toContain('$$\\Omega$$-большое\n\nПомимо нотации $$O$$-большое');
    expect(out.plain).toContain('$$\\boldsymbol{\\Omega}$$-большое');
    expect(out.plain).toContain('\nhttps://ucarecdn.stepik.net/ed94829f-9ed1-45f0-aa12-75bd344eddd4/\n');
    expect(out.plain).toContain('Буквы $$f(n)$$ называется оме́га.');
    expect(out.plain).not.toMatch(/\*\*|^- |!\[/m);
  });

  it('markdown target keeps image URLs out of plain text', () => {
    const out = render(fixtureFragment('stepik-omega.html'), 'markdown');
    expect(out.plain).not.toContain('ucarecdn');
  });
});
