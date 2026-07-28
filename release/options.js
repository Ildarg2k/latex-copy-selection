(() => {
  // src/lib/settings.js
  var DEFAULT_SETTINGS = {
    enabled: true,
    delimiterStyle: "dollar",
    clipboardMode: "latex"
  };
  function normalizeClipboardMode(value) {
    return value === "rich" ? "rich" : "latex";
  }
  async function loadSettings() {
    try {
      const raw = await chrome.storage.sync.get(DEFAULT_SETTINGS);
      return {
        enabled: raw.enabled !== false,
        delimiterStyle: raw.delimiterStyle === "parens" ? "parens" : "dollar",
        clipboardMode: normalizeClipboardMode(raw.clipboardMode)
      };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }
  async function saveSettings(patch) {
    await chrome.storage.sync.set(patch);
  }

  // src/options/options.js
  var enabledEl = (
    /** @type {HTMLInputElement} */
    document.getElementById("enabled")
  );
  var statusEl = (
    /** @type {HTMLElement} */
    document.getElementById("status")
  );
  function showSaved() {
    statusEl.hidden = false;
    clearTimeout(showSaved._t);
    showSaved._t = setTimeout(() => {
      statusEl.hidden = true;
    }, 1200);
  }
  function checkRadio(name, value) {
    const radio = (
      /** @type {HTMLInputElement | null} */
      document.querySelector(`input[name="${name}"][value="${value}"]`)
    );
    if (radio) radio.checked = true;
  }
  async function hydrate() {
    const s = await loadSettings();
    enabledEl.checked = s.enabled;
    checkRadio("clipboardMode", s.clipboardMode);
    checkRadio("delimiterStyle", s.delimiterStyle);
  }
  enabledEl.addEventListener("change", async () => {
    await saveSettings({ enabled: enabledEl.checked });
    showSaved();
  });
  for (const radio of document.querySelectorAll('input[name="clipboardMode"]')) {
    radio.addEventListener("change", async (e) => {
      const t = (
        /** @type {HTMLInputElement} */
        e.target
      );
      if (!t.checked) return;
      await saveSettings({
        clipboardMode: t.value === "rich" ? "rich" : "latex"
      });
      showSaved();
    });
  }
  for (const radio of document.querySelectorAll('input[name="delimiterStyle"]')) {
    radio.addEventListener("change", async (e) => {
      const t = (
        /** @type {HTMLInputElement} */
        e.target
      );
      if (!t.checked) return;
      await saveSettings({
        delimiterStyle: t.value === "parens" ? "parens" : "dollar"
      });
      showSaved();
    });
  }
  hydrate().catch(() => {
    enabledEl.checked = DEFAULT_SETTINGS.enabled;
    checkRadio("clipboardMode", DEFAULT_SETTINGS.clipboardMode);
    checkRadio("delimiterStyle", DEFAULT_SETTINGS.delimiterStyle);
  });
})();
