import { expect, it } from 'vitest';
import { payloadFromFragment } from '../src/lib/copy-payload.js';
import { htmlFragment } from './helpers.js';

const stepik = `<p><strong>Пример 1.</strong></p>
<pre>[(2, 'b'), (2, 'c'), (1, 'a')]</pre>
<pre>[(1, 'a'), (2, 'c'), (2, 'b')]</pre>
<p>Сравним <code>(2, 'b')</code> и <code>(2, 'c')</code></p>
<p><strong>Пример 2.</strong></p><pre>[1, 2, 2, 3, 3, 3]</pre>`;

it.each(['notion', 'office', 'markdown'])('keeps Stepik structure despite legacy %s', target => {
  const { html } = payloadFromFragment(htmlFragment(stepik), { target });
  const dom = htmlFragment(html);
  expect(dom.querySelectorAll('pre code')).toHaveLength(3);
  expect(dom.querySelectorAll('p code')).toHaveLength(2);
  expect(dom.querySelectorAll('strong')).toHaveLength(2);
});

it('distinguishes math from literal code and keeps tables', () => {
  const math = '<span data-latex="x+y">sum</span>';
  const copy = source => payloadFromFragment(htmlFragment(source), { delimiterStyle: 'parens' });
  expect(copy(math).plain).toBe('\\(x+y\\)');
  const { html } = copy(`${math}<pre>$x$</pre><table><tr><td>1</td></tr></table>`);
  expect(html).toContain('\\(x+y\\)');
  expect(html).toContain('<pre><code>$x$</code></pre>');
  expect(html).toContain('<td>1</td>');
});
