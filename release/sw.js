(() => {
  // src/lib/settings.js
  var DEFAULT_SETTINGS = {
    enabled: true,
    delimiterStyle: "dollar",
    clipboardMode: "latex"
  };

  // src/background/sw.js
  chrome.runtime.onInstalled.addListener(() => {
    chrome.storage.sync.get(DEFAULT_SETTINGS).then((current) => {
      chrome.storage.sync.set({
        enabled: current.enabled ?? DEFAULT_SETTINGS.enabled,
        delimiterStyle: current.delimiterStyle ?? DEFAULT_SETTINGS.delimiterStyle,
        clipboardMode: current.clipboardMode ?? DEFAULT_SETTINGS.clipboardMode
      });
    });
  });
  chrome.action.onClicked.addListener(() => {
    chrome.runtime.openOptionsPage();
  });
})();
