import * as esbuild from 'esbuild';
import {
  cpSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

mkdirSync('dist', { recursive: true });

await esbuild.build({
  entryPoints: ['src/content/content.js'],
  bundle: true,
  outfile: 'dist/content.js',
  format: 'iife',
  target: ['chrome111'],
  logLevel: 'info',
});

await esbuild.build({
  entryPoints: ['src/options/options.js'],
  bundle: true,
  outfile: 'dist/options.js',
  format: 'iife',
  target: ['chrome111'],
  logLevel: 'info',
});

await esbuild.build({
  entryPoints: ['src/background/sw.js'],
  bundle: true,
  outfile: 'dist/sw.js',
  format: 'iife',
  target: ['chrome111'],
  logLevel: 'info',
});

const releaseDir = 'release';
rmSync(releaseDir, { recursive: true, force: true });
mkdirSync(join(releaseDir, 'icons'), { recursive: true });

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const version = typeof pkg.version === 'string' ? pkg.version : '0.0.0';

writeFileSync(
  join(releaseDir, 'manifest.json'),
  JSON.stringify(
    {
      manifest_version: 3,
      name: 'LaTeX Copy Selection',
      version,
      description:
        'Copy text selections with KaTeX/MathJax formulas as portable LaTeX ($...$ / $$...$$).',
      permissions: ['storage', 'activeTab', 'tabs'],
      background: {
        service_worker: 'sw.js',
      },
      action: {
        default_title: 'LaTeX Copy Selection',
        default_popup: 'options.html',
        default_icon: {
          '16': 'icons/icon16.png',
          '32': 'icons/icon32.png',
          '48': 'icons/icon48.png',
        },
      },
      options_ui: {
        page: 'options.html',
        open_in_tab: false,
      },
      content_scripts: [
        {
          matches: ['<all_urls>'],
          js: ['content.js'],
          run_at: 'document_start',
          all_frames: true,
        },
      ],
      icons: {
        '16': 'icons/icon16.png',
        '32': 'icons/icon32.png',
        '48': 'icons/icon48.png',
        '128': 'icons/icon128.png',
      },
    },
    null,
    2
  ) + '\n'
);

cpSync('dist/content.js', join(releaseDir, 'content.js'));
cpSync('dist/options.js', join(releaseDir, 'options.js'));
cpSync('dist/sw.js', join(releaseDir, 'sw.js'));
cpSync('src/options/options.css', join(releaseDir, 'options.css'));
cpSync('LICENSE', join(releaseDir, 'LICENSE'));
cpSync(join('packaging', 'ИНСТРУКЦИЯ.txt'), join(releaseDir, 'ИНСТРУКЦИЯ.txt'));

const optionsHtml = readFileSync('src/options/options.html', 'utf8').replace(
  'src="../../dist/options.js"',
  'src="options.js"'
);
writeFileSync(join(releaseDir, 'options.html'), optionsHtml);

for (const size of [16, 32, 48, 128]) {
  cpSync(`icons/icon${size}.png`, join(releaseDir, 'icons', `icon${size}.png`));
}

writeFileSync(
  join(releaseDir, 'INSTALL.txt'),
  [
    `LaTeX Copy Selection v${version}`,
    '',
    'Подробная инструкция на русском (русифицированный Chrome):',
    '  откройте файл  ИНСТРУКЦИЯ.txt  в этой же папке.',
    '',
    'Кратко / Quick install:',
    '1. chrome://extensions',
    '2. Включите «Режим разработчика» / Developer mode',
    '3. «Загрузить распакованное расширение» / Load unpacked',
    '4. Выберите ЭТУ папку (где лежит manifest.json)',
    '',
    'Использование: выделить текст с формулами → значок расширения → Copy',
    '(или Ctrl+C) → вставить.',
    '',
    `Версия пакета: ${version} (должна совпадать с chrome://extensions).`,
    '',
  ].join('\n')
);

console.log('Build complete → dist/');
console.log('Release folder ready → release/  (Load unpacked this folder)');
