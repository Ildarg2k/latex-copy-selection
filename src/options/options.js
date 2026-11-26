import {
  DEFAULT_SETTINGS,
  isAllowCopyHost,
  loadSettings,
  normalizeTarget,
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
 * @param {string | null | undefined} html omitted for Notion
 */
async function writeClipboard(plain, html) {
  if (!html) {
    await navigator.clipboard.writeText(plain);
    return;
  }
  await navigator.clipboard.write([
    new ClipboardItem({
      'text/plain': new Blob([plain], { type: 'text/plain' }),
      'text/html': new Blob([html], { type: 'text/html' }),
    }),
  ]);
}

async function copySelection() {
  copyBtn.disabled = true;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) {
      showCopyStatus('No active tab', 'err');
      return;
    }

    /** @type {{ ok: boolean, plain?: string, html?: string | null, error?: string } | undefined} */
    const result = await chrome.runtime
      .sendMessage({ type: 'COPY_FROM_TAB', tabId: tab.id })
      .catch(() => undefined);
    if (!result?.ok || !result.plain) {
      showCopyStatus(result?.error || 'Nothing selected', 'err');
      return;
    }

    await writeClipboard(result.plain, result.html);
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
  checkRadio('target', s.target);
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

for (const radio of document.querySelectorAll('input[name="target"]')) {
  radio.addEventListener('change', async (e) => {
    const t = /** @type {HTMLInputElement} */ (e.target);
    if (!t.checked) return;
    await saveSettings({ target: normalizeTarget(t.value) });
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
  checkRadio('target', DEFAULT_SETTINGS.target);
  checkRadio('delimiterStyle', DEFAULT_SETTINGS.delimiterStyle);
  syncAllowCopyUi({ ...DEFAULT_SETTINGS, allowCopyHosts: [] });
});
