import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderSelection } from '../src/lib/render.js';
import { extractSegments } from '../src/lib/segments.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * @param {string} name
 * @returns {DocumentFragment}
 */
export function fixtureFragment(name) {
  return htmlFragment(readFileSync(join(__dirname, 'fixtures', name), 'utf8'));
}

/**
 * @param {string} html
 * @returns {DocumentFragment}
 */
export function htmlFragment(html) {
  const wrap = document.createElement('div');
  wrap.innerHTML = html;
  const frag = document.createDocumentFragment();
  while (wrap.firstChild) frag.appendChild(wrap.firstChild);
  return frag;
}

/**
 * @param {DocumentFragment} frag
 * @param {import('../src/lib/settings.js').ClipboardTarget} target
 * @param {import('../src/lib/delimiters.js').DelimiterStyle} [delimiterStyle]
 */
export function render(frag, target, delimiterStyle = 'dollar') {
  return renderSelection(extractSegments(frag), { target, delimiterStyle });
}
