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
  cs[content.js copy window-bubble]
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
| Content script | `src/content/content.js` → `release/content.js` | `document_start`; allow-copy unlock; `copy` on window bubble (last); clipboard payloads |
| Lib | `src/lib/**` | Math extract/rewrite, cleanup, serialize, copy payloads, allow-copy, form-control copy |
| Options | `src/options/*` → `release/options.*` | Copy button, per-site allow copy, Allow Ctrl+C, clipboard mode, delimiters |
| Service worker | `src/background/sw.js` → `release/sw.js` | Defaults on install; badge `ON` when allow-copy active for tab |
| Package | `scripts/build.js` | esbuild bundles + packs flat `release/`; version from `package.json` |

## Clipboard behavior

Settings: `enabled` (Allow Ctrl+C), `clipboardMode` (`latex` \| `rich`), `delimiterStyle` (`dollar` \| `parens`), `allowCopyHosts` (hostname list).

**Allow copy on this site** (popup): when the active tab hostname is in `allowCopyHosts`, the content script:

- injects `user-select: text` CSS and capture listeners so the page cannot block selection / context menu (parity with “Allow Copy +”);
- converts disabled text-like `input` / `textarea` to `readonly` (marked `data-lcs-was-disabled`) so quiz answer values can be selected and copied; restores on turn-off;
- if **Allow Ctrl+C** is off, also `stopPropagation` on `copy`/`cut` in capture so the page cannot empty the clipboard.

Badge shows `ON` (green). Does not unlock Canvas/Google Docs.

**Allow Ctrl+C** (`enabled`): when on, the content script **owns** the clipboard (`setData` then `preventDefault`) on the **window bubble** phase so sites cannot leave an empty buffer or append attribution tails. Handles:

- page selection (math → LaTeX / rich HTML);
- form-control selection via `input.selectionStart/End` (not `window.getSelection()`);
- prose-only and last-resort fallbacks so HTML failures never wipe plain text.

The popup **Copy selection** button always builds the same payloads, even when this flag is off.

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
   - Standalone MathML / Wikipedia `.mwe-math-element`
   - Generic `[data-math|data-latex|data-tex]`, `.ltx_Math`
3. For plain path: replace roots with delimiter-wrapped TeX; serialize + cleanup.
4. For HTML path: rewrite math in place; keep media; cleanup soft-lock only in non-math text nodes.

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
