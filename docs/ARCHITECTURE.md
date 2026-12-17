# Architecture

High-level design of **LaTeX Copy Selection** (Chrome MV3).

## Goals

- On **Copy**, if the selection contains rendered math with recoverable TeX source, put portable LaTeX on the clipboard for Markdown / notes / Overleaf.
- Stay local: no telemetry, no remote helpers for core logic.
- Stay invisible by default: no on-page buttons; Options for preferences.

## Runtime pieces

```mermaid
flowchart LR
  page[Web page DOM]
  cs[content.js copy window-capture]
  settings[chrome.storage.sync]
  plain[text/plain LaTeX]
  html[text/html LaTeX prose]
  opts[options page]
  sw[service worker]

  settings --> cs
  opts --> settings
  sw --> settings
  page --> cs
  cs --> plain
  cs --> html
```

| Piece | Path | Role |
| --- | --- | --- |
| Content script | `src/content/content.js` → `release/content.js` | `document_start`; allow-copy unlock; form unlock; `copy` on window **capture**; clipboard payloads |
| Lib | `src/lib/**` | Segments, render per target, cleanup, copy session, allow-copy, form-unlock |
| Options | `src/options/*` → `release/options.*` | Copy button, per-site allow copy, Allow Ctrl+C, paste target, Markdown delimiters |
| Service worker | `src/background/sw.js` → `release/sw.js` | Settings migration on install; badge `ON` for allow-copy; per-tab snapshot + selection frame; popup copy routing |
| Package | `scripts/build.js` | esbuild bundles + packs flat `release/`; version from `package.json` |

## Clipboard behavior

Settings: `enabled` (Allow Ctrl+C), `target` (`notion` \| `markdown` \| `office`, default `notion`), `delimiterStyle` (`dollar` \| `parens`, Markdown only), `allowCopyHosts` (hostname list). v1.3 `clipboardMode` migrates once: `latex` → `markdown`, `rich` → `office`.

**Copy Session** ([`src/lib/copy-session.js`](../src/lib/copy-session.js)): one snapshot `{ source, plain, html | null, updatedAt }`.

**Selection-first:** copy **what is selected**, not how it was selected (drag, double-click, keyboard, etc.). Empty selection does not invent a field `.value`.

- **Writers:** `commitSelection` on debounced `selectionchange` and immediately on `mouseup` / `keyup` / `focusout` (field only with a non-empty range). Empty live never clears memory.
- **Readers:**
  - **Ctrl+C** (`getLiveCopyPayload`): live selection only — empty → no intercept.
  - **Popup** `COPY_SELECTION` (`getCopyPayload`): live if any, else durable memory (popup steals focus).
- **Frames:** every frame with a non-empty selection publishes its snapshot; the SW stores it with `sender.frameId` (newest `updatedAt` wins).
- **Popup routing:** popup → SW `COPY_FROM_TAB` → `chrome.tabs.sendMessage(tabId, COPY_SELECTION, { frameId })` to the frame that holds the selection; stored snapshot if that frame does not answer. Never broadcast to all frames (an empty iframe would answer first).

**Form fields** ([`src/lib/form-unlock.js`](../src/lib/form-unlock.js)): always converts disabled text-like `input` / `textarea` to `readonly` (`data-lcs-was-disabled`) so native selection works even when Allow copy is off. Hit-test under the pointer only **focuses** the field so gestures can start — it does not commit `.value`.

**Allow copy on this site** (popup): when the active tab hostname is in `allowCopyHosts`, the content script:

- injects `user-select: text` CSS and capture listeners so the page cannot block selection / context menu;
- if **Allow Ctrl+C** is off, also unlocks `copy`/`cut` in capture for native clipboard.
- does **not** own disabled→readonly (that is always on via form-unlock).

**Allow Ctrl+C** (`enabled`): owns the clipboard in **window capture** (`setData` + `preventDefault` + `stopPropagation`) so sites cannot empty the buffer. Popup **Copy selection** uses session/live payload builders (memory allowed).

| Condition | Behavior |
| --- | --- |
| `enabled === false` | No Ctrl+C intercept (browser default; allow-copy may still unlock clipboard events); popup Copy still rewrites |
| Empty / collapsed selection (and no form-control selection) | No intercept |
### Targets

| Target | `text/plain` | `text/html` |
| --- | --- | --- |
| `notion` | Prose + `$$tex$$` per formula; each image as its absolute URL on its own line | **not set** — verified manually: Notion makes inline equations only from markup-free plain text. Markdown markup splits every equation into its own block; HTML (incl. `notion-text-equation-token`) keeps formulas as text |
| `markdown` | Prose + `$…$` / `$$…$$` or `\(…\)` / `\[…\]`; HTML tables as pipe tables | Escaped prose with the same delimiters; `<img>` and `<table>` kept |
| `office` | Visible formula text (`O`, `Ω`, `f(n)`); tables as pipe tables | Original selection HTML with MathML for Word / LibreOffice |

All targets: soft-lock cleanup, newlines from math chrome collapsed, `\tag` stripped.

## Pipeline

```text
selection → extractSegments (segments.js) → renderSelection(target) (render.js) → writeClipboard
```

1. Clone selection → `DocumentFragment`; `richHtml` kept for `office`.
2. `collectMathHits` (non-overlapping roots):
   - KaTeX (`.katex` / `.math-tex` + `application/x-tex` annotation)
   - MathJax v2/v3 (`script[type^=math/tex]`, `mjx-container`, …)
   - Standalone MathML / Wikipedia `.mwe-math-element` (skip trees inside `[data-xpm-copy-root]`)
   - Generic `[data-math|data-latex|data-tex|data-xpm-latex|data-formula|data-equation]`, `.ltx_Math`
   - Gemini / Google XPM: TeX from `data-xpm-latex`, replace root `[data-xpm-copy-root]`
   - KaTeX `annotation` TeX passes through `normalizeAnnotationTex`: strip zero-width anti-copy chars (U+200B–200D, U+2060, BOM), restore `\,` / `\:` / `\;` when KaTeX stored Unicode thin/medium/thick spaces after `\`, then collapse only ASCII newlines/tabs/runs of ordinary spaces.
3. Each hit becomes one `math` segment `{ tex, visible, display }`; `visible` is the rendered text without `.katex-mathml` / assistive MathML / `annotation`. Prose becomes `text`, `<img>` becomes `image`, `<table>` becomes `table` (rows of cells with nested segments). The MathML twin never enters prose, so nothing is deduplicated afterwards.
4. `renderSelection` maps segments to `{ plain, html | null }` for the target. Markdown/office: tables → pipe table in plain + real `<table>` in HTML (office still prefers original `richHtml`). Notion: tables stay flattened (space-joined cells), unchanged. Markdown/office keep `BLOCK_BREAK` between blocks (blank lines in plain, `<p>` in HTML); `<pre>` is a `code` segment (fenced block / `<pre><code>`, indentation kept). Notion treats `code` as inline prose as before. Inline formatting (`strong/b`, `em/i`, `sub`, `sup`, `u`, `s/del`, `code`) is carried as private-use marker pairs (`FORMAT_MARKS` in `segments.js`) inside text segments; markdown renders them as tags / Markdown emphasis, every other target strips them.

New popular sources: prefer TeX-in-DOM (`data-*` / annotation / script) with a fixture + hit finder. Avoid site-specific `clipboard.write` hooks unless selection extract is impossible.

## Build / test

```bash
npm test          # Vitest + happy-dom fixtures under tests/fixtures/
npm run test:e2e  # real Chrome (Playwright): browser copy vs each target, popup on a page with an iframe
npm run build     # dist/ + release/ (version ← package.json)
```

Load unpacked: **`release/`** folder. Bump `package.json` `version` for each shipped build; root `manifest.json` should stay in sync.

## Repo layout (source of truth)

```text
src/           extension source (ESM)
scripts/       build → dist/ + release/
tests/         unit tests + HTML fixtures
release/       end-user / Store package (generated)
docs/          privacy + publishing + this file
reference/     historical egeok bookmarklet (CDN; not used by extension)
```

## Explicit non-goals

Notion / Google Docs OMML, PDF OCR, Firefox packaging, hover-click single-formula UX, server-side fetch of helpers.
