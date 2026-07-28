# Privacy Policy — LaTeX Copy Selection

**Last updated:** 2026-07-27

This policy describes how the Chrome extension **LaTeX Copy Selection** handles data.

## Summary

- No accounts, no analytics, no advertising, no telemetry.
- No remote code fetch for core logic.
- No sale or transfer of personal data to third parties.
- The extension only stores a few preference flags and may read page DOM locally when you copy text.

## Data the extension stores

Using Chrome’s `chrome.storage.sync` (synced with your Google account if Chrome Sync is enabled), the extension may store:

| Key | Purpose |
| --- | --- |
| `enabled` | Whether rewriting on copy is on |
| `clipboardMode` | `latex` (Markdown) or `rich` (Office / pass-through) |
| `delimiterStyle` | `$…$` / `$$…$$` or `\(...\)` / `\[…\]` |

These values never leave Chrome’s storage APIs except as Chrome Sync already does for your browser profile. The extension itself does **not** upload them to any developer-operated server.

## Data processed on your device (not uploaded)

When you press Copy and the extension is enabled in **Markdown / LaTeX** mode:

1. A content script on the current page inspects the **DOM of your current selection**.
2. If KaTeX / MathJax / MathML / `data-*` TeX sources are found, it rewrites clipboard payloads **locally**.
3. Clipboard contents stay on your device / OS clipboard. The extension does not send selections to a server.

In **Rich / Office** mode (or when disabled), the extension does not rewrite the clipboard.

## Permissions

| Permission / access | Why |
| --- | --- |
| `storage` | Save the preferences listed above |
| Content scripts on `<all_urls>` | Run only to handle the `copy` event on pages where you browse; no browsing-history collection |

## Third parties

None. No analytics SDKs, no ad networks, no crash reporters operated by the extension author.

## Children

The extension is not directed at children and does not knowingly collect children’s data.

## Changes

If this policy changes materially, the “Last updated” date will be revised. Continued use after an update constitutes acceptance of the revised policy when you install or update the extension.

## Contact

For privacy questions about this extension, open an issue on the project repository or contact the maintainer listed on the Chrome Web Store listing (once published).

## Hosting this policy

Chrome Web Store submissions typically require a **public HTTPS URL** to a privacy policy. You can host this file via GitHub Pages, a personal site, or any static host, then paste that URL into the Developer Dashboard.
