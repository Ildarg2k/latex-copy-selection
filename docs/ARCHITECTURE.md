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
  cs[content.js copy capture]
  settings[chrome.storage.sync]
  plain[text/plain LaTeX]
  html[text/html rich original]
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
| Content script | `src/content/content.js` → `release/content.js` | `copy` listener (capture); gate on settings; set clipboard |
| Lib extract | `src/lib/**` | Detect math, rewrite, cleanup, serialize |
| Options | `src/options/*` → `release/options.*` | Enable, clipboard mode, delimiters |
| Service worker | `src/background/sw.js` → `release/sw.js` | Defaults on install; open Options on icon click |
| Package | `scripts/build.js` | esbuild bundles + packs flat `release/` |

## Clipboard behavior

Settings: `enabled`, `clipboardMode` (`latex` \| `rich`), `delimiterStyle` (`dollar` \| `parens`).

| Condition | Behavior |
| --- | --- |
| `enabled === false` | No intercept |
| `clipboardMode === 'rich'` | No intercept (browser default — LibreOffice-friendly) |
| `clipboardMode === 'latex'` and selection has math | `preventDefault`; set dual clipboard |
| Selection has no recognized math | No intercept |

### Dual formats (`latex` mode)

| Format | Content |
| --- | --- |
| `text/plain` | Prose + `$…$` / `$$…$$` (or paren delimiters); Stepik soft-lock cleanup; `\tag` stripped |
| `text/html` | Original selection markup (KaTeX/MathML intact) for apps that prefer HTML |

Why both: Obsidian-like apps prefer plain LaTeX; some Office apps prefer HTML. LibreOffice often still prefers plain on Ctrl+V — use **Rich / Office** mode for that destination.

## Extraction pipeline

1. Clone selection → `DocumentFragment`.
2. `collectMathHits` (non-overlapping roots):
   - KaTeX (`.katex` + `application/x-tex` annotation)
   - MathJax v2/v3 (`script[type^=math/tex]`, `mjx-container`, …)
   - Standalone MathML / Wikipedia `.mwe-math-element`
   - Generic `[data-math|data-latex|data-tex]`, `.ltx_Math`
3. For plain path: replace roots with delimiter-wrapped TeX; serialize + cleanup.
4. For HTML path: keep structure; cleanup soft-lock only in non-math text nodes.

## Build / test

```bash
npm test          # Vitest + happy-dom fixtures under tests/fixtures/
npm run build     # dist/ + release/
```

Load unpacked: **`release/`** folder.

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
