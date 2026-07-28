import {
  DEFAULT_SETTINGS,
  isAllowCopyHost,
  loadSettings,
  normalizeAllowCopyHosts,
} from '../lib/settings.js';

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
 * @param {number} [tabId]
 * @param {string} [url]
 */
async function updateBadgeForTab(tabId, url) {
  try {
    const s = await loadSettings();
    const hosts = normalizeAllowCopyHosts(s.allowCopyHosts);
    let host = hostFromUrl(url);
    /** @type {number | undefined} */
    let id = tabId;

    if (!id || !host) {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      id = tab?.id;
      host = host || hostFromUrl(tab?.url);
    }
    if (id == null) return;

    const on = isAllowCopyHost(hosts, host);
    if (on) {
      await chrome.action.setBadgeText({ tabId: id, text: 'ON' });
      await chrome.action.setBadgeBackgroundColor({ tabId: id, color: '#0b7a3b' });
      await chrome.action.setTitle({
        tabId: id,
        title: `LaTeX Copy Selection — allow copy on ${host}`,
      });
    } else {
      await chrome.action.setBadgeText({ tabId: id, text: '' });
      await chrome.action.setTitle({
        tabId: id,
        title: 'LaTeX Copy Selection',
      });
    }
  } catch {
    /* ignore */
  }
}

async function refreshActiveBadge() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id != null) await updateBadgeForTab(tab.id, tab.url);
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.get(DEFAULT_SETTINGS).then((current) => {
    chrome.storage.sync.set({
      enabled: current.enabled ?? DEFAULT_SETTINGS.enabled,
      delimiterStyle: current.delimiterStyle ?? DEFAULT_SETTINGS.delimiterStyle,
      clipboardMode: current.clipboardMode ?? DEFAULT_SETTINGS.clipboardMode,
      allowCopyHosts: normalizeAllowCopyHosts(
        current.allowCopyHosts ?? DEFAULT_SETTINGS.allowCopyHosts
      ),
    });
  });
  refreshActiveBadge();
});

chrome.tabs.onActivated.addListener((info) => {
  chrome.tabs.get(info.tabId).then((tab) => {
    updateBadgeForTab(tab.id, tab.url);
  });
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.url || changeInfo.status === 'complete') {
    updateBadgeForTab(tabId, tab.url || changeInfo.url);
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'sync') return;
  if (changes.allowCopyHosts) refreshActiveBadge();
});

refreshActiveBadge();
