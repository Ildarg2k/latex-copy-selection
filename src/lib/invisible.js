/**
 * Zero-width / BOM characters used as anti-copy padding (e.g. codege.ru).
 * Safe to strip from TeX annotations and prose. Includes ZWJ (U+200D): soft-lock
 * sites insert it between letters; emoji ZWJ sequences are rare in these selections.
 */
export const INVISIBLE_CHARS_RE = /[\u200b\u200c\u200d\u2060\ufeff]/g;

/**
 * @param {string} text
 * @returns {string}
 */
export function stripInvisibleChars(text) {
  return String(text ?? '').replace(INVISIBLE_CHARS_RE, '');
}
