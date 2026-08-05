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
| Lib | `src/lib/**` | Math extract/rewrite, cleanup, serialize, copy session, allow-copy, form-unlock |
| Options | `src/options/*` → `release/options.*` | Copy button, per-site allow copy, Allow Ctrl+C, clipboard mode, delimiters |
| Service worker | `src/background/sw.js` → `release/sw.js` | Defaults on install; badge `ON` when allow-copy active for tab; session copy snapshot |
| Package | `scripts/build.js` | esbuild bundles + packs flat `release/`; version from `package.json` |

## Clipboard behavior

Settings: `enabled` (Allow Ctrl+C), `clipboardMode` (`latex` \| `rich`), `delimiterStyle` (`dollar` \| `parens`), `allowCopyHosts` (hostname list).

**Copy Session** ([`src/lib/copy-session.js`](../src/lib/copy-session.js)): one snapshot `{ source, plain, html, updatedAt }`.

**Selection-first:** copy **what is selected**, not how it was selected (drag, double-click, keyboard, etc.). Empty selection does not invent a field `.value`.

- **Writers:** `commitSelection` on debounced `selectionchange` and immediately on `mouseup` / `keyup` / `focusout` (field only with a non-empty range). Empty live never clears memory.
- **Readers:**
  - **Ctrl+C** (`getLiveCopyPayload`): live selection only — empty → no intercept.
  - **Popup** `COPY_SELECTION` (`getCopyPayload`): live if any, else durable memory (popup steals focus).
- Content publishes snapshots to `chrome.storage.session` **from the top frame only**; the popup merges tab message + session snapshot.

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
| `clipboardMode === 'latex'` | Dual clipboard from selection (math → LaTeX delimiters; prose-only → cleaned plain; images kept in HTML) |
| `clipboardMode === 'rich'` | Plain + original selection HTML **without** LaTeX rewrite (no site injection) |

### Dual formats (`latex` mode)

| Format | Content |
| --- | --- |
| `text/plain` | Prose + `$…$` / `$$…$$` (or paren delimiters); soft-lock cleanup; newlines from math chrome collapsed; `\tag` stripped |
| `text/html` | Math rewritten to `$…$` text; structural tags / `<img>` kept; soft-lock cleaned in non-math text |

Why both MIME types carry LaTeX-oriented text: many rich editors prefer HTML over plain; shipping raw KaTeX chrome as HTML breaks layout. For LibreOffice native equations use **Rich / Office**.

## Extraction pipeline

1. Clone selection → `DocumentFragment`.
2. `collectMathHits` (non-overlapping roots):
   - KaTeX (`.katex` / `.math-tex` + `application/x-tex` annotation)
   - MathJax v2/v3 (`script[type^=math/tex]`, `mjx-container`, …)
   - Standalone MathML / Wikipedia `.mwe-math-element` (skip trees inside `[data-xpm-copy-root]`)
   - Generic `[data-math|data-latex|data-tex|data-xpm-latex|data-formula|data-equation]`, `.ltx_Math`
   - Gemini / Google XPM: TeX from `data-xpm-latex`, replace root `[data-xpm-copy-root]`
3. For plain path: replace roots with delimiter-wrapped TeX; serialize + cleanup.
   - KaTeX `annotation` TeX passes through `normalizeAnnotationTex`: restore `\,` / `\:` / `\;` when KaTeX stored Unicode thin/medium/thick spaces after `\`, then collapse only ASCII newlines/tabs/runs of ordinary spaces.
4. For HTML path: rewrite math in place; keep media; cleanup soft-lock only in non-math text nodes.

New popular sources: prefer TeX-in-DOM (`data-*` / annotation / script) with a fixture + hit finder. Avoid site-specific `clipboard.write` hooks unless selection extract is impossible.

## Build / test

```bash
npm test          # Vitest + happy-dom fixtures under tests/fixtures/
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
