# LaTeX Copy Selection

Chrome **Manifest V3** extension that rewrites the **current text selection** on copy so KaTeX / MathJax / TeX-like markup becomes portable LaTeX in the clipboard.

**Select a paragraph → Copy (toolbar button or Ctrl+C) → paste** into Obsidian, Markdown, Overleaf, or similar — prose plus `$inline$` / `$$display$$` (or `\(...\)` / `\[...\]`).

This is **not** a hover-and-click single-formula tool.

## Install (Load unpacked)

**End users:** use the ready-made [`release/`](release/) folder (after `npm run build`, or from a release zip).

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. **Load unpacked** → select the **`release`** folder (the one with `manifest.json` + `INSTALL.txt`)

**From source:**

```bash
npm install
npm run build   # writes dist/ and packs release/
```

## Usage

1. Open any page that renders math with KaTeX, MathJax, or `data-latex` / `data-tex` / `data-math` attributes.
2. Select text that includes formulas.
3. Copy with the extension popup **Copy selection** button, or **Ctrl+C** / **Cmd+C**.
4. Paste elsewhere — formulas appear as LaTeX delimiters.

If the selection has no recognized math, plain text is copied (popup) / the browser’s normal copy is left unchanged (Ctrl+C).

### Options

Click the extension icon for the popup:

- **Copy selection** — copy the current page selection to the clipboard (mouse-friendly)
- **Enable extension** — global on/off
- **Clipboard target**
  - **Markdown / LaTeX** (default) — rewrite copy to `$...$` for Obsidian / Overleaf
  - **Rich / Office** — do not rewrite; same as Chrome copy (LibreOffice / Word-like)
- **Delimiter style** — `$...$` / `$$...$$` (default) or `\(...\)` / `\[...\]`

## Supported sources (v1)

| Source | What we read |
| --- | --- |
| **KaTeX** | `.katex` / `.katex-display` + MathML `annotation[encoding=application/x-tex]` |
| **MathJax v3** | `mjx-container`, `data-latex` |
| **MathJax v2** | `script[type^=math/tex]` + `.MathJax` / `.MathJax_Display` / preview grouping |
| **MathML / Wikipedia** | `<math alttext>` / TeX annotations, `.mwe-math-element` |
| **LaTeXML / arXiv HTML** | `.ltx_Math`, `data-latex` / `alttext` |
| **Generic** | `[data-math]`, `[data-latex]`, `[data-tex]` |

Works on **most sites that keep TeX source in the DOM**. Image-only or fully stripped renderers will not yield LaTeX.

Extra cleanup: Stepik soft-lock fragments; empty NBSP wrappers; `\tag{…}` / `\tag*{…}` stripped from copied TeX (notes-friendly).

## Docs

| Doc | Contents |
| --- | --- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the extension works (clipboard, extractors, build) |
| [docs/PRIVACY.md](docs/PRIVACY.md) | Privacy policy text (host this URL for the Chrome Web Store) |
| [docs/CHROME_WEB_STORE.md](docs/CHROME_WEB_STORE.md) | How to publish: ZIP, listing draft, privacy answers, justifications |

## Development

```bash
npm test          # unit tests on HTML fixtures
npm run build     # bundle → dist/ and pack release/
```

## Privacy

See **[docs/PRIVACY.md](docs/PRIVACY.md)** for the full policy. Short version:

- No telemetry, analytics, or accounts.
- No remote code fetch for core logic.
- Only permission: `storage` (sync settings: enabled, clipboard mode, delimiter style).
- Content script runs on pages you visit solely to rewrite **your** copy event when math is selected.

## FAQ

**Why doesn’t Notion / Google Docs work?**  
Those editors keep equations in proprietary formats (out of MVP). This extension targets web pages that expose TeX in the DOM (KaTeX/MathJax/data attributes).

**Nothing changed when I copied.**  
Either the selection had no recognized math, the page doesn’t store TeX source, or the extension is disabled in Options.

**LibreOffice / Word pastes raw `$...$` instead of equations.**  
LibreOffice’s normal Ctrl+V often prefers `text/plain`. In **Markdown / LaTeX** mode that plain text *is* `$...$`, so Writer cannot parse native equations. Switch Options → **Clipboard target → Rich / Office** (browser copy, no rewrite), or temporarily disable the extension. One Ctrl+V cannot serve both Obsidian-LaTeX and Office-native math when Writer reads plain text first.

**Telegram?**  
Copy from a math webpage in Chrome (**Markdown / LaTeX** mode) → paste into Telegram Desktop / mobile. The clipboard already has `$...$` / `$$...$$`, which modern Telegram rich/math editors can render. No Telegram-specific code. Caveats: client must support math in that chat; exotic TeX may not render; copying *from* Telegram Desktop is outside the extension (native app).

**Firefox?**  
Not packaged for Firefox in this MVP (Chrome MV3 first).

**How do I publish to the Chrome Web Store?**  
See [docs/CHROME_WEB_STORE.md](docs/CHROME_WEB_STORE.md). Host [docs/PRIVACY.md](docs/PRIVACY.md) at a public HTTPS URL for the listing.

## License

MIT — see [LICENSE](LICENSE).

---

### RU (кратко)

Выделите текст с формулами → **Ctrl+C** → вставьте в Obsidian / Markdown / Overleaf. Формулы станут `$...$` / `$$...$$`.  
Для LibreOffice: в Options выберите **Rich / Office** (или выключите расширение).  
Установка: Load unpacked папки `release/`.  
Публикация в Chrome Web Store: [docs/CHROME_WEB_STORE.md](docs/CHROME_WEB_STORE.md). Политика конфиденциальности: [docs/PRIVACY.md](docs/PRIVACY.md).  
Notion / Docs — вне MVP.

## Reference

The old egeok CDN bookmarklet (loads a remote helper) lives in [`reference/`](reference/) for history only — **do not use it** for this extension’s core path.
