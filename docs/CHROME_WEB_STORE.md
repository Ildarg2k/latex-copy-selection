# Publishing to the Chrome Web Store

This document describes how to publish **LaTeX Copy Selection**. It is documentation only — no automated Store upload is included in the repo yet.

Official guide: [Publish in the Chrome Web Store](https://developer.chrome.com/docs/webstore/publish)

## Prerequisites

1. Google account with **2-Step Verification** enabled.
2. One-time **Chrome Web Store developer registration** (~USD $5) via the [Developer Dashboard](https://chrome.google.com/webstore/devconsole).
3. Accept the [Developer Program Policies](https://developer.chrome.com/docs/webstore/program-policies/) and agreement.
4. A built, tested package from this repo (`release/` after `npm run build`).

## What to upload

Upload a **ZIP whose root contains `manifest.json`** (do not nest an extra parent folder).

Package contents should match [`release/`](../release/):

```text
manifest.json
content.js
sw.js
options.html
options.js
options.css
LICENSE
INSTALL.txt
icons/icon16.png
icons/icon32.png
icons/icon48.png
icons/icon128.png
```

### Build + zip (manual)

```bash
npm install
npm test
npm run build
```

Then zip the **contents** of `release/` (PowerShell example):

```powershell
Compress-Archive -Path .\release\* -DestinationPath ".\latex-copy-selection-$version-store.zip"
```

(Replace `$version` with the current `package.json` version, e.g. `1.3.4`.)

Before submitting, Load unpacked `release/` once more and smoke-test copy on a KaTeX page.

### Version bumps

Before each Store update, increment `"version"` in [`package.json`](../package.json) (and keep root [`manifest.json`](../manifest.json) in sync). Then run `npm run build` — [`scripts/build.js`](../scripts/build.js) copies that version into `release/manifest.json`. Ship the ZIP from `release/`.

## Developer Dashboard steps

1. Open [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).
2. **New item** → upload the ZIP.
3. Fill the store listing (see draft copy below).
4. Complete **Privacy practices** (see below).
5. Justify permissions / host access.
6. Choose distribution: **Public**, **Unlisted**, or **Private**.
7. **Submit for review**.

First review often takes several business days; updates are usually faster.

## Store listing — draft copy

### Name

`LaTeX Copy Selection`

### Short description (≤ 132 characters)

```text
Copy web math as portable LaTeX. Select text with KaTeX/MathJax → Ctrl+C → paste $...$ into Obsidian or Overleaf.
```

### Detailed description (draft)

```text
LaTeX Copy Selection rewrites your current text selection on Copy so rendered math becomes portable LaTeX in the clipboard.

How to use
1. Select a paragraph that includes formulas (KaTeX, MathJax, MathML, Gemini XPM, or data-latex attributes).
2. Press Ctrl+C / Cmd+C.
3. Paste into Obsidian, Markdown, Overleaf, Telegram, or similar.

Clipboard targets (Options)
• Markdown / LaTeX (default): text/plain uses $...$ and $$...$$ (or \(...\) / \[...\]).
• Rich / Office: do not rewrite — same as normal Chrome copy (better for LibreOffice Writer).

Supported sources
• KaTeX (.katex + application/x-tex annotations)
• MathJax v2/v3
• Wikipedia-style MathML (alttext / annotations)
• LaTeXML / arXiv HTML (.ltx_Math, data-latex)
• Gemini / Google XPM (data-xpm-latex)
• Generic data-math / data-latex / data-tex / data-formula / data-equation

Privacy
• No telemetry, no accounts, no remote code for core logic.
• Only chrome.storage for your preferences.
• Content scripts run only to handle your Copy event when math is detected.

Not supported (by design)
• Notion / Google Docs equation objects
• PDF-only formulas / OCR
• Hover-click single-formula gadgets
```

### Category / language

- Category: **Productivity** (or Developer Tools)
- Language: **English** (optional Russian notes in detailed description)

### Visual assets checklist

| Asset | Requirement |
| --- | --- |
| Icon 128×128 | Required (repo has `icons/icon128.png`; replace placeholder before launch if desired) |
| Screenshots | At least one; prefer 1280×800 or 640×400 |
| Suggested shots | (1) select math on a page, (2) Options page, (3) paste into Obsidian showing `$...$` |

### Privacy policy URL

Host [`PRIVACY.md`](PRIVACY.md) over HTTPS (GitHub Pages, etc.) and paste the public URL into the dashboard.

Dashboard privacy answers (honest defaults for this extension):

- Single purpose: rewrite clipboard on copy when selection contains math renderers’ TeX source.
- Does not sell data; does not use data for purposes unrelated to the extension’s functionality.
- Not used to determine creditworthiness, etc.
- User data: only preference flags via `storage` (see privacy policy).
- Remote code: **No**.

### Permission justifications (paste into dashboard fields)

**`storage`**  
Saves user preferences: enable/disable, clipboard mode (LaTeX vs rich), delimiter style. No other data.

**Content script / broad host access (`<all_urls>`)**  
Required so Copy works on arbitrary academic sites (Wikipedia, arXiv HTML, course platforms, blogs). The script only listens for the `copy` event, inspects the current selection’s DOM for known math markup, and optionally rewrites clipboard data. It does not scrape pages in the background or send page content to a server.

## Policy fit for this project

Already aligned:

- Manifest V3 + service worker
- No remote code execution for core logic
- Minimal permission surface (`storage` only in `permissions`)
- Clear single purpose

Review risk to watch:

- Broad content-script match pattern — keep the justification above accurate and unchanged in behavior.
- Placeholder icons/screenshots — replace before expecting a polished listing.

## After approval

- Share the Store URL in [`README.md`](../README.md).
- For updates: bump version → `npm test` → `npm run build` → new ZIP → Upload new package → Submit.

## Out of scope (for now)

- Firefox Add-ons listing
- Automated CI publish to the Store
- Paid listing promotions
