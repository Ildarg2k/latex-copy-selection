(() => {
  // src/lib/settings.js
  var DEFAULT_SETTINGS = {
    enabled: true,
    delimiterStyle: "dollar",
    target: "notion",
    allowCopyHosts: []
  };
  var TARGETS = (
    /** @type {const} */
    ["notion", "markdown", "office"]
  );
  function normalizeTarget(value, legacyMode) {
    if (TARGETS.includes(
      /** @type {ClipboardTarget} */
      value
    )) {
      return (
        /** @type {ClipboardTarget} */
        value
      );
    }
    if (value === void 0) {
      if (legacyMode === "latex") return "markdown";
      if (legacyMode === "rich") return "office";
    }
    return DEFAULT_SETTINGS.target;
  }
  function normalizeAllowCopyHosts(value) {
    if (!Array.isArray(value)) return [];
    const out = [];
    const seen = /* @__PURE__ */ new Set();
    for (const item of value) {
      if (typeof item !== "string") continue;
      const host = item.trim().toLowerCase();
      if (!host || seen.has(host)) continue;
      seen.add(host);
      out.push(host);
    }
    return out;
  }
  function normalizeHost(host) {
    if (!host || typeof host !== "string") return "";
    return host.trim().toLowerCase();
  }
  function isAllowCopyHost(hosts, host) {
    const h = normalizeHost(host);
    if (!h) return false;
    return normalizeAllowCopyHosts(hosts).includes(h);
  }
  async function loadSettings() {
    try {
      const raw = await chrome.storage.sync.get([
        "enabled",
        "delimiterStyle",
        "target",
        "clipboardMode",
        "allowCopyHosts"
      ]);
      return {
        enabled: raw.enabled !== false,
        delimiterStyle: raw.delimiterStyle === "parens" ? "parens" : "dollar",
        target: normalizeTarget(raw.target, raw.clipboardMode),
        allowCopyHosts: normalizeAllowCopyHosts(raw.allowCopyHosts)
      };
    } catch {
      return { ...DEFAULT_SETTINGS, allowCopyHosts: [] };
    }
  }

  // src/background/sw.js
  function hostFromUrl(url) {
    if (!url) return "";
    try {
      const u = new URL(url);
      if (u.protocol !== "http:" && u.protocol !== "https:") return "";
      return u.hostname.toLowerCase();
    } catch {
      return "";
    }
  }
  async function updateBadgeForTab(tabId, url) {
    try {
      const s = await loadSettings();
      const hosts = normalizeAllowCopyHosts(s.allowCopyHosts);
      let host = hostFromUrl(url);
      let id = tabId;
      if (!id || !host) {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        id = tab?.id;
        host = host || hostFromUrl(tab?.url);
      }
      if (id == null) return;
      const on = isAllowCopyHost(hosts, host);
      if (on) {
        await chrome.action.setBadgeText({ tabId: id, text: "ON" });
        await chrome.action.setBadgeBackgroundColor({ tabId: id, color: "#0b7a3b" });
        await chrome.action.setTitle({
          tabId: id,
          title: `LaTeX Copy Selection \u2014 allow copy on ${host}`
        });
      } else {
        await chrome.action.setBadgeText({ tabId: id, text: "" });
        await chrome.action.setTitle({
          tabId: id,
          title: "LaTeX Copy Selection"
        });
      }
    } catch {
    }
  }
  async function refreshActiveBadge() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id != null) await updateBadgeForTab(tab.id, tab.url);
  }
  chrome.runtime.onInstalled.addListener(() => {
    loadSettings().then(async (current) => {
      await chrome.storage.sync.set({
        enabled: current.enabled,
        delimiterStyle: current.delimiterStyle,
        target: current.target,
        allowCopyHosts: normalizeAllowCopyHosts(current.allowCopyHosts)
      });
      await chrome.storage.sync.remove("clipboardMode");
    });
    refreshActiveBadge();
  });
  chrome.tabs.onActivated.addListener((info) => {
    chrome.tabs.get(info.tabId).then((tab) => {
      updateBadgeForTab(tab.id, tab.url);
    });
  });
  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.url || changeInfo.status === "complete") {
      updateBadgeForTab(tabId, tab.url || changeInfo.url);
    }
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") return;
    if (changes.allowCopyHosts) refreshActiveBadge();
  });
  function snapKey(tabId) {
    return `copySnap:${tabId}`;
  }
  async function readSnapshot(tabId) {
    const stored = await chrome.storage.session.get(snapKey(tabId));
    const snap = stored[snapKey(tabId)];
    return snap?.plain ? snap : null;
  }
  async function publishSnapshot(tabId, frameId, snap) {
    const prev = await readSnapshot(tabId);
    const nextAt = typeof snap.updatedAt === "number" ? snap.updatedAt : Date.now();
    if (prev && prev.updatedAt > nextAt) return;
    await chrome.storage.session.set({
      [snapKey(tabId)]: {
        source: snap.source === "field" ? "field" : "dom",
        plain: String(snap.plain),
        html: typeof snap.html === "string" && snap.html ? snap.html : null,
        updatedAt: nextAt,
        frameId
      }
    });
  }
  async function copyFromTab(tabId) {
    const snap = await readSnapshot(tabId);
    const frameId = snap?.frameId ?? 0;
    const live = await chrome.tabs.sendMessage(tabId, { type: "COPY_SELECTION" }, { frameId }).catch(() => void 0);
    if (live?.ok && live.plain) return { ok: true, plain: live.plain, html: live.html ?? null };
    if (snap) return { ok: true, plain: snap.plain, html: snap.html };
    return { ok: false, error: "Nothing selected" };
  }
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || typeof message !== "object") return void 0;
    if (message.type === "PUBLISH_COPY_SNAPSHOT") {
      const tabId = sender.tab?.id;
      if (tabId == null || !message.snapshot?.plain) return false;
      publishSnapshot(tabId, sender.frameId ?? 0, message.snapshot).then(() => sendResponse({ ok: true })).catch(() => sendResponse({ ok: false }));
      return true;
    }
    if (message.type === "COPY_FROM_TAB") {
      if (typeof message.tabId !== "number") {
        sendResponse({ ok: false, error: "No tabId" });
        return false;
      }
      copyFromTab(message.tabId).then(sendResponse).catch(() => sendResponse({ ok: false, error: "Copy failed" }));
      return true;
    }
    return void 0;
  });
  chrome.tabs.onRemoved.addListener((tabId) => {
    chrome.storage.session.remove(snapKey(tabId)).catch(() => {
    });
  });
  refreshActiveBadge();
})();
