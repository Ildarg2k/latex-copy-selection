import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../lib/settings.js';

const enabledEl = /** @type {HTMLInputElement} */ (document.getElementById('enabled'));
const statusEl = /** @type {HTMLElement} */ (document.getElementById('status'));
const copyBtn = /** @type {HTMLButtonElement} */ (document.getElementById('copyBtn'));
const copyStatusEl = /** @type {HTMLElement} */ (document.getElementById('copyStatus'));

function showSaved() {
  statusEl.hidden = false;
  clearTimeout(showSaved._t);
  showSaved._t = setTimeout(() => {
    statusEl.hidden = true;
  }, 1200);
}

/**
 * @param {string} text
 * @param {'ok' | 'err'} kind
 */
function showCopyStatus(text, kind) {
  copyStatusEl.hidden = false;
  copyStatusEl.textContent = text;
  copyStatusEl.dataset.kind = kind;
  clearTimeout(showCopyStatus._t);
  showCopyStatus._t = setTimeout(() => {
    copyStatusEl.hidden = true;
  }, 2000);
}

/**
 * @param {string} name
 * @param {string} value
 */
function checkRadio(name, value) {
  const radio = /** @type {HTMLInputElement | null} */ (
    document.querySelector(`input[name="${name}"][value="${value}"]`)
  );
  if (radio) radio.checked = true;
}

/**
 * @param {string} plain
 * @param {string} html
 */
async function writeClipboard(plain, html) {
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/plain': new Blob([plain], { type: 'text/plain' }),
          'text/html': new Blob([html || plain], { type: 'text/html' }),
        }),
      ]);
      return;
    } catch {
      // Fall through to plain text.
    }
  }
  await navigator.clipboard.writeText(plain);
}

async function copySelection() {
  copyBtn.disabled = true;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) {
      showCopyStatus('No active tab', 'err');
      return;
    }

    /** @type {{ ok: boolean, plain?: string, html?: string, error?: string }} */
    let response;
    try {
      response = await chrome.tabs.sendMessage(tab.id, { type: 'COPY_SELECTION' });
    } catch {
      showCopyStatus('Open a normal web page and select text', 'err');
      return;
    }

    if (!response?.ok || !response.plain) {
      showCopyStatus(response?.error || 'Nothing selected', 'err');
      return;
    }

    await writeClipboard(response.plain, response.html || response.plain);
    showCopyStatus('Copied', 'ok');
  } catch (err) {
    showCopyStatus(err instanceof Error ? err.message : 'Copy failed', 'err');
  } finally {
    copyBtn.disabled = false;
  }
}

async function hydrate() {
  const s = await loadSettings();
  enabledEl.checked = s.enabled;
  checkRadio('clipboardMode', s.clipboardMode);
  checkRadio('delimiterStyle', s.delimiterStyle);
}

enabledEl.addEventListener('change', async () => {
  await saveSettings({ enabled: enabledEl.checked });
  showSaved();
});

for (const radio of document.querySelectorAll('input[name="clipboardMode"]')) {
  radio.addEventListener('change', async (e) => {
    const t = /** @type {HTMLInputElement} */ (e.target);
    if (!t.checked) return;
    await saveSettings({
      clipboardMode: t.value === 'rich' ? 'rich' : 'latex',
    });
    showSaved();
  });
}

for (const radio of document.querySelectorAll('input[name="delimiterStyle"]')) {
  radio.addEventListener('change', async (e) => {
    const t = /** @type {HTMLInputElement} */ (e.target);
    if (!t.checked) return;
    await saveSettings({
      delimiterStyle: t.value === 'parens' ? 'parens' : 'dollar',
    });
    showSaved();
  });
}

copyBtn.addEventListener('click', () => {
  copySelection().catch(() => {
    showCopyStatus('Copy failed', 'err');
  });
});

hydrate().catch(() => {
  enabledEl.checked = DEFAULT_SETTINGS.enabled;
  checkRadio('clipboardMode', DEFAULT_SETTINGS.clipboardMode);
  checkRadio('delimiterStyle', DEFAULT_SETTINGS.delimiterStyle);
});
