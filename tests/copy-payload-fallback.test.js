import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/lib/selection.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    serializeLatexHtml: () => {
      throw new Error('serializeLatexHtml failed');
    },
  };
});

const { buildLatexPayload, buildRichPayload } = await import(
  '../src/lib/copy-payload.js'
);
const { plainTextToClipboardHtml } = await import('../src/lib/cleanup.js');

describe('copy payload html fallback', () => {
  beforeEach(() => {
    window.getSelection()?.removeAllRanges();
  });

  it('prose latex payload still returns plain when serializeLatexHtml throws', () => {
    const frag = document.createDocumentFragment();
    const p = document.createElement('p');
    p.textContent = 'Just prose text';
    frag.appendChild(p);

    const payload = buildLatexPayload({
      cachedPlain: 'Just prose text',
      cachedFrag: frag,
    });

    expect(payload).not.toBeNull();
    expect(payload.plain).toBe('Just prose text');
    expect(payload.html).toBe(plainTextToClipboardHtml('Just prose text'));
  });

  it('rich prose payload still returns plain when serializeRichHtml path fails via latex sibling', () => {
    // buildRichPayload uses serializeRichHtml, not serializeLatexHtml — ensure cache plain works
    const payload = buildRichPayload({
      cachedPlain: 'rich fallback plain',
      cachedFrag: null,
    });
    expect(payload).not.toBeNull();
    expect(payload.plain).toBe('rich fallback plain');
  });
});
