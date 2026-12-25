(() => {
  // src/lib/form-unlock.js
  var WAS_DISABLED_ATTR = "data-lcs-was-disabled";
  var COPYABLE_INPUT_TYPES = /* @__PURE__ */ new Set([
    "",
    "text",
    "search",
    "number",
    "email",
    "url",
    "tel",
    "password"
  ]);
  var observer = null;
  var active = false;
  function isCopyableTextControl(el) {
    if (el instanceof HTMLTextAreaElement) return true;
    if (!(el instanceof HTMLInputElement)) return false;
    const t = String(el.getAttribute("type") ?? el.type ?? "text").toLowerCase();
    return COPYABLE_INPUT_TYPES.has(t);
  }
  function unlockDisabledTextControl(el) {
    if (!isCopyableTextControl(el)) return;
    const control = (
      /** @type {HTMLInputElement | HTMLTextAreaElement} */
      el
    );
    if (!(control.disabled || control.hasAttribute("disabled"))) return;
    control.removeAttribute("disabled");
    control.disabled = false;
    control.setAttribute("readonly", "");
    control.readOnly = true;
    control.setAttribute(WAS_DISABLED_ATTR, "1");
  }
  function unlockDisabledTextControlsIn(root) {
    if (root instanceof Element && isCopyableTextControl(root)) {
      unlockDisabledTextControl(root);
    }
    const scope = (
      /** @type {ParentNode} */
      root
    );
    if (typeof scope.querySelectorAll !== "function") return;
    for (const el of scope.querySelectorAll("input, textarea")) {
      unlockDisabledTextControl(el);
    }
  }
  function startObserver() {
    if (observer || typeof document === "undefined" || !document.documentElement) {
      return;
    }
    observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === "attributes" && m.target instanceof Element) {
          if (m.attributeName === "disabled") {
            unlockDisabledTextControl(m.target);
          }
          continue;
        }
        for (const node of m.addedNodes) {
          if (!(node instanceof Element)) continue;
          unlockDisabledTextControlsIn(node);
        }
      }
    });
    observer.observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["disabled"]
    });
  }
  function startFormFieldUnlock() {
    if (typeof document === "undefined") return;
    if (active) {
      unlockDisabledTextControlsIn(document);
      return;
    }
    active = true;
    unlockDisabledTextControlsIn(document);
    startObserver();
  }

  // src/lib/allow-copy.js
  var STYLE_ID = "lcs-allow-copy-style";
  var HANDLER_EVENTS = (
    /** @type {const} */
    [
      "selectstart",
      "contextmenu",
      "dragstart"
    ]
  );
  var CLIPBOARD_EVENTS = (
    /** @type {const} */
    ["copy", "cut"]
  );
  var INLINE_PROPS = ["oncontextmenu", "onselectstart", "oncopy", "oncut", "ondragstart"];
  var STYLE_CSS = `
html, body, *, *::before, *::after {
  -webkit-user-select: text !important;
  user-select: text !important;
}
[unselectable] {
  -webkit-user-select: text !important;
  user-select: text !important;
}
`.trim();
  var active2 = false;
  var unlockClipboard = false;
  var observer2 = null;
  function unlockHandler(e) {
    e.stopPropagation();
  }
  function clearInlineHandlers(node) {
    for (const prop of INLINE_PROPS) {
      if (node instanceof Element && node.hasAttribute(prop)) {
        node.removeAttribute(prop);
      }
      try {
        node[prop] = null;
      } catch {
      }
    }
  }
  function clearRootHandlers() {
    clearInlineHandlers(document);
    if (document.documentElement) clearInlineHandlers(document.documentElement);
    if (document.body) clearInlineHandlers(document.body);
  }
  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = STYLE_CSS;
    const parent = document.documentElement || document.head || document.body;
    if (parent) parent.appendChild(style);
  }
  function removeStyle() {
    document.getElementById(STYLE_ID)?.remove();
  }
  function addSelectionListeners() {
    for (const type of HANDLER_EVENTS) {
      document.addEventListener(type, unlockHandler, true);
      window.addEventListener(type, unlockHandler, true);
    }
  }
  function removeSelectionListeners() {
    for (const type of HANDLER_EVENTS) {
      document.removeEventListener(type, unlockHandler, true);
      window.removeEventListener(type, unlockHandler, true);
    }
  }
  function addClipboardListeners() {
    for (const type of CLIPBOARD_EVENTS) {
      document.addEventListener(type, unlockHandler, true);
      window.addEventListener(type, unlockHandler, true);
    }
  }
  function removeClipboardListeners() {
    for (const type of CLIPBOARD_EVENTS) {
      document.removeEventListener(type, unlockHandler, true);
      window.removeEventListener(type, unlockHandler, true);
    }
  }
  function syncClipboardUnlock(want) {
    if (want === unlockClipboard) return;
    if (unlockClipboard) removeClipboardListeners();
    unlockClipboard = want;
    if (unlockClipboard) addClipboardListeners();
  }
  function startObserver2() {
    if (observer2 || !document.documentElement) return;
    observer2 = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === "attributes" && m.target instanceof Element) {
          clearInlineHandlers(m.target);
          continue;
        }
        for (const node of m.addedNodes) {
          if (!(node instanceof Element)) continue;
          clearInlineHandlers(node);
          for (const el of node.querySelectorAll("*")) {
            for (const prop of INLINE_PROPS) {
              if (el.hasAttribute(prop)) {
                clearInlineHandlers(el);
                break;
              }
            }
          }
        }
      }
    });
    observer2.observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: [...INLINE_PROPS]
    });
  }
  function stopObserver() {
    observer2?.disconnect();
    observer2 = null;
  }
  function setAllowCopyActive(on, { unlockClipboard: wantClip = false } = {}) {
    if (on) {
      if (active2) {
        clearRootHandlers();
        syncClipboardUnlock(wantClip);
        return;
      }
      active2 = true;
      injectStyle();
      clearRootHandlers();
      addSelectionListeners();
      syncClipboardUnlock(wantClip);
      startObserver2();
      return;
    }
    if (!active2) return;
    active2 = false;
    removeSelectionListeners();
    syncClipboardUnlock(false);
    stopObserver();
    removeStyle();
  }

  // src/lib/invisible.js
  var INVISIBLE_CHARS_RE = /[\u200b\u200c\u200d\u2060\ufeff]/g;
  function stripInvisibleChars(text) {
    return String(text ?? "").replace(INVISIBLE_CHARS_RE, "");
  }

  // src/lib/cleanup.js
  function cleanupText(text) {
    let t = cleanupSoftLockAndZwsp(String(text ?? ""));
    t = t.replace(/\u00a0/g, " ");
    t = t.replace(/[\t\r\n]+/g, " ");
    t = t.replace(/[ \t]{2,}/g, " ");
    return t.trim();
  }
  function plainTextToClipboardHtml(plain) {
    return escapeHtml(plain).replace(/\n+/g, "<br>");
  }
  function escapeHtml(text) {
    return String(text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  function cleanupSoftLockAndZwsp(text) {
    let t = stripInvisibleChars(text);
    t = t.replace(
      /откройте[\s\u00a0]*https?:\/\/(?:www\.)?stepik\.org\/lesson\S*/gi,
      ""
    );
    t = t.replace(
      /откройтеhttps?:\/\/(?:www\.)?stepik\.org\/lesson\S*/gi,
      ""
    );
    t = t.replace(/https?:\/\/(?:www\.)?stepik\.org\/lesson\S*/gi, (url, offset, whole) => {
      const before = whole.slice(Math.max(0, offset - 20), offset);
      if (/откройте\s*$/i.test(before)) return "";
      return url;
    });
    return t;
  }
  function cleanupTextNodesInPlace(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let n = walker.nextNode();
    while (n) {
      nodes.push(
        /** @type {Text} */
        n
      );
      n = walker.nextNode();
    }
    for (const textNode of nodes) {
      const parent = textNode.parentElement;
      if (parent?.closest?.(
        ".katex, .katex-display, mjx-container, .MathJax, .MathJax_Display, math, annotation"
      )) {
        continue;
      }
      const next = cleanupSoftLockAndZwsp(textNode.nodeValue || "");
      if (next !== textNode.nodeValue) {
        textNode.nodeValue = next;
      }
    }
  }

  // src/lib/sources/katex.js
  function normalizeAnnotationTex(raw) {
    let t = stripInvisibleChars(raw);
    t = t.replace(/\\\u2009/g, "\\,");
    t = t.replace(/\\\u200a/gi, "\\:");
    t = t.replace(/\\\u205f/g, "\\;");
    t = t.replace(/[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/g, " ");
    t = t.replace(/\(\u2009(?=[\^\\])/g, "(\\,");
    t = t.replace(/[\t\r\n]+/g, " ");
    t = t.replace(/ {2,}/g, " ");
    return t.trim();
  }
  function texFromAnnotation(root) {
    const annotations = root.querySelectorAll?.("annotation") ?? [];
    for (const ann of annotations) {
      const enc = (ann.getAttribute("encoding") || "").trim().toLowerCase();
      if (enc === "application/x-tex" || enc === "application/x-latex" || enc === "text/x-tex") {
        const tex = normalizeAnnotationTex(ann.textContent || "");
        if (tex) return tex;
      }
    }
    return null;
  }
  function isOutermostMatch(el, selector) {
    const parent = el.parentElement?.closest(selector);
    return !parent || parent === el;
  }
  function katexReplaceRoot(katexEl) {
    const mathTex = katexEl.closest(".math-tex");
    if (mathTex) return mathTex;
    const display = katexEl.closest(".katex-display");
    return display || katexEl;
  }
  function findKatexHits(scope) {
    const hits = [];
    const nodes = scope.querySelectorAll?.(".katex") ?? [];
    for (const el of nodes) {
      if (!(el instanceof Element)) continue;
      if (!isOutermostMatch(el, ".katex")) continue;
      const tex = texFromAnnotation(el);
      if (!tex) continue;
      const root = katexReplaceRoot(el);
      const display = !!(root.classList?.contains("katex-display") || el.closest(".katex-display"));
      hits.push({ tex, display, root });
    }
    return hits;
  }

  // src/lib/sources/mathjax.js
  function texFromDataAttrs(el) {
    for (const name of ["data-latex", "data-tex", "data-math"]) {
      const v = el.getAttribute?.(name);
      if (v && v.trim()) return v.trim();
    }
    return null;
  }
  function isDisplayMathJax(el) {
    if (el.getAttribute("display") === "true") return true;
    if (el.classList?.contains("MathJax_Display")) return true;
    if (el.tagName?.toLowerCase() === "mjx-container" && el.getAttribute("display") === "true") {
      return true;
    }
    const type = el.getAttribute("type") || "";
    if (/mode\s*=\s*display/i.test(type)) return true;
    return false;
  }
  function isMathJaxChrome(el) {
    if (!(el instanceof Element)) return false;
    if (el.matches?.("mjx-container, .MathJax_Preview, .MathJax_Display, .MathJax_SVG, .MathJax_CHTML")) {
      return true;
    }
    return !!el.classList?.contains("MathJax");
  }
  function groupMathJaxV2Root(script) {
    const nodes = [];
    let el = script.previousElementSibling;
    while (el && isMathJaxChrome(el)) {
      nodes.unshift(el);
      if (el.classList.contains("MathJax_Display")) break;
      el = el.previousElementSibling;
    }
    nodes.push(script);
    if (nodes.length === 1) return script;
    const wrap = document.createElement("span");
    wrap.setAttribute("data-lcs-mjax-group", "1");
    nodes[0].before(wrap);
    for (const n of nodes) wrap.appendChild(n);
    return wrap;
  }
  function findMathJaxHits(scope) {
    const hits = [];
    const seen = /* @__PURE__ */ new Set();
    const claimedScripts = /* @__PURE__ */ new Set();
    const scripts = scope.querySelectorAll?.('script[type^="math/tex"]') ?? [];
    for (const script of scripts) {
      if (!(script instanceof Element)) continue;
      const tex = (script.textContent || "").trim();
      if (!tex) continue;
      const root = groupMathJaxV2Root(script);
      claimedScripts.add(script);
      seen.add(root);
      hits.push({
        tex,
        display: isDisplayMathJax(script),
        root
      });
    }
    const containers = scope.querySelectorAll?.(
      "mjx-container, .MathJax, .MathJax_Display, .MathJax_SVG, .MathJax_CHTML"
    ) ?? [];
    for (const el of containers) {
      if (!(el instanceof Element)) continue;
      if (el.classList.contains("MathJax_Preview")) continue;
      if (seen.has(el)) continue;
      if (el.closest('[data-lcs-mjax-group="1"]')) continue;
      if (el.closest("mjx-container") && el.tagName.toLowerCase() !== "mjx-container") {
        continue;
      }
      const outerMj = el.parentElement?.closest(
        "mjx-container, .MathJax, .MathJax_Display, .MathJax_SVG, .MathJax_CHTML"
      );
      if (outerMj && outerMj !== el) continue;
      let tex = texFromDataAttrs(el) || texFromAnnotation(el);
      if (!tex) {
        const script = el.previousElementSibling?.matches?.('script[type^="math/tex"]') ? el.previousElementSibling : null;
        if (script && !claimedScripts.has(script)) {
          tex = (script.textContent || "").trim();
        }
      }
      if (!tex) continue;
      seen.add(el);
      hits.push({
        tex,
        display: isDisplayMathJax(el),
        root: el
      });
    }
    return hits;
  }

  // src/lib/sources/mathml.js
  function findMathmlHits(scope) {
    const hits = [];
    const nodes = scope.querySelectorAll?.("math") ?? [];
    for (const math of nodes) {
      if (!(math instanceof Element)) continue;
      if (math.closest(
        '.katex, .katex-display, mjx-container, .MathJax, .MathJax_Display, [data-lcs-mjax-group="1"], [data-xpm-copy-root]'
      )) {
        continue;
      }
      if (!isOutermostMatch(math, "math")) continue;
      const tex = texFromAnnotation(math) || (math.getAttribute("alttext") || "").trim() || null;
      if (!tex) continue;
      const wikiWrap = math.closest(".mwe-math-element, .mwe-math-mathml-inline, .mwe-math-mathml-display");
      const root = wikiWrap || math;
      const display = math.getAttribute("display") === "block" || !!wikiWrap?.classList?.contains("mwe-math-mathml-display") || !!math.closest(".mwe-math-mathml-display");
      hits.push({ tex, display, root });
    }
    return hits;
  }

  // src/lib/sources/data-attrs.js
  var ATTRS = [
    "data-math",
    "data-latex",
    "data-tex",
    "data-xpm-latex",
    "data-formula",
    "data-equation"
  ];
  function isDisplayHint(el) {
    const d = (el.getAttribute("data-display") || "").toLowerCase();
    if (d === "true" || d === "block" || d === "display") return true;
    if (el.classList?.contains("display") || el.classList?.contains("math-display") || el.classList?.contains("math-block")) {
      return true;
    }
    if (el.getAttribute("display") === "block") return true;
    return false;
  }
  function ownTexAttr(el) {
    for (const name of ATTRS) {
      const v = (el.getAttribute(name) || "").trim();
      if (v) return v;
    }
    return null;
  }
  function findDataAttrHits(scope, claimed) {
    const hits = [];
    const selector = [...ATTRS.map((a) => `[${a}]`), ".ltx_Math[data-latex]", "math.ltx_Math"].join(
      ","
    );
    const nodes = scope.querySelectorAll?.(selector) ?? [];
    for (const el of nodes) {
      if (!(el instanceof Element)) continue;
      if (claimed.has(el)) continue;
      if (el.closest(
        '.katex, .katex-display, mjx-container, .MathJax, .MathJax_Display, [data-lcs-mjax-group="1"]'
      )) {
        if (el.classList.contains("katex") || el.closest(".katex") || el.tagName.toLowerCase() === "mjx-container" || el.classList.contains("MathJax")) {
          continue;
        }
      }
      let tex = ownTexAttr(el);
      if (!tex && el.classList.contains("ltx_Math")) {
        tex = (el.getAttribute("alttext") || "").trim() || null;
      }
      if (!tex) continue;
      if (/^https?:\/\//i.test(tex)) continue;
      const xpmRoot = el.closest?.("[data-xpm-copy-root]");
      const root = xpmRoot instanceof Element ? xpmRoot : el;
      if (claimed.has(root)) continue;
      const display = isDisplayHint(root) || isDisplayHint(el);
      hits.push({ tex, display, root });
    }
    return hits;
  }

  // src/lib/extract.js
  function collectMathHits(scope) {
    const katex = findKatexHits(scope);
    const mathjax = findMathJaxHits(scope);
    const mathml = findMathmlHits(scope);
    const claimed = /* @__PURE__ */ new Set();
    const hits = [];
    const consider = (hit) => {
      if (!(hit.root instanceof Element)) return;
      for (const c of claimed) {
        if (c === hit.root || c.contains(hit.root)) return;
      }
      for (const c of [...claimed]) {
        if (hit.root.contains(c)) {
          claimed.delete(c);
          const idx = hits.findIndex((h) => h.root === c);
          if (idx >= 0) hits.splice(idx, 1);
        }
      }
      claimed.add(hit.root);
      hits.push(hit);
    };
    for (const h of katex) consider(h);
    for (const h of mathjax) consider(h);
    for (const h of mathml) consider(h);
    for (const h of findDataAttrHits(scope, claimed)) consider(h);
    return hits;
  }

  // src/lib/selection.js
  function cloneSelectionFragment(selection = window.getSelection()) {
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
      return null;
    }
    const frag = document.createDocumentFragment();
    for (let i = 0; i < selection.rangeCount; i++) {
      const range = selection.getRangeAt(i);
      const contents = range.cloneContents();
      if (isInsideCodeBlock(range)) {
        const pre = document.createElement("pre");
        pre.appendChild(contents);
        frag.appendChild(pre);
      } else {
        frag.appendChild(contents);
      }
    }
    return frag;
  }
  function isInsideCodeBlock(range) {
    const node = range.commonAncestorContainer;
    const el = node instanceof Element ? node : node.parentElement;
    if (!el) return false;
    if (el.closest("pre")) return true;
    const code = el.closest("code");
    return Boolean(
      code && range.toString().includes("\n") && getComputedStyle(code).whiteSpace.startsWith("pre")
    );
  }
  function serializeRichHtml(frag) {
    cleanupTextNodesInPlace(frag);
    const container = document.createElement("div");
    container.appendChild(frag.cloneNode(true));
    return container.innerHTML;
  }

  // src/lib/segments.js
  var MATH_TWIN_SELECTOR = [
    ".katex-mathml",
    "annotation",
    ".MJX_Assistive_MathML",
    "mjx-assistive-mml",
    "script",
    "style",
    ".MathJax_Preview"
  ].join(", ");
  var BLOCK_SELECTOR = "p, div, li, ul, ol, h1, h2, h3, h4, h5, h6, blockquote, section, article, br";
  var BLOCK_BREAK = "\uE004";
  var MATH_PLACEHOLDER = "lcs-math";
  var FORMAT_MARKS = {
    strong: { open: "\uE010", close: "\uE011", tag: "strong", md: "**" },
    em: { open: "\uE012", close: "\uE013", tag: "em", md: "*" },
    sub: { open: "\uE014", close: "\uE015", tag: "sub", md: "" },
    sup: { open: "\uE016", close: "\uE017", tag: "sup", md: "" },
    u: { open: "\uE018", close: "\uE019", tag: "u", md: "" },
    s: { open: "\uE01A", close: "\uE01B", tag: "s", md: "~~" },
    code: { open: "\uE01C", close: "\uE01D", tag: "code", md: "`" }
  };
  var FORMAT_TAG_ALIASES = {
    strong: "strong",
    b: "strong",
    em: "em",
    i: "em",
    sub: "sub",
    sup: "sup",
    u: "u",
    s: "s",
    strike: "s",
    del: "s",
    code: "code"
  };
  var FORMAT_MARK_RE = /[\uE010-\uE01D]/g;
  function tableRows(table) {
    const rows = [];
    for (const child of table.children) {
      const tag = child.tagName.toLowerCase();
      if (tag === "tr") {
        rows.push(child);
        continue;
      }
      if (tag === "thead" || tag === "tbody" || tag === "tfoot") {
        for (const row of child.children) {
          if (row.tagName.toLowerCase() === "tr") rows.push(row);
        }
      }
    }
    return rows;
  }
  function extractTable(table, maths) {
    const rows = [];
    for (const tr of tableRows(table)) {
      const cells = [];
      for (const child of tr.children) {
        const tag = child.tagName.toLowerCase();
        if (tag !== "td" && tag !== "th") continue;
        const cellSegments = [];
        for (const node of child.childNodes) walk(node, maths, cellSegments);
        cells.push({ kind: "cell", isHeader: tag === "th", segments: cellSegments });
      }
      if (cells.length) rows.push(cells);
    }
    return { kind: "table", rows };
  }
  function visibleMathText(root) {
    const clone = (
      /** @type {Element} */
      root.cloneNode(true)
    );
    for (const el of [...clone.querySelectorAll(MATH_TWIN_SELECTOR)]) el.remove();
    return (clone.textContent || "").replace(/\s+/g, " ").trim();
  }
  function absoluteUrl(raw) {
    if (!raw) return "";
    try {
      const url = new URL(raw, document.baseURI);
      return url.protocol === "http:" || url.protocol === "https:" ? url.href : "";
    } catch {
      return "";
    }
  }
  function imageSrc(img) {
    const srcset = img.getAttribute("srcset") || img.getAttribute("data-srcset");
    const fromSrcset = srcset?.split(",")[0]?.trim().split(/\s+/)[0] || null;
    return absoluteUrl(img.getAttribute("src")) || absoluteUrl(img.getAttribute("data-src")) || absoluteUrl(fromSrcset);
  }
  function pushText(segments, text) {
    if (!text) return;
    const last = segments[segments.length - 1];
    if (last?.kind === "text") {
      last.text += text;
      return;
    }
    segments.push({ kind: "text", text });
  }
  function walk(node, maths, segments) {
    if (node.nodeType === Node.TEXT_NODE) {
      pushText(segments, node.nodeValue || "");
      return;
    }
    if (!(node instanceof Element) && node.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return;
    if (node instanceof Element) {
      const tag = node.tagName.toLowerCase();
      if (tag === MATH_PLACEHOLDER) {
        const math = maths[Number(node.getAttribute("data-i"))];
        if (math) segments.push(math);
        return;
      }
      if (tag === "img") {
        segments.push({
          kind: "image",
          html: node.outerHTML,
          src: imageSrc(
            /** @type {HTMLImageElement} */
            node
          )
        });
        return;
      }
      if (tag === "table") {
        segments.push(extractTable(node, maths));
        return;
      }
      if (tag === "pre") {
        const inner = [];
        for (const child of node.childNodes) walk(child, maths, inner);
        segments.push({ kind: "code", segments: inner });
        return;
      }
      if (node.matches(MATH_TWIN_SELECTOR)) return;
      const fmtKey = Object.hasOwn(FORMAT_TAG_ALIASES, tag) ? FORMAT_TAG_ALIASES[tag] : null;
      if (fmtKey) {
        const mark = FORMAT_MARKS[fmtKey];
        pushText(segments, mark.open);
        for (const child of node.childNodes) walk(child, maths, segments);
        pushText(segments, mark.close);
        return;
      }
    }
    const isBlock = node instanceof Element && node.matches(BLOCK_SELECTOR);
    if (isBlock) pushText(segments, BLOCK_BREAK);
    for (const child of node.childNodes) walk(child, maths, segments);
    if (isBlock) pushText(segments, BLOCK_BREAK);
  }
  function extractSegments(frag) {
    const richHtml = serializeRichHtml(
      /** @type {DocumentFragment} */
      frag.cloneNode(true)
    );
    const work = (
      /** @type {DocumentFragment} */
      frag.cloneNode(true)
    );
    const maths = [];
    for (const hit of collectMathHits(work)) {
      if (!hit.root.parentNode) continue;
      const visible = visibleMathText(hit.root) || hit.tex;
      const placeholder = document.createElement(MATH_PLACEHOLDER);
      placeholder.setAttribute("data-i", String(maths.length));
      maths.push({ kind: "math", tex: hit.tex, visible, display: hit.display });
      hit.root.replaceWith(placeholder);
    }
    const segments = [];
    walk(work, maths, segments);
    return { segments, richHtml };
  }

  // src/lib/delimiters.js
  function stripEquationTags(tex) {
    let t = String(tex ?? "");
    t = t.replace(/\\tag\*?\{[^{}]*\}/g, "");
    return t.replace(/\s{2,}/g, " ").trim();
  }
  function wrapLatex(tex, display, style = "dollar") {
    const t = stripEquationTags(tex);
    if (!t) return "";
    if (style === "parens") {
      return display ? `\\[${t}\\]` : `\\(${t}\\)`;
    }
    return display ? `$$${t}$$` : `$${t}$`;
  }

  // src/lib/render.js
  var MATH_OPEN = "\uE000";
  var MATH_CLOSE = "\uE001";
  var IMAGE_OPEN = "\uE002";
  var IMAGE_CLOSE = "\uE003";
  var TABLE_OPEN = "\uE005";
  var TABLE_CLOSE = "\uE006";
  var CODE_OPEN = "\uE007";
  var CODE_CLOSE = "\uE008";
  var TOKEN_RE = /\uE000(\d+)\uE001|\uE002(\d+)\uE003|\uE005(\d+)\uE006|\uE007(\d+)\uE008/g;
  var BLOCK_TOKEN_SPLIT_RE = /(\uE005\d+\uE006|\uE007\d+\uE008)/;
  var stripMarks = (text) => text.replace(FORMAT_MARK_RE, "");
  function marksToHtml(escaped) {
    let out = escaped;
    for (const m of Object.values(FORMAT_MARKS)) {
      out = out.replaceAll(m.open, `<${m.tag}>`).replaceAll(m.close, `</${m.tag}>`);
    }
    return out;
  }
  function marksToMarkdown(text) {
    let out = text;
    for (const m of Object.values(FORMAT_MARKS)) {
      out = out.replaceAll(m.open, m.md).replaceAll(m.close, m.md);
    }
    return out;
  }
  function notionMath(math) {
    const tex = stripEquationTags(math.tex);
    if (!tex) return math.visible;
    return math.display ? `
$$${tex}$$
` : `$$${tex}$$`;
  }
  function mathText(math, target, delimiterStyle) {
    if (target === "notion") return notionMath(math);
    if (target === "office") return math.visible;
    return wrapLatex(math.tex, math.display, delimiterStyle) || math.visible;
  }
  function codeText(code, target, delimiterStyle) {
    let raw = "";
    for (const seg of code.segments) {
      if (seg.kind === "text") raw += stripMarks(seg.text).replaceAll(BLOCK_BREAK, "\n");
      else if (seg.kind === "math") raw += mathText(seg, target, delimiterStyle);
      else if (seg.kind === "code") raw += codeText(seg, target, delimiterStyle);
    }
    const lines = raw.split(/\r?\n/).map((line) => cleanupSoftLockAndZwsp(line).replace(/\u00a0/g, " ").trimEnd());
    while (lines.length && !lines[0].trim()) lines.shift();
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    return lines.join("\n");
  }
  function cellPlain(segments, target, delimiterStyle) {
    let out = "";
    for (const seg of segments) {
      if (seg.kind === "text") out += stripMarks(seg.text).replaceAll(BLOCK_BREAK, " ");
      else if (seg.kind === "math") out += mathText(seg, target, delimiterStyle);
      else if (seg.kind === "code") out += ` ${cellPlain(seg.segments, target, delimiterStyle)} `;
      else if (seg.kind === "image") {
        if (target === "notion" && seg.src) out += ` ${seg.src} `;
      }
    }
    return cleanupText(out);
  }
  function flattenTablePlain(table, target, delimiterStyle) {
    const parts = [];
    for (const row of table.rows) {
      for (const cell of row) {
        const text = cellPlain(cell.segments, target, delimiterStyle);
        if (text) parts.push(text);
      }
    }
    return parts.join(" ");
  }
  function pipeTablePlain(table, target, delimiterStyle) {
    if (!table.rows.length) return "";
    const width = Math.max(...table.rows.map((r) => r.length));
    const lines = table.rows.map((row) => {
      const cells = [];
      for (let c = 0; c < width; c++) {
        const cell = row[c];
        cells.push(cell ? cellPlain(cell.segments, target, delimiterStyle) : "");
      }
      return `| ${cells.join(" | ")} |`;
    });
    const sep = `| ${Array.from({ length: width }, () => "---").join(" | ")} |`;
    const hasHeader = table.rows[0]?.some((c) => c.isHeader);
    if (hasHeader && lines.length) {
      return [lines[0], sep, ...lines.slice(1)].join("\n");
    }
    return [sep, ...lines].join("\n");
  }
  function cellHtml(segments, target, delimiterStyle) {
    let out = "";
    for (const seg of segments) {
      if (seg.kind === "text") {
        out += marksToHtml(escapeHtml(seg.text.replaceAll(BLOCK_BREAK, " ")));
      } else if (seg.kind === "math") {
        out += escapeHtml(mathText(seg, target, delimiterStyle));
      } else if (seg.kind === "code") {
        out += cellHtml(seg.segments, target, delimiterStyle);
      } else if (seg.kind === "image") {
        out += seg.html;
      }
    }
    return out.trim();
  }
  function tableHtml(table, target, delimiterStyle) {
    const body = table.rows.map((row) => {
      const cells = row.map((cell) => {
        const tag = cell.isHeader ? "th" : "td";
        return `<${tag}>${cellHtml(cell.segments, target, delimiterStyle)}</${tag}>`;
      }).join("");
      return `<tr>${cells}</tr>`;
    }).join("");
    return `<table>${body}</table>`;
  }
  function tokenize(segments, target) {
    const maths = [];
    const images = [];
    const imageSrcs = [];
    const tables = [];
    const codes = [];
    let joined = "";
    const append = (seg) => {
      if (seg.kind === "text") {
        joined += seg.text;
      } else if (seg.kind === "math") {
        joined += `${MATH_OPEN}${maths.length}${MATH_CLOSE}`;
        maths.push(seg);
      } else if (seg.kind === "table") {
        joined += `${TABLE_OPEN}${tables.length}${TABLE_CLOSE}`;
        tables.push(seg);
      } else if (seg.kind === "code") {
        if (target === "notion") {
          joined += BLOCK_BREAK;
          for (const inner of seg.segments) append(inner);
          joined += BLOCK_BREAK;
        } else {
          joined += `${BLOCK_BREAK}${CODE_OPEN}${codes.length}${CODE_CLOSE}${BLOCK_BREAK}`;
          codes.push(seg);
        }
      } else {
        joined += `${IMAGE_OPEN}${images.length}${IMAGE_CLOSE}`;
        images.push(seg.html);
        imageSrcs.push(seg.src);
      }
    };
    for (const seg of segments) append(seg);
    const prepared = target === "markdown" ? joined : stripMarks(joined);
    return { cleaned: cleanupText(prepared), maths, images, imageSrcs, tables, codes };
  }
  function tidyLines(text, keepParagraphs) {
    const breaks = keepParagraphs ? "\n\n" : "\n";
    return text.replaceAll(BLOCK_BREAK, breaks).replace(/ *\n */g, "\n").replace(keepParagraphs ? /\n{3,}/g : /\n{2,}/g, keepParagraphs ? "\n\n" : "\n").replace(/ {2,}/g, " ").trim();
  }
  function renderSelection(extracted, { target, delimiterStyle = "dollar" }) {
    const { cleaned, maths, images, imageSrcs, tables, codes } = tokenize(
      extracted.segments,
      target
    );
    const plainTokens = tidyLines(
      cleaned.replace(TOKEN_RE, (match, mathIndex, imageIndex, tableIndex, codeIndex) => {
        if (mathIndex !== void 0) {
          return mathText(maths[Number(mathIndex)], target, delimiterStyle);
        }
        if (tableIndex !== void 0) {
          const table = tables[Number(tableIndex)];
          if (target === "notion") {
            return flattenTablePlain(table, target, delimiterStyle);
          }
          return `
${pipeTablePlain(table, target, delimiterStyle)}
`;
        }
        if (codeIndex !== void 0) return match;
        const src = target === "notion" ? imageSrcs[Number(imageIndex)] : "";
        return src ? `
${src}
` : "";
      }),
      true
    );
    const codeOnly = new RegExp(`^${CODE_OPEN}\\d+${CODE_CLOSE}$`).test(plainTokens);
    const fence = codeOnly ? ["", ""] : ["```\n", "\n```"];
    const plain = marksToMarkdown(plainTokens).replace(
      new RegExp(`${CODE_OPEN}(\\d+)${CODE_CLOSE}`, "g"),
      (_, index) => `${fence[0]}${codeText(codes[Number(index)], target, delimiterStyle)}${fence[1]}`
    );
    if (!plain) return null;
    if (target === "notion") return { plain, html: null };
    if (target === "office") {
      return { plain, html: extracted.richHtml || plainTextToClipboardHtml(plain) };
    }
    const inline = (chunk) => marksToHtml(escapeHtml(chunk)).replace(
      TOKEN_RE,
      (_, mathIndex, imageIndex) => mathIndex !== void 0 ? escapeHtml(mathText(maths[Number(mathIndex)], target, delimiterStyle)) : images[Number(imageIndex)] || ""
    );
    const parts = [];
    for (const chunk of cleaned.split(BLOCK_BREAK)) {
      for (const piece of chunk.split(BLOCK_TOKEN_SPLIT_RE)) {
        const trimmed = piece.trim();
        if (!trimmed) continue;
        const table = /^\uE005(\d+)\uE006$/.exec(trimmed);
        if (table) {
          parts.push(tableHtml(tables[Number(table[1])], target, delimiterStyle));
          continue;
        }
        const code = /^\uE007(\d+)\uE008$/.exec(trimmed);
        if (code) {
          const body = escapeHtml(codeText(codes[Number(code[1])], target, delimiterStyle));
          parts.push(`<pre><code>${body}</code></pre>`);
          continue;
        }
        parts.push(`<p>${inline(trimmed)}</p>`);
      }
    }
    const single = parts.length === 1 && parts[0].startsWith("<p>");
    const html = single ? parts[0].slice(3, -4) : parts.join("");
    return { plain, html };
  }

  // src/lib/copy-payload.js
  function payloadFromFragment(frag, settings2) {
    return renderSelection(extractSegments(frag), {
      target: "markdown",
      delimiterStyle: settings2.delimiterStyle
    });
  }
  function payloadFromField(raw) {
    return raw ? { plain: raw, html: null } : null;
  }
  function payloadFromText(raw, settings2) {
    const plain = cleanupText(raw);
    if (!plain) return null;
    return {
      plain,
      html: plainTextToClipboardHtml(plain)
    };
  }
  function buildCopyPayload(settings2, selection = typeof window !== "undefined" ? window.getSelection() : null) {
    const frag = cloneSelectionFragment(selection);
    if (frag) {
      const payload = payloadFromFragment(frag, settings2);
      if (payload) return payload;
    }
    return payloadFromText(selection?.toString() || "", settings2);
  }

  // src/lib/form-copy.js
  function isTextField(el) {
    return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
  }
  function fieldFromEventTarget(t) {
    if (isTextField(t)) return t;
    if (t instanceof Element) {
      const el = t.closest("input, textarea");
      if (isTextField(el)) return el;
    }
    return null;
  }
  function fieldHasValue(el) {
    try {
      return Boolean(el.value);
    } catch {
      return false;
    }
  }
  function rectContains(rect, x, y, pad = 2) {
    return x >= rect.left - pad && x <= rect.right + pad && y >= rect.top - pad && y <= rect.bottom + pad;
  }
  function pickTextField(candidates) {
    let fallback = null;
    for (const el of candidates) {
      if (!isTextField(el)) continue;
      if (fieldHasValue(el)) return el;
      if (!fallback) fallback = el;
    }
    return fallback;
  }
  function findTextFieldAtPoint(doc = typeof document !== "undefined" ? document : null, x, y) {
    if (!doc) return null;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    try {
      if (typeof doc.elementsFromPoint === "function") {
        const fromStack = pickTextField(doc.elementsFromPoint(x, y));
        if (fromStack) return fromStack;
      }
    } catch {
    }
    try {
      const hits = [];
      for (const el of doc.querySelectorAll("input, textarea")) {
        if (!isTextField(el)) continue;
        let rect;
        try {
          rect = el.getBoundingClientRect();
        } catch {
          continue;
        }
        if (rect.width <= 0 || rect.height <= 0) continue;
        if (rectContains(rect, x, y)) hits.push(el);
      }
      return pickTextField(hits);
    } catch {
      return null;
    }
  }
  function textFromField(el) {
    try {
      const { value, selectionStart: a, selectionEnd: b } = el;
      if (typeof a === "number" && typeof b === "number" && b > a) {
        return value.slice(a, b);
      }
      return "";
    } catch {
      return "";
    }
  }
  function getFormControlCopyText(doc = typeof document !== "undefined" ? document : null, eventTarget = null) {
    if (!doc) return "";
    const direct = isTextField(eventTarget) ? eventTarget : isTextField(doc.activeElement) ? doc.activeElement : null;
    if (direct) {
      const t = textFromField(direct);
      if (t) return t;
    }
    return "";
  }
  function focusFieldForSelection(field) {
    try {
      if (typeof field.focus === "function") {
        field.focus({ preventScroll: true });
      }
    } catch {
      try {
        field.focus();
      } catch {
      }
    }
  }

  // src/lib/copy-session.js
  var memorySnapshot = null;
  function makeSnapshot(payload, source) {
    if (!payload?.plain) return null;
    return { source, plain: payload.plain, html: payload.html, updatedAt: Date.now() };
  }
  function store(snap) {
    memorySnapshot = snap;
    return memorySnapshot;
  }
  function readLiveFieldPayload(settings2, eventTarget = null) {
    const raw = getFormControlCopyText(
      typeof document !== "undefined" ? document : null,
      eventTarget
    );
    if (!raw) return null;
    return makeSnapshot(payloadFromField(raw), "field");
  }
  function readLiveDomPayload(settings2) {
    const sel = typeof window !== "undefined" ? window.getSelection?.() ?? null : null;
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
    if (!String(sel).trim()) return null;
    try {
      return makeSnapshot(buildCopyPayload(settings2, sel), "dom");
    } catch {
      return null;
    }
  }
  function readLiveSelection(settings2, eventTarget = null) {
    const active3 = typeof document !== "undefined" ? document.activeElement : null;
    const field = readLiveFieldPayload(settings2, eventTarget) || (eventTarget == null && isTextField(active3) ? readLiveFieldPayload(settings2, active3) : null);
    if (field) return field;
    if (isTextField(eventTarget) || eventTarget == null && isTextField(active3)) {
      return null;
    }
    return readLiveDomPayload(settings2);
  }
  function commitSelection(settings2, eventTarget = null) {
    const snap = readLiveSelection(settings2, eventTarget);
    if (!snap) return null;
    return store(snap);
  }
  function getLiveCopyPayload(settings2, eventTarget = null) {
    const live = readLiveSelection(settings2, eventTarget);
    if (live) store(live);
    return live;
  }
  function getCopyPayload(settings2, eventTarget = null) {
    const live = readLiveSelection(settings2, eventTarget);
    if (live) return store(live);
    return memorySnapshot;
  }

  // src/lib/notion-math.js
  function isNotionHost(host) {
    const h = String(host || "").trim().toLowerCase().replace(/\.$/, "");
    if (!h) return false;
    return h === "notion.so" || h.endsWith(".notion.so") || h === "notion.com" || h.endsWith(".notion.com") || h.endsWith(".notion.site");
  }
  function codeSpans(text) {
    const spans = [];
    for (const re of [/```[\s\S]*?```/g, /`[^`\n]*`/g]) {
      re.lastIndex = 0;
      let m = re.exec(text);
      while (m) {
        const start = m.index;
        const end = start + m[0].length;
        if (!spans.some((s) => start >= s.start && start < s.end)) {
          spans.push({ start, end });
        }
        m = re.exec(text);
      }
    }
    return spans;
  }
  function findToken(text, from, token, spans) {
    let j = from;
    while (j < text.length) {
      const span = spans.find((s) => j >= s.start && j < s.end);
      if (span) {
        j = span.end;
        continue;
      }
      if (text.startsWith(token, j) && text[j - 1] !== "\\") return j;
      j += 1;
    }
    return -1;
  }
  function findMathInText(text) {
    const src = String(text ?? "");
    const spans = codeSpans(src);
    const out = [];
    let i = 0;
    while (i < src.length) {
      const span = spans.find((s) => i >= s.start && i < s.end);
      if (span) {
        i = span.end;
        continue;
      }
      if (src.startsWith("$$", i) && src[i - 1] !== "\\") {
        const close = findToken(src, i + 2, "$$", spans);
        const tex = close === -1 ? "" : src.slice(i + 2, close).trim();
        if (close !== -1 && tex && !src.slice(i, close).includes("```")) {
          out.push({ start: i, end: close + 2, tex, display: true, raw: src.slice(i, close + 2) });
          i = close + 2;
          continue;
        }
      }
      if (src.startsWith("\\[", i)) {
        const close = findToken(src, i + 2, "\\]", spans);
        const tex = close === -1 ? "" : src.slice(i + 2, close).trim();
        if (close !== -1 && tex) {
          out.push({ start: i, end: close + 2, tex, display: true, raw: src.slice(i, close + 2) });
          i = close + 2;
          continue;
        }
      }
      if (src.startsWith("\\(", i)) {
        const close = findToken(src, i + 2, "\\)", spans);
        const tex = close === -1 ? "" : src.slice(i + 2, close).trim();
        if (close !== -1 && tex && !src.slice(i + 2, close).includes("\n")) {
          out.push({ start: i, end: close + 2, tex, display: false, raw: src.slice(i, close + 2) });
          i = close + 2;
          continue;
        }
      }
      if (src[i] === "$" && src[i - 1] !== "\\" && !/\d/.test(src[i + 1] || "")) {
        const close = findToken(src, i + 1, "$", spans);
        if (close !== -1 && !src.slice(i + 1, close).includes("\n") && src[close - 1] !== "\\") {
          const tex = src.slice(i + 1, close).trim();
          if (tex && !/^\d[\d.,]*$/.test(tex)) {
            out.push({ start: i, end: close + 1, tex, display: false, raw: src.slice(i, close + 1) });
            i = close + 1;
            continue;
          }
        }
      }
      i += 1;
    }
    return out;
  }
  function textHasConvertibleMath(text) {
    return findMathInText(text).length > 0;
  }
  function locateIndex(lengths, index) {
    let pos = 0;
    for (let part2 = 0; part2 < lengths.length; part2 += 1) {
      const len = lengths[part2];
      if (index <= pos + len) return { part: part2, offset: index - pos };
      pos += len;
    }
    const part = Math.max(0, lengths.length - 1);
    return { part, offset: lengths[part] || 0 };
  }
  function locateMathParts(parts) {
    const lengths = parts.map((part) => part.length);
    return findMathInText(parts.join("")).map((span) => {
      const start = locateIndex(lengths, span.start);
      const end = locateIndex(lengths, span.end);
      return {
        ...span,
        startPart: start.part,
        startOffset: start.offset,
        endPart: end.part,
        endOffset: end.offset
      };
    });
  }

  // src/lib/notion-paste.js
  var SKIP = ".notion-code-block, .notion-equation-block, .notion-text-equation-token, pre, code";
  var EDITABLE = '[contenteditable="true"], [data-content-editable-leaf="true"]';
  var SETTLE_MS = 350;
  var GIVE_UP_MS = 2e3;
  var MAX_STEPS = 40;
  var busy = false;
  function delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
  function isConvertibleText(node) {
    const el = node.parentElement;
    if (!el || el.closest(SKIP)) return false;
    return !!(el.closest(EDITABLE) || el.closest(".notion-page-content"));
  }
  function textPieces(root) {
    const pieces = [];
    const scope = root.nodeType === Node.TEXT_NODE ? root.parentElement : root;
    if (!scope) return pieces;
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
      if (isConvertibleText(node)) pieces.push(
        /** @type {Text} */
        node
      );
      node = walker.nextNode();
    }
    return pieces;
  }
  function selectLocated(pieces, located) {
    const start = pieces[located.startPart];
    const end = pieces[located.endPart];
    if (!start || !end) return "";
    const range = document.createRange();
    range.setStart(start, located.startOffset);
    range.setEnd(end, located.endOffset);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    return selection?.toString() || "";
  }
  function dispatchKey(key, opts = {}) {
    const target = document.activeElement || document.body;
    target.dispatchEvent(
      new KeyboardEvent("keydown", {
        key,
        keyCode: opts.keyCode || 0,
        which: opts.keyCode || 0,
        bubbles: true,
        cancelable: true
      })
    );
  }
  function clickDone() {
    const buttons = document.querySelectorAll('[role="button"]');
    for (const button of buttons) {
      const label = (button.textContent || "").trim();
      if (label === "Done" || label === "\u0413\u043E\u0442\u043E\u0432\u043E") {
        button.click();
        return true;
      }
    }
    return false;
  }
  async function applyLocated(pieces, located) {
    const selected = selectLocated(pieces, located).replace(/\u00a0/g, " ");
    if (selected !== located.raw) return false;
    if (!located.display) {
      document.execCommand("insertText", false, `$$${located.tex}$$`);
      await delay(280);
      return true;
    }
    document.execCommand("delete", false);
    await delay(40);
    document.execCommand("insertText", false, "/math");
    await delay(140);
    dispatchKey("Enter", { keyCode: 13 });
    await delay(160);
    document.execCommand("insertText", false, located.tex);
    await delay(80);
    if (!clickDone()) dispatchKey("Escape", { keyCode: 27 });
    await delay(220);
    return true;
  }
  async function convertRoot(root) {
    if (!root) return;
    const skipped = /* @__PURE__ */ new Set();
    for (let step = 0; step < MAX_STEPS; step += 1) {
      const pieces = textPieces(root).filter((node) => node.isConnected);
      const located = locateMathParts(pieces.map((node) => node.nodeValue || ""));
      const hit = located.find(
        (item) => !skipped.has(`${item.start}:${item.end}:${item.raw}`)
      );
      if (!hit) return;
      const ok = await applyLocated(pieces, hit);
      if (!ok) skipped.add(`${hit.start}:${hit.end}:${hit.raw}`);
    }
  }
  function collectText(node, seen) {
    if (node.nodeType === Node.TEXT_NODE) {
      seen.add(node);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    let next = walker.nextNode();
    while (next) {
      seen.add(next);
      next = walker.nextNode();
    }
  }
  function topElements(elements) {
    return elements.filter(
      (el) => !elements.some((other) => other !== el && other.contains(el))
    );
  }
  async function convertTargets(nodes) {
    if (busy) return;
    busy = true;
    try {
      const elements = [];
      const texts = [];
      for (const node of nodes) {
        if (!node.isConnected) continue;
        if (node.nodeType === Node.ELEMENT_NODE) elements.push(
          /** @type {Element} */
          node
        );
        else if (node.nodeType === Node.TEXT_NODE) texts.push(
          /** @type {Text} */
          node
        );
      }
      const tops = topElements(elements);
      for (const el of tops) await convertRoot(el);
      for (const text of texts) {
        if (!text.isConnected) continue;
        if (tops.some((el) => el.contains(text))) continue;
        await convertRoot(text.parentElement);
      }
    } finally {
      busy = false;
    }
  }
  function onNotionPaste(event) {
    if (busy) return;
    const plain = event.clipboardData?.getData("text/plain") || "";
    if (!textHasConvertibleMath(plain)) return;
    const root = document.querySelector(".notion-page-content") || document.body;
    const seen = /* @__PURE__ */ new Set();
    let settled = false;
    let timer = null;
    const finish = () => {
      if (settled) return;
      settled = true;
      observer3.disconnect();
      if (timer != null) clearTimeout(timer);
      clearTimeout(hard);
      convertTargets([...seen]).catch(() => {
      });
    };
    const observer3 = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "characterData") seen.add(record.target);
        for (const node of record.addedNodes) collectText(node, seen);
      }
      if (timer != null) clearTimeout(timer);
      timer = setTimeout(finish, SETTLE_MS);
    });
    observer3.observe(root, { subtree: true, childList: true, characterData: true });
    const hard = setTimeout(finish, GIVE_UP_MS);
  }
  function installNotionPaste() {
    if (typeof document === "undefined" || typeof location === "undefined") return;
    if (!isNotionHost(location.hostname)) return;
    document.addEventListener("paste", onNotionPaste, true);
  }

  // src/lib/settings.js
  var DEFAULT_SETTINGS = {
    enabled: true,
    delimiterStyle: "dollar",
    allowCopyHosts: []
  };
  function normalizeAllowCopyHosts(value) {
    if (!Array.isArray(value)) return [];
    const out = [];
    const seen = /* @__PURE__ */ new Set();
    for (const item of value) {
      if (typeof item !== "string") continue;
      const host = item.trim().toLowerCase();
      if (!host || seen.has(host)) continue;
      seen.add(host);
      out.push(host);
    }
    return out;
  }
  function normalizeHost(host) {
    if (!host || typeof host !== "string") return "";
    return host.trim().toLowerCase();
  }
  function isAllowCopyHost(hosts, host) {
    const h = normalizeHost(host);
    if (!h) return false;
    return normalizeAllowCopyHosts(hosts).includes(h);
  }
  async function loadSettings() {
    try {
      const raw = await chrome.storage.sync.get([
        "enabled",
        "delimiterStyle",
        "allowCopyHosts"
      ]);
      return {
        enabled: raw.enabled !== false,
        delimiterStyle: raw.delimiterStyle === "parens" ? "parens" : "dollar",
        allowCopyHosts: normalizeAllowCopyHosts(raw.allowCopyHosts)
      };
    } catch {
      return { ...DEFAULT_SETTINGS, allowCopyHosts: [] };
    }
  }
  function watchSettings(cb) {
    if (typeof chrome === "undefined" || !chrome.storage?.onChanged) return;
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "sync") return;
      if (!changes.enabled && !changes.delimiterStyle && !changes.allowCopyHosts) {
        return;
      }
      loadSettings().then(cb);
    });
  }

  // src/content/content.js
  var settings = { ...DEFAULT_SETTINGS, allowCopyHosts: [] };
  var SELECTIONCHANGE_DEBOUNCE_MS = 120;
  var selectionChangeTimer = null;
  function focusFieldUnderPointer(e) {
    const fromTarget = fieldFromEventTarget(e.target);
    if (fromTarget) {
      focusFieldForSelection(fromTarget);
      return;
    }
    const fromPoint = findTextFieldAtPoint(document, e.clientX, e.clientY);
    if (fromPoint) focusFieldForSelection(fromPoint);
  }
  function applyAllowCopy(s) {
    const host = typeof location !== "undefined" ? location.hostname : "";
    const on = isAllowCopyHost(s.allowCopyHosts, host);
    setAllowCopyActive(on, { unlockClipboard: on && !s.enabled });
  }
  function publishSnapshot(snap) {
    if (!snap?.plain) return;
    try {
      chrome.runtime.sendMessage({
        type: "PUBLISH_COPY_SNAPSHOT",
        snapshot: {
          source: snap.source,
          plain: snap.plain,
          html: snap.html,
          updatedAt: snap.updatedAt
        }
      });
    } catch {
    }
  }
  function writeSelection(eventTarget = null) {
    const snap = commitSelection(settings, eventTarget);
    if (snap) publishSnapshot(snap);
    return snap;
  }
  function flushSelectionChange() {
    selectionChangeTimer = null;
    writeSelection();
  }
  function scheduleSelectionChange() {
    if (selectionChangeTimer != null) clearTimeout(selectionChangeTimer);
    selectionChangeTimer = setTimeout(
      flushSelectionChange,
      SELECTIONCHANGE_DEBOUNCE_MS
    );
  }
  startFormFieldUnlock();
  loadSettings().then((s) => {
    settings = s;
    applyAllowCopy(s);
  });
  watchSettings((s) => {
    settings = s;
    applyAllowCopy(s);
  });
  function writeClipboard(e, { plain, html }) {
    try {
      e.clipboardData.setData("text/plain", plain);
      if (html) e.clipboardData.setData("text/html", html);
    } catch {
      return false;
    }
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    return true;
  }
  function publishE2eCopyMarker(info) {
    if (true) return;
    document.documentElement?.setAttribute("data-lcs-last-copy", JSON.stringify(info));
  }
  function onCopy(e) {
    if (!settings.enabled || !e.clipboardData) return;
    const payload = getLiveCopyPayload(settings, e.target);
    const wrote = payload?.plain ? writeClipboard(e, payload) : false;
    publishE2eCopyMarker({ wrote, plain: payload?.plain ?? null });
    if (wrote) publishSnapshot(payload);
  }
  function onFocusOut(e) {
    if (!isTextField(e.target)) return;
    if (!textFromField(e.target)) return;
    if (selectionChangeTimer != null) {
      clearTimeout(selectionChangeTimer);
      selectionChangeTimer = null;
    }
    writeSelection(e.target);
  }
  function onMouseDown(e) {
    focusFieldUnderPointer(e);
  }
  function onMouseUp(e) {
    if (selectionChangeTimer != null) {
      clearTimeout(selectionChangeTimer);
      selectionChangeTimer = null;
    }
    writeSelection(e.target);
  }
  function onKeyUp(e) {
    if (selectionChangeTimer != null) {
      clearTimeout(selectionChangeTimer);
      selectionChangeTimer = null;
    }
    writeSelection(e.target);
  }
  function onSelectionChange() {
    scheduleSelectionChange();
  }
  installNotionPaste();
  window.addEventListener("copy", onCopy, true);
  document.addEventListener("focusout", onFocusOut, true);
  document.addEventListener("mousedown", onMouseDown, true);
  document.addEventListener("mouseup", onMouseUp, true);
  document.addEventListener("keyup", onKeyUp, true);
  document.addEventListener("selectionchange", onSelectionChange);
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || message.type !== "COPY_SELECTION") return void 0;
    try {
      const payload = getCopyPayload(settings);
      if (!payload?.plain) {
        sendResponse({ ok: false, error: "Nothing selected" });
        return false;
      }
      sendResponse({
        ok: true,
        plain: payload.plain,
        html: payload.html,
        source: payload.source,
        updatedAt: payload.updatedAt
      });
    } catch (err) {
      sendResponse({
        ok: false,
        error: err instanceof Error ? err.message : "Copy failed"
      });
    }
    return false;
  });
})();
