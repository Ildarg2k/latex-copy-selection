/**
 * @typedef {'dollar' | 'parens'} DelimiterStyle
 */

/**
 * Strip equation tags that are noisy in notes (keep the math body).
 * @param {string} tex
 * @returns {string}
 */
export function stripEquationTags(tex) {
  let t = String(tex ?? '');
  // \tag{...} / \tag*{...} with simple brace contents
  t = t.replace(/\\tag\*?\{[^{}]*\}/g, '');
  return t.replace(/\s{2,}/g, ' ').trim();
}

/**
 * Wrap TeX source with the configured delimiter style.
 * @param {string} tex
 * @param {boolean} display
 * @param {DelimiterStyle} [style='dollar']
 * @returns {string}
 */
export function wrapLatex(tex, display, style = 'dollar') {
  const t = stripEquationTags(tex);
  if (!t) return '';
  if (style === 'parens') {
    return display ? `\\[${t}\\]` : `\\(${t}\\)`;
  }
  return display ? `$$${t}$$` : `$${t}$`;
}
