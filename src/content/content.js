import { buildClipboardFromSelection } from '../lib/selection.js';
import { DEFAULT_SETTINGS, loadSettings, watchSettings } from '../lib/settings.js';

/** @type {import('../lib/settings.js').ExtensionSettings} */
let settings = { ...DEFAULT_SETTINGS };

loadSettings().then((s) => {
  settings = s;
});
watchSettings((s) => {
  settings = s;
});

/**
 * @param {ClipboardEvent} e
 */
function onCopy(e) {
  if (!settings.enabled) return;
  // Rich/Office: leave the browser clipboard alone (LibreOffice-friendly).
  if (settings.clipboardMode === 'rich') return;
  if (!e.clipboardData) return;

  let payload;
  try {
    payload = buildClipboardFromSelection({
      style: settings.delimiterStyle,
    });
  } catch {
    return;
  }
  if (!payload) return;

  e.preventDefault();
  e.clipboardData.setData('text/plain', payload.plain);
  e.clipboardData.setData('text/html', payload.html);
}

document.addEventListener('copy', onCopy, true);
