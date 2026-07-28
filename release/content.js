(() => {
  // src/lib/cleanup.js
  function cleanupText(text) {
    let t = cleanupSoftLockAndZwsp(String(text ?? ""));
    t = t.replace(/\u00a0/g, " ");
    t = t.replace(/[ \t]+\n/g, "\n").replace(/\n[ \t]+/g, "\n");
    t = t.replace(/[ \t]{2,}/g, " ");
    return t.trim();
  }
  function cleanupSoftLockAndZwsp(text) {
    let t = String(text ?? "");
    t = t.replace(/[\u200b\u200c\u200d\ufeff]/g, "");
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
  function removeEmptyNbspWrappers(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
    const doomed = [];
    let node = (
      /** @type {Element | null} */
      walker.nextNode()
    );
    while (node) {
      const text = (node.textContent || "").replace(/[\u00a0\s]/g, "");
      if (!text && !node.querySelector("img, svg, video, iframe, canvas, math")) {
        if (!node.matches?.("br, hr, img, svg, wbr")) {
          doomed.push(node);
        }
      }
      node = /** @type {Element | null} */
      walker.nextNode();
    }
    doomed.sort((a, b) => a.contains(b) ? 1 : b.contains(a) ? -1 : 0);
    for (const el of doomed) {
      if (el.isConnected || root.contains(el)) {
        el.remove();
      }
    }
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

  // src/lib/sources/katex.js
  function texFromAnnotation(root) {
    const annotations = root.querySelectorAll?.("annotation") ?? [];
    for (const ann of annotations) {
      const enc = (ann.getAttribute("encoding") || "").trim().toLowerCase();
      if (enc === "application/x-tex" || enc === "application/x-latex" || enc === "text/x-tex") {
        const tex = (ann.textContent || "").trim();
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
        '.katex, .katex-display, mjx-container, .MathJax, .MathJax_Display, [data-lcs-mjax-group="1"]'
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
  var ATTRS = ["data-math", "data-latex", "data-tex"];
  function isDisplayHint(el) {
    const d = (el.getAttribute("data-display") || "").toLowerCase();
    if (d === "true" || d === "block" || d === "display") return true;
    if (el.classList?.contains("display") || el.classList?.contains("math-display")) return true;
    if (el.getAttribute("display") === "block") return true;
    return false;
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
      let tex = null;
      for (const name of ATTRS) {
        const v = el.getAttribute(name);
        if (v && v.trim()) {
          tex = v.trim();
          break;
        }
      }
      if (!tex && el.classList.contains("ltx_Math")) {
        tex = (el.getAttribute("alttext") || "").trim() || null;
      }
      if (!tex) continue;
      if (/^https?:\/\//i.test(tex)) continue;
      hits.push({ tex, display: isDisplayHint(el), root: el });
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
        if (c === hit.root || c.contains(hit.root) || hit.root.contains(c)) {
          if (c.contains(hit.root)) return;
        }
      }
      for (const c of [...claimed]) {
        if (hit.root.contains(c) && c !== hit.root) {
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
  function rewriteMathInPlace(scope, style = "dollar") {
    const hits = collectMathHits(scope);
    for (const hit of hits) {
      const wrapped = wrapLatex(hit.tex, hit.display, style);
      if (!wrapped) continue;
      const textNode = document.createTextNode(wrapped);
      hit.root.replaceWith(textNode);
    }
    return hits.length;
  }
  function selectionHasMath(scope) {
    return collectMathHits(scope).length > 0;
  }

  // src/lib/selection.js
  function cloneSelectionFragment(selection = window.getSelection()) {
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
      return null;
    }
    const frag = document.createDocumentFragment();
    for (let i = 0; i < selection.rangeCount; i++) {
      frag.appendChild(selection.getRangeAt(i).cloneContents());
    }
    return frag;
  }
  function cloneFragment(frag) {
    return (
      /** @type {DocumentFragment} */
      frag.cloneNode(true)
    );
  }
  function serializePlain(frag) {
    removeEmptyNbspWrappers(frag);
    const container = document.createElement("div");
    container.appendChild(frag.cloneNode(true));
    return cleanupText(container.innerText || container.textContent || "");
  }
  function serializeRichHtml(frag) {
    cleanupTextNodesInPlace(frag);
    const container = document.createElement("div");
    container.appendChild(frag.cloneNode(true));
    return container.innerHTML;
  }
  function buildClipboardFromSelection({
    style = "dollar",
    selection = typeof window !== "undefined" ? window.getSelection() : null,
    root = null
  } = {}) {
    let frag = null;
    if (root) {
      frag = document.createDocumentFragment();
      const clone = (
        /** @type {ParentNode} */
        root.cloneNode(true)
      );
      while (clone.firstChild) frag.appendChild(clone.firstChild);
    } else {
      frag = cloneSelectionFragment(selection);
    }
    if (!frag) return null;
    if (!selectionHasMath(frag)) return null;
    const richFrag = cloneFragment(frag);
    rewriteMathInPlace(frag, style);
    const plain = serializePlain(frag);
    const html = serializeRichHtml(richFrag);
    if (!plain) return null;
    return { plain, html };
  }

  // src/lib/settings.js
  var DEFAULT_SETTINGS = {
    enabled: true,
    delimiterStyle: "dollar",
    clipboardMode: "latex"
  };
  function normalizeClipboardMode(value) {
    return value === "rich" ? "rich" : "latex";
  }
  async function loadSettings() {
    try {
      const raw = await chrome.storage.sync.get(DEFAULT_SETTINGS);
      return {
        enabled: raw.enabled !== false,
        delimiterStyle: raw.delimiterStyle === "parens" ? "parens" : "dollar",
        clipboardMode: normalizeClipboardMode(raw.clipboardMode)
      };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }
  function watchSettings(cb) {
    if (typeof chrome === "undefined" || !chrome.storage?.onChanged) return;
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "sync") return;
      if (!changes.enabled && !changes.delimiterStyle && !changes.clipboardMode) {
        return;
      }
      loadSettings().then(cb);
    });
  }

  // src/content/content.js
  var settings = { ...DEFAULT_SETTINGS };
  var cachedFrag = null;
  var cachedPlain = "";
  loadSettings().then((s) => {
    settings = s;
  });
  watchSettings((s) => {
    settings = s;
  });
  function cacheSelection() {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return;
    const frag = cloneSelectionFragment(selection);
    if (!frag) return;
    cachedFrag = frag;
    cachedPlain = selection.toString();
  }
  function hasLiveSelection() {
    const selection = window.getSelection();
    return Boolean(selection && selection.rangeCount > 0 && !selection.isCollapsed);
  }
  function buildLatexPayload() {
    if (hasLiveSelection()) {
      const live = buildClipboardFromSelection({
        style: settings.delimiterStyle
      });
      if (live) return live;
      const plain = window.getSelection()?.toString() || "";
      if (!plain) return null;
      return { plain, html: plain };
    }
    if (cachedFrag && selectionHasMath(cachedFrag)) {
      const frag = (
        /** @type {DocumentFragment} */
        cachedFrag.cloneNode(true)
      );
      const richFrag = (
        /** @type {DocumentFragment} */
        cachedFrag.cloneNode(true)
      );
      rewriteMathInPlace(frag, settings.delimiterStyle);
      const plain = serializePlain(frag);
      const html = serializeRichHtml(richFrag);
      if (plain) return { plain, html };
    }
    if (cachedPlain) return { plain: cachedPlain, html: cachedPlain };
    return null;
  }
  function buildRichPayload() {
    const selection = window.getSelection();
    const frag = hasLiveSelection() ? cloneSelectionFragment(selection) : cachedFrag ? (
      /** @type {DocumentFragment} */
      cachedFrag.cloneNode(true)
    ) : null;
    const plain = hasLiveSelection() ? selection?.toString() || "" : cachedPlain;
    if (!plain && !frag) return null;
    const html = frag ? serializeRichHtml(frag) : plain;
    return { plain: plain || html, html };
  }
  function onCopy(e) {
    if (!settings.enabled) return;
    if (settings.clipboardMode === "rich") return;
    if (!e.clipboardData) return;
    let payload;
    try {
      payload = buildClipboardFromSelection({
        style: settings.delimiterStyle
      });
    } catch {
      return;
    }
    if (!payload) return;
    e.preventDefault();
    e.clipboardData.setData("text/plain", payload.plain);
    e.clipboardData.setData("text/html", payload.html);
  }
  document.addEventListener("copy", onCopy, true);
  document.addEventListener("mouseup", cacheSelection, true);
  document.addEventListener("keyup", cacheSelection, true);
  document.addEventListener("selectionchange", cacheSelection);
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || message.type !== "COPY_SELECTION") return void 0;
    if (!settings.enabled) {
      sendResponse({ ok: false, error: "Extension is disabled" });
      return false;
    }
    try {
      const payload = settings.clipboardMode === "rich" ? buildRichPayload() : buildLatexPayload();
      if (!payload?.plain) {
        sendResponse({ ok: false, error: "Nothing selected" });
        return false;
      }
      sendResponse({ ok: true, plain: payload.plain, html: payload.html });
    } catch (err) {
      sendResponse({
        ok: false,
        error: err instanceof Error ? err.message : "Copy failed"
      });
    }
    return false;
  });
})();
