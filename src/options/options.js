import {
  DEFAULT_SETTINGS,
  isAllowCopyHost,
  loadSettings,
  saveSettings,
  setAllowCopyHost,
} from '../lib/settings.js';

const enabledEl = /** @type {HTMLInputElement} */ (document.getElementById('enabled'));
const allowCopyEl = /** @type {HTMLInputElement} */ (document.getElementById('allowCopy'));
const allowCopyHostEl = /** @type {HTMLElement} */ (document.getElementById('allowCopyHost'));
const statusEl = /** @type {HTMLElement} */ (document.getElementById('status'));
const copyBtn = /** @type {HTMLButtonElement} */ (document.getElementById('copyBtn'));
const copyStatusEl = /** @type {HTMLElement} */ (document.getElementById('copyStatus'));
const extVersionEl = /** @type {HTMLElement | null} */ (document.getElementById('extVersion'));

/** @type {string} */
let currentHost = '';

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
 * @param {string | undefined} url
 * @returns {string}
 */
function hostFromUrl(url) {
  if (!url) return '';
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return u.hostname.toLowerCase();
  } catch {
    return '';
  }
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

    /** @type {{ ok: boolean, plain?: string, html?: string, error?: string, updatedAt?: number } | undefined} */
    let fromContent;
    /** @type {{ ok: boolean, plain?: string, html?: string, error?: string, updatedAt?: number } | undefined} */
    let fromSession;

    const contentPromise = chrome.tabs
      .sendMessage(tab.id, { type: 'COPY_SELECTION' })
      .catch(() => undefined);
    const sessionPromise = chrome.runtime
      .sendMessage({ type: 'GET_COPY_SNAPSHOT', tabId: tab.id })
      .catch(() => undefined);

    [fromContent, fromSession] = await Promise.all([contentPromise, sessionPromise]);

    /** @type {{ ok: boolean, plain?: string, html?: string, updatedAt?: number }[]} */
    const candidates = [fromContent, fromSession].filter(
      (r) => r?.ok && r.plain
    );
    if (candidates.length === 0) {
      showCopyStatus(
        fromContent?.error || fromSession?.error || 'Nothing selected',
        'err'
      );
      return;
    }

    candidates.sort((a, b) => {
      const dt = (b.updatedAt ?? 0) - (a.updatedAt ?? 0);
      if (dt !== 0) return dt;
      if (a === fromContent) return -1;
      if (b === fromContent) return 1;
      return 0;
    });
    const best = candidates[0];

    if (!best?.plain) {
      showCopyStatus('Nothing selected', 'err');
      return;
    }

    await writeClipboard(best.plain, best.html || best.plain);
    window.close();
  } catch (err) {
    showCopyStatus(err instanceof Error ? err.message : 'Copy failed', 'err');
  } finally {
    copyBtn.disabled = false;
  }
}

/**
 * @param {import('../lib/settings.js').ExtensionSettings} s
 */
function syncAllowCopyUi(s) {
  if (!currentHost) {
    allowCopyEl.checked = false;
    allowCopyEl.disabled = true;
    allowCopyHostEl.textContent = 'Open an http(s) page to enable';
    return;
  }
  allowCopyEl.disabled = false;
  allowCopyHostEl.textContent = currentHost;
  allowCopyEl.checked = isAllowCopyHost(s.allowCopyHosts, currentHost);
}

async function hydrate() {
  if (extVersionEl) {
    const v = chrome.runtime.getManifest()?.version;
    if (v) {
      extVersionEl.textContent = `v${v}`;
      extVersionEl.hidden = false;
    }
  }
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  currentHost = hostFromUrl(tab?.url);
  const s = await loadSettings();
  enabledEl.checked = s.enabled;
  checkRadio('clipboardMode', s.clipboardMode);
  checkRadio('delimiterStyle', s.delimiterStyle);
  syncAllowCopyUi(s);
}

enabledEl.addEventListener('change', async () => {
  await saveSettings({ enabled: enabledEl.checked });
  showSaved();
});

allowCopyEl.addEventListener('change', async () => {
  if (!currentHost) {
    allowCopyEl.checked = false;
    return;
  }
  await setAllowCopyHost(currentHost, allowCopyEl.checked);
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
  syncAllowCopyUi({ ...DEFAULT_SETTINGS, allowCopyHosts: [] });
});
