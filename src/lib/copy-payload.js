import { cleanupText, plainTextToClipboardHtml } from './cleanup.js';
import { rewriteMathInPlace, selectionHasMath } from './extract.js';
import {
  buildClipboardFromSelection,
  cloneSelectionFragment,
  serializeLatexHtml,
  serializePlain,
  serializeRichHtml,
} from './selection.js';

/**
 * @typedef {import('./settings.js').ExtensionSettings} ExtensionSettings
 * @typedef {import('./delimiters.js').DelimiterStyle} DelimiterStyle
 */

/**
 * Resolve plain text when math rewrite did not apply.
 * Prefer live toString, then cache, then clone fragment serialization.
 * @param {Selection | null} selection
 * @param {boolean} hasLive
 * @param {string} cachedPlain
 * @param {DocumentFragment | null} [liveFrag]
 * @returns {string}
 */
function resolveProsePlain(selection, hasLive, cachedPlain, liveFrag = null) {
  if (hasLive) {
    const fromSel = cleanupText(selection?.toString() || '');
    if (fromSel) return fromSel;
  }
  const fromCache = cleanupText(cachedPlain || '');
  if (fromCache) return fromCache;
  if (liveFrag) {
    const fromFrag = serializePlain(
      /** @type {DocumentFragment} */ (liveFrag.cloneNode(true))
    );
    if (fromFrag) return fromFrag;
  }
  if (hasLive) {
    const frag = cloneSelectionFragment(selection);
    if (frag) {
      const fromFrag = serializePlain(frag);
      if (fromFrag) return fromFrag;
    }
  }
  return '';
}

/**
 * @param {DocumentFragment | null} frag
 * @param {string} plain
 * @returns {string}
 */
function latexHtmlFromFragOrPlain(frag, plain) {
  if (frag) {
    try {
      return serializeLatexHtml(
        /** @type {DocumentFragment} */ (frag.cloneNode(true))
      );
    } catch {
      // fall through to plain html
    }
  }
  return plainTextToClipboardHtml(plain);
}

/**
 * @param {DocumentFragment} frag
 * @param {DelimiterStyle} style
 * @returns {{ plain: string, html: string } | null}
 */
function payloadFromMathFrag(frag, style) {
  rewriteMathInPlace(frag, style);
  const plain = serializePlain(
    /** @type {DocumentFragment} */ (frag.cloneNode(true))
  );
  if (!plain) return null;
  let html;
  try {
    html = serializeLatexHtml(
      /** @type {DocumentFragment} */ (frag.cloneNode(true))
    );
  } catch {
    html = plainTextToClipboardHtml(plain);
  }
  return { plain, html };
}

/**
 * @param {object} [opts]
 * @param {DelimiterStyle} [opts.style]
 * @param {DocumentFragment | null} [opts.cachedFrag]
 * @param {string} [opts.cachedPlain]
 * @returns {{ plain: string, html: string } | null}
 */
export function buildLatexPayload({
  style = 'dollar',
  cachedFrag = null,
  cachedPlain = '',
} = {}) {
  const selection = typeof window !== 'undefined' ? window.getSelection() : null;
  const hasLive = Boolean(
    selection && selection.rangeCount > 0 && !selection.isCollapsed
  );

  if (hasLive) {
    try {
      const live = buildClipboardFromSelection({ style, selection });
      if (live) return live;
    } catch {
      /* prose fallback below */
    }
    let frag = null;
    try {
      frag = cloneSelectionFragment(selection);
    } catch {
      frag = null;
    }
    const plain = resolveProsePlain(selection, true, cachedPlain, frag);
    if (!plain) return null;
    return { plain, html: latexHtmlFromFragOrPlain(frag, plain) };
  }

  if (cachedFrag && selectionHasMath(cachedFrag)) {
    try {
      const frag = /** @type {DocumentFragment} */ (cachedFrag.cloneNode(true));
      const fromMath = payloadFromMathFrag(frag, style);
      if (fromMath) return fromMath;
    } catch {
      /* prose fallback below */
    }
  }

  const plain = resolveProsePlain(null, false, cachedPlain, cachedFrag);
  if (!plain) return null;
  return {
    plain,
    html: latexHtmlFromFragOrPlain(cachedFrag, plain),
  };
}

/**
 * @param {object} [opts]
 * @param {DocumentFragment | null} [opts.cachedFrag]
 * @param {string} [opts.cachedPlain]
 * @returns {{ plain: string, html: string } | null}
 */
export function buildRichPayload({ cachedFrag = null, cachedPlain = '' } = {}) {
  const selection = typeof window !== 'undefined' ? window.getSelection() : null;
  const hasLive = Boolean(
    selection && selection.rangeCount > 0 && !selection.isCollapsed
  );

  const frag = hasLive
    ? cloneSelectionFragment(selection)
    : cachedFrag
      ? /** @type {DocumentFragment} */ (cachedFrag.cloneNode(true))
      : null;

  const plain = resolveProsePlain(selection, hasLive, cachedPlain, frag);
  if (!plain && !frag) return null;
  if (!plain) return null;

  const html = (() => {
    if (!frag) return plainTextToClipboardHtml(plain);
    try {
      return serializeRichHtml(
        /** @type {DocumentFragment} */ (frag.cloneNode(true))
      );
    } catch {
      return plainTextToClipboardHtml(plain);
    }
  })();

  return {
    plain,
    html: html || plainTextToClipboardHtml(plain),
  };
}

/**
 * @param {ExtensionSettings} settings
 * @param {object} [cache]
 * @param {DocumentFragment | null} [cache.cachedFrag]
 * @param {string} [cache.cachedPlain]
 * @returns {{ plain: string, html: string } | null}
 */
export function buildCopyPayload(settings, cache = {}) {
  if (settings.clipboardMode === 'rich') {
    return buildRichPayload(cache);
  }
  return buildLatexPayload({
    style: settings.delimiterStyle,
    cachedFrag: cache.cachedFrag ?? null,
    cachedPlain: cache.cachedPlain ?? '',
  });
}
