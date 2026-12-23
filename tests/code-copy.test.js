import { beforeEach, describe, expect, it } from 'vitest';
import { buildCopyPayload } from '../src/lib/copy-payload.js';
import { _resetCopySessionForTests, getLiveCopyPayload } from '../src/lib/copy-session.js';
import { DEFAULT_SETTINGS } from '../src/lib/settings.js';

const settings = { ...DEFAULT_SETTINGS, allowCopyHosts: [] };

const CODE = `def sort_like_nums(nums: list) -> None:
    n = len(nums)

    for i in range(n - 1):
        min_idx = i
        nums[i], nums[min_idx] = nums[min_idx], nums[i]`;

const HIGHLIGHTED = CODE.replace('->', '-&gt;').replace(
  /\b(def|for|in)\b/g,
  '<span class="hljs-keyword">$1</span>'
);

function select(node) {
  const range = document.createRange();
  range.selectNodeContents(node);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
}

describe('code keeps line breaks and indentation', () => {
  beforeEach(() => {
    _resetCopySessionForTests();
    window.getSelection().removeAllRanges();
    document.body.innerHTML = '';
  });

  it.each(['code', 'pre'])('selection of the whole <%s>', (tag) => {
    document.body.innerHTML = `<pre><code class="python hljs">${HIGHLIGHTED}</code></pre>`;
    select(document.querySelector(tag));
    const payload = buildCopyPayload(settings);
    expect(payload.plain).toBe(CODE);
    expect(payload.html).toContain('<pre><code>def sort_like_nums');
  });

  it('hidden textarea of a site copy button', () => {
    const area = document.createElement('textarea');
    area.value = CODE;
    document.body.appendChild(area);
    area.select();
    area.focus();
    area.setSelectionRange(0, CODE.length);
    expect(getLiveCopyPayload(settings, area)).toMatchObject({ plain: CODE, html: null });
  });

  it('inline code in prose stays inline', () => {
    document.body.innerHTML = '<p>a <code>x = 1</code> b</p>';
    select(document.querySelector('p'));
    expect(buildCopyPayload(settings).plain).toBe('a `x = 1` b');
  });
});
