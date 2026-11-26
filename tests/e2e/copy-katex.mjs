import { cpSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..', '..');
const extDir = join(here, '.ext');
const MATH_ALPHANUMERIC = /[\u{1D400}-\u{1D7FF}]/u;

const pages = {
  '/': readFileSync(join(here, 'katex-live.html')),
  '/frame.html': readFileSync(join(here, 'frame.html')),
};

/** release/ plus a content script that reports what the copy handler wrote. */
async function buildE2eExtension() {
  rmSync(extDir, { recursive: true, force: true });
  mkdirSync(extDir, { recursive: true });
  cpSync(join(repo, 'release'), extDir, { recursive: true });
  await esbuild.build({
    entryPoints: [join(repo, 'src/content/content.js')],
    bundle: true,
    outfile: join(extDir, 'content.js'),
    format: 'iife',
    target: ['chrome111'],
    define: { __LCS_E2E__: 'true' },
    logLevel: 'warning',
  });
}

/** @returns {Promise<{ url: string, close: () => Promise<void> }>} */
function serve() {
  const server = createServer((req, res) => {
    const body = pages[/** @type {keyof typeof pages} */ (req.url?.split('?')[0] || '/')];
    if (!body) {
      res.statusCode = 404;
      res.end();
      return;
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(body);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      resolve({
        url: `http://127.0.0.1:${port}/`,
        close: () => new Promise((done) => server.close(() => done())),
      });
    });
  });
}

/** @param {import('playwright').Page} page */
async function selectProse(page) {
  await page.waitForSelector('body[data-katex-ready="1"]', { timeout: 20000 });
  await page.evaluate(() => {
    const range = document.createRange();
    range.selectNodeContents(document.getElementById('prose'));
    const selection = getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  });
}

/**
 * @param {import('playwright').Page} page
 * @returns {Promise<{ types: string[], plain: string, html: string, marker: string | null }>}
 */
async function readClipboard(page) {
  return page.evaluate(async () => {
    const result = { types: [], plain: '', html: '', marker: null };
    const items = await navigator.clipboard.read();
    for (const item of items) {
      result.types.push(...item.types);
      if (item.types.includes('text/plain')) {
        result.plain = await (await item.getType('text/plain')).text();
      }
      if (item.types.includes('text/html')) {
        result.html = await (await item.getType('text/html')).text();
      }
    }
    result.marker = document.documentElement.getAttribute('data-lcs-last-copy');
    return result;
  });
}

/** @param {import('playwright').Page} page */
async function copyWithKeyboard(page) {
  await selectProse(page);
  await page.locator('#prose').focus().catch(() => {});
  await page.keyboard.press('Control+C');
  await page.waitForTimeout(300);
  return readClipboard(page);
}

/** @type {string[]} */
const failures = [];

/**
 * @param {string} label
 * @param {boolean} ok
 * @param {string} [detail]
 */
function check(label, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok || !detail ? '' : `\n      ${detail}`}`);
  if (!ok) failures.push(label);
}

/**
 * @param {string} userDataDir
 * @param {string[]} args
 */
async function launch(userDataDir, args) {
  rmSync(userDataDir, { recursive: true, force: true });
  const context = await chromium.launchPersistentContext(userDataDir, {
    headless: false,
    args: ['--disable-features=Translate', ...args],
  });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  return context;
}

/** @param {string} url */
async function runWithoutExtension(url) {
  const context = await launch(join(here, '.profile-plain'), []);
  try {
    const page = context.pages()[0] || (await context.newPage());
    await page.goto(url);
    const clip = await copyWithKeyboard(page);
    console.log('\n=== Chrome without extension (reference) ===');
    console.log(clip.plain);
    check(
      'reference: browser copy carries the KaTeX twin',
      clip.html.includes('katex-mathml') && clip.html.includes('katex-html')
    );
  } finally {
    await context.close();
  }
}

/** @param {string} url */
async function runWithExtension(url) {
  const context = await launch(join(here, '.profile-ext'), [
    `--disable-extensions-except=${extDir}`,
    `--load-extension=${extDir}`,
  ]);
  try {
    const worker =
      context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
    const extensionId = new URL(worker.url()).host;
    const page = context.pages()[0] || (await context.newPage());

    /** @param {string} target */
    const setTarget = async (target) => {
      await worker.evaluate((t) => chrome.storage.sync.set({ target: t }), target);
      await page.goto(url);
    };

    await setTarget('notion');
    const notion = await copyWithKeyboard(page);
    console.log('\n=== notion ===\n' + notion.plain);
    check('notion: copy handler wrote the clipboard', Boolean(notion.marker?.includes('"wrote":true')), String(notion.marker));
    check('notion: no text/html', !notion.types.includes('text/html'), notion.types.join(', '));
    check(
      'notion: $$tex$$ for every formula',
      notion.plain.includes('$$O$$-большое') &&
        notion.plain.includes('$$\\Omega$$-большое') &&
        notion.plain.includes('$$f(n)$$'),
      notion.plain
    );
    check('notion: no MathML twin', !MATH_ALPHANUMERIC.test(notion.plain));

    await setTarget('markdown');
    const markdown = await copyWithKeyboard(page);
    console.log('\n=== markdown ===\n' + markdown.plain);
    check(
      'markdown: $tex$ in plain',
      markdown.plain.includes('$O$-большое') && markdown.plain.includes('$f(n)$'),
      markdown.plain
    );
    check('markdown: html without KaTeX trees', !markdown.html.includes('katex'), markdown.html);

    await setTarget('office');
    const office = await copyWithKeyboard(page);
    console.log('\n=== office ===\n' + office.plain);
    check(
      'office: visible text once',
      office.plain.includes('нотации O-большое') && office.plain.includes('Функция f(n) есть'),
      office.plain
    );
    check('office: rich html keeps MathML', office.html.includes('katex-mathml'));

    await setTarget('notion');
    await selectProse(page);
    await page.waitForTimeout(500);
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId}/options.html`);
    const fromPopup = await popup.evaluate(async (pageUrl) => {
      const [tab] = await chrome.tabs.query({ url: pageUrl });
      return chrome.runtime.sendMessage({ type: 'COPY_FROM_TAB', tabId: tab?.id });
    }, url);
    console.log('\n=== popup copy (page with iframe) ===\n' + JSON.stringify(fromPopup));
    check(
      'popup: copies the main-document selection, not the iframe',
      Boolean(fromPopup?.ok && fromPopup.plain?.includes('$$O$$')),
      JSON.stringify(fromPopup)
    );
    await popup.close();
  } finally {
    await context.close();
  }
}

await buildE2eExtension();
const server = await serve();
try {
  await runWithoutExtension(server.url);
  await runWithExtension(server.url);
} finally {
  await server.close();
}

if (failures.length) {
  console.error(`\n${failures.length} check(s) failed`);
  process.exitCode = 1;
} else {
  console.log('\nAll checks passed');
}
