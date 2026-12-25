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

1. Open any page that renders math with KaTeX, MathJax, Gemini/Google XPM, or TeX-bearing `data-*` attributes.
2. Select text that includes formulas.
3. Copy with the extension popup **Copy selection** button, or **Ctrl+C** / **Cmd+C**.
4. Paste elsewhere — formulas appear as LaTeX delimiters. In web Notion (`notion.so`, `notion.com`, `app.notion.com`) the pasted `$...$` / `$$...$$` become Notion equations. The Notion desktop app is not covered.

If the selection has no recognized math, cleaned selection text is still copied (both popup and Ctrl+C) so sites cannot append attribution tails.

### Options

Click the extension icon for the popup:

- **Copy selection** — copy the current selection (always available; closes popup on success)
- **Allow copy on this site** — unlock selection / right-click on this hostname (like [Allow Copy +](https://chromewebstore.google.com/detail/allow-copy-+/ajhbdcgfhlhhmocddefknjjkejcfpbnj)); also lets you copy values from disabled text/number fields (e.g. Stepik quiz answers). Green `ON` badge when active. Not for Canvas / Google Docs.
- **Allow Ctrl+C** — when on, Ctrl+C / Cmd+C puts the selection on the clipboard the same way as the button; when off, keyboard copy is the browser default
- **Delimiter style** — `$...$` / `$$...$$` (default) or `\(...\)` / `\[...\]`

Copy always writes both `text/plain` and `text/html` (paragraphs, code, tables, inline formatting, LaTeX). There is no Notion / Markdown / Office switch.

## Supported sources (v1)

| Source | What we read |
| --- | --- |
| **KaTeX** | `.katex` / `.katex-display` + MathML `annotation[encoding=application/x-tex]` |
| **MathJax v3** | `mjx-container`, `data-latex` |
| **MathJax v2** | `script[type^=math/tex]` + `.MathJax` / `.MathJax_Display` / preview grouping |
| **MathML / Wikipedia** | `<math alttext>` / TeX annotations, `.mwe-math-element` |
| **LaTeXML / arXiv HTML** | `.ltx_Math`, `data-latex` / `alttext` |
| **Gemini / Google XPM** | `[data-xpm-latex]` inside `[data-xpm-copy-root]` (replaces SVG + MathML chrome) |
| **Generic** | `[data-math]`, `[data-latex]`, `[data-tex]`, `[data-formula]`, `[data-equation]` |

Works on **most sites that keep TeX source in the DOM**. Image-only or fully stripped renderers will not yield LaTeX. New popular TeX-in-DOM hosts: add a fixture + hit rule (no site-specific clipboard hacks).

Extra cleanup: Stepik soft-lock fragments; empty NBSP wrappers; `\tag{…}` / `\tag*{…}` stripped from copied TeX (notes-friendly).

KaTeX annotations sometimes encode thin spaces as `\` + Unicode space; **1.3.3+** restores `\,` / `\:` / `\;` so clipboard TeX matches Stepik source (e.g. `$0\,^\circ \textrm{C}$`). Paste targets that do not implement `\,` may still mis-render — that is a destination-editor issue, not a copy bug.

**1.4.6+:** after paste into web Notion, `$...$` / `$$...$$` in the pasted fragment become native equations. Copy itself stays Markdown.

**1.4.5+:** code keeps line breaks and indentation. A selection inside a code block pastes as bare code (no Markdown fences); text selected in an input/textarea (including hidden ones used by sites' copy buttons) is copied verbatim.

**1.4.4+:** clipboard format is automatic. Copy always keeps HTML structure (paragraphs, code, tables, formatting) plus LaTeX in both clipboard parts. The Notion / Markdown / Office radios are gone.

**1.4.3+:** Markdown copy keeps inline formatting: bold, italic, sub/sup, underline, strike, inline code (`<strong>` etc. in HTML, `**` / `*` / `` ` `` / `~~` in plain).

**1.4.2+:** copy keeps paragraph structure (`<p>` blocks in HTML, blank lines in plain text) and `<pre>` as a code block (` ``` ` in plain, `<pre><code>` in HTML).

**1.4.1+:** strips zero-width anti-copy characters (U+200C and friends) inside KaTeX annotations (e.g. codege.ru splitting `\rightarrow`), and keeps HTML `<table>` structure (pipe table in plain text).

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

Release `manifest.json` version is taken from [`package.json`](package.json) — bump that field for each shipped build.

## Privacy

See **[docs/PRIVACY.md](docs/PRIVACY.md)** for the full policy. Short version:

- No telemetry, analytics, or accounts.
- No remote code fetch for core logic.
- Permissions: `storage` (settings including per-site allow-copy hosts), `activeTab`, `tabs` (hostname + badge for allow-copy).
- Content script runs on pages you visit solely to rewrite **your** copy event when math is selected.

## FAQ

**Why doesn’t Google Docs work?**  
Docs keeps equations in a proprietary format (out of MVP). This extension targets web pages that expose TeX in the DOM (KaTeX/MathJax/data attributes).

**Notion?**  
Copy stays Markdown (`$...$` / `$$...$$`). Paste into **web** Notion, and the extension turns the pasted formulas into Notion equations. The Windows/desktop Notion app cannot be reached by the extension, so formulas stay as source there.

**Nothing changed when I copied.**  
Either the selection had no recognized math, the page doesn’t store TeX source, or **Allow Ctrl+C** is off (popup **Copy selection** still works). For locked pages / disabled answer fields, turn on **Allow copy on this site**.

**LibreOffice / Word pastes raw `$...$` instead of equations.**  
LibreOffice’s normal Ctrl+V often prefers `text/plain`. In **Markdown / LaTeX** mode that plain text *is* `$...$`, so Writer cannot parse native equations. Switch Options → **Clipboard target → Rich / Office** (original HTML, no LaTeX rewrite), or temporarily disable the extension. One Ctrl+V cannot serve both Obsidian-LaTeX and Office-native math when Writer reads plain text first.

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
В веб-Notion после вставки эти формулы становятся уравнениями Notion. Приложение Notion для Windows расширение не видит.  
Установка: Load unpacked папки `release/`.  
Публикация в Chrome Web Store: [docs/CHROME_WEB_STORE.md](docs/CHROME_WEB_STORE.md). Политика конфиденциальности: [docs/PRIVACY.md](docs/PRIVACY.md).  
Google Docs — вне MVP.

## Reference

The old egeok CDN bookmarklet (loads a remote helper) lives in [`reference/`](reference/) for history only — **do not use it** for this extension’s core path.
