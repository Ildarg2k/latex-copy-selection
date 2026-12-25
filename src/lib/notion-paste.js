import {
  isNotionHost,
  locateMathParts,
  textHasConvertibleMath,
} from './notion-math.js';

const SKIP =
  '.notion-code-block, .notion-equation-block, .notion-text-equation-token, pre, code';
const EDITABLE = '[contenteditable="true"], [data-content-editable-leaf="true"]';
const SETTLE_MS = 350;
const GIVE_UP_MS = 2000;
const MAX_STEPS = 40;

let busy = false;

/**
 * @param {number} ms
 * @returns {Promise<void>}
 */
function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * @param {Node} node
 * @returns {boolean}
 */
function isConvertibleText(node) {
  const el = node.parentElement;
  if (!el || el.closest(SKIP)) return false;
  return !!(el.closest(EDITABLE) || el.closest('.notion-page-content'));
}

/**
 * @param {Node} root
 * @returns {Text[]}
 */
function textPieces(root) {
  /** @type {Text[]} */
  const pieces = [];
  const scope = root.nodeType === Node.TEXT_NODE ? root.parentElement : root;
  if (!scope) return pieces;
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    if (isConvertibleText(node)) pieces.push(/** @type {Text} */ (node));
    node = walker.nextNode();
  }
  return pieces;
}

/**
 * @param {Text[]} pieces
 * @param {import('./notion-math.js').LocatedMath} located
 * @returns {string}
 */
export function selectLocated(pieces, located) {
  const start = pieces[located.startPart];
  const end = pieces[located.endPart];
  if (!start || !end) return '';
  const range = document.createRange();
  range.setStart(start, located.startOffset);
  range.setEnd(end, located.endOffset);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
  return selection?.toString() || '';
}

/**
 * @param {string} key
 * @param {{ keyCode?: number }} [opts]
 */
function dispatchKey(key, opts = {}) {
  const target = document.activeElement || document.body;
  target.dispatchEvent(
    new KeyboardEvent('keydown', {
      key,
      keyCode: opts.keyCode || 0,
      which: opts.keyCode || 0,
      bubbles: true,
      cancelable: true,
    })
  );
}

function clickDone() {
  const buttons = document.querySelectorAll('[role="button"]');
  for (const button of buttons) {
    const label = (button.textContent || '').trim();
    if (label === 'Done' || label === 'Готово') {
      button.click();
      return true;
    }
  }
  return false;
}

/**
 * @param {Text[]} pieces
 * @param {import('./notion-math.js').LocatedMath} located
 * @returns {Promise<boolean>}
 */
async function applyLocated(pieces, located) {
  const selected = selectLocated(pieces, located).replace(/\u00a0/g, ' ');
  if (selected !== located.raw) return false;

  if (!located.display) {
    document.execCommand('insertText', false, `$$${located.tex}$$`);
    await delay(280);
    return true;
  }

  document.execCommand('delete', false);
  await delay(40);
  document.execCommand('insertText', false, '/math');
  await delay(140);
  dispatchKey('Enter', { keyCode: 13 });
  await delay(160);
  document.execCommand('insertText', false, located.tex);
  await delay(80);
  if (!clickDone()) dispatchKey('Escape', { keyCode: 27 });
  await delay(220);
  return true;
}

/**
 * @param {Node | null} root
 * @returns {Promise<void>}
 */
async function convertRoot(root) {
  if (!root) return;
  const skipped = new Set();
  for (let step = 0; step < MAX_STEPS; step += 1) {
    const pieces = textPieces(root).filter((node) => node.isConnected);
    const located = locateMathParts(pieces.map((node) => node.nodeValue || ''));
    const hit = located.find(
      (item) => !skipped.has(`${item.start}:${item.end}:${item.raw}`)
    );
    if (!hit) return;
    const ok = await applyLocated(pieces, hit);
    if (!ok) skipped.add(`${hit.start}:${hit.end}:${hit.raw}`);
  }
}

/**
 * @param {Node} node
 * @param {Set<Node>} seen
 */
function collectText(node, seen) {
  if (node.nodeType === Node.TEXT_NODE) {
    seen.add(node);
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  let next = walker.nextNode();
  while (next) {
    seen.add(next);
    next = walker.nextNode();
  }
}

/**
 * @param {Element[]} elements
 * @returns {Element[]}
 */
function topElements(elements) {
  return elements.filter(
    (el) => !elements.some((other) => other !== el && other.contains(el))
  );
}

/**
 * @param {Node[]} nodes
 * @returns {Promise<void>}
 */
async function convertTargets(nodes) {
  if (busy) return;
  busy = true;
  try {
    /** @type {Element[]} */
    const elements = [];
    /** @type {Text[]} */
    const texts = [];
    for (const node of nodes) {
      if (!node.isConnected) continue;
      if (node.nodeType === Node.ELEMENT_NODE) elements.push(/** @type {Element} */ (node));
      else if (node.nodeType === Node.TEXT_NODE) texts.push(/** @type {Text} */ (node));
    }
    const tops = topElements(elements);
    for (const el of tops) await convertRoot(el);
    for (const text of texts) {
      if (!text.isConnected) continue;
      if (tops.some((el) => el.contains(text))) continue;
      await convertRoot(text.parentElement);
    }
  } finally {
    busy = false;
  }
}

/**
 * @param {ClipboardEvent} event
 */
function onNotionPaste(event) {
  if (busy) return;
  const plain = event.clipboardData?.getData('text/plain') || '';
  if (!textHasConvertibleMath(plain)) return;

  const root = document.querySelector('.notion-page-content') || document.body;
  /** @type {Set<Node>} */
  const seen = new Set();
  let settled = false;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let timer = null;

  const finish = () => {
    if (settled) return;
    settled = true;
    observer.disconnect();
    if (timer != null) clearTimeout(timer);
    clearTimeout(hard);
    convertTargets([...seen]).catch(() => {});
  };

  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === 'characterData') seen.add(record.target);
      for (const node of record.addedNodes) collectText(node, seen);
    }
    if (timer != null) clearTimeout(timer);
    timer = setTimeout(finish, SETTLE_MS);
  });

  observer.observe(root, { subtree: true, childList: true, characterData: true });
  const hard = setTimeout(finish, GIVE_UP_MS);
}

/**
 * Web Notion only. The Windows app is outside the extension.
 */
export function installNotionPaste() {
  if (typeof document === 'undefined' || typeof location === 'undefined') return;
  if (!isNotionHost(location.hostname)) return;
  document.addEventListener('paste', onNotionPaste, true);
}
