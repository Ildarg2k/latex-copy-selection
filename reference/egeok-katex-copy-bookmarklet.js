/**
 * Drag this as a browser bookmark (name: «egeok KaTeX→$»).
 * On kompege/Stepik/any KaTeX page: select text → click bookmark → Ctrl+V in egeok editor.
 *
 * Loads helper from CDN then rewrites .katex → $latex$ into the clipboard.
 * Keep ?v= in sync when helper changes.
 */
javascript:void(!(function(){var u='https://media.egeok.ru/static/js/egeok-katex-copy-helper.js?v=15';var s=document.createElement('script');s.src=u;s.onload=function(){try{window.egeokKatexCopy.runBookmarklet()}catch(e){alert('egeok: '+e)}};s.onerror=function(){alert('egeok: не загрузился скрипт '+u)};document.documentElement.appendChild(s)})())
