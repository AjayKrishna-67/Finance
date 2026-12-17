// Renders the Vishwa logo ("VS" over a double rule) to the PNG files the app needs.
// Usage: node scripts/make-icons.mjs [output folder]   (default: assets)
// Needs Google Chrome. Set CHROME_PATH if it is not in the default place.
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const CHROME = process.env.CHROME_PATH ?? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const OUT = resolve(process.argv[2] ?? 'assets');

const INK = '#1A2250';
const LETTERS = '#FCFDFB';
const TEAL = '#7FD6C2';

// `logo` is the width of the rule as a fraction of the canvas.
const ICONS = [
  { file: 'icon.png', size: 1024, logo: 0.6, ground: INK, letters: LETTERS, rule: TEAL },
  { file: 'adaptive-icon.png', size: 1024, logo: 0.44, ground: 'transparent', letters: LETTERS, rule: TEAL },
  { file: 'splash-icon.png', size: 512, logo: 0.62, ground: 'transparent', letters: LETTERS, rule: TEAL },
  { file: 'notification-icon.png', size: 96, logo: 0.84, ground: 'transparent', letters: '#FFFFFF', rule: '#FFFFFF', line: 0.09 },
];

function page({ size, logo, ground, letters, rule, line = 0.048 }) {
  const w = size * logo;
  const thickness = Math.round(w * line);
  const gap = Math.round(w * Math.max(0.05, line * 0.8));
  return `<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anek+Latin:wdth,wght@75..125,300..800&display=block">
<style>
  html, body { margin: 0; width: ${size}px; height: ${size}px; background: ${ground}; overflow: hidden; }
  body { display: flex; align-items: center; justify-content: center; }
  .mark { width: ${w}px; display: flex; flex-direction: column; align-items: center; }
  svg { display: block; width: 100%; overflow: visible; }
  .line { width: 100%; height: ${thickness}px; background: ${rule}; margin-top: ${gap}px; }
  .first { margin-top: ${Math.round(w * 0.1)}px; }
</style>
<div class="mark"><svg id="s"><text id="t" fill="${letters}" font-family="Anek Latin" font-weight="800"
  font-size="100" style="font-stretch:100%" letter-spacing="1">VS</text></svg>
<div class="line first"></div><div class="line"></div></div>
<script>
  // Crop to the real outline of the letters so the mark is centred by ink, not by font metrics.
  document.fonts.load('800 100px "Anek Latin"', 'VS').then((f) => {
    if (!f.length) { document.body.innerHTML = ''; return; }
    const c = document.createElement('canvas').getContext('2d');
    c.font = '800 100px "Anek Latin"'; c.letterSpacing = '1px';
    const m = c.measureText('VS');
    const x = -m.actualBoundingBoxLeft, y = -m.actualBoundingBoxAscent;
    const right = m.actualBoundingBoxRight, h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    document.getElementById('s').setAttribute('viewBox', [x, y, right - x, h].join(' '));
  });
</script>`;
}

mkdirSync(OUT, { recursive: true });
const work = mkdtempSync(join(tmpdir(), 'vishwa-icons-'));
try {
  await Promise.all(
    ICONS.map(async (icon, i) => {
      const html = join(work, `${i}.html`);
      writeFileSync(html, page(icon));
      await run(CHROME, [
        '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
        '--force-device-scale-factor=1', '--default-background-color=00000000',
        '--virtual-time-budget=10000', `--user-data-dir=${join(work, `profile-${i}`)}`,
        `--window-size=${icon.size},${icon.size}`, `--screenshot=${join(OUT, icon.file)}`,
        pathToFileURL(html).href,
      ], { timeout: 45000 });
      console.log(`${icon.file} ${icon.size}x${icon.size}`);
    }),
  );
} finally {
  try { rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* Chrome may still hold a file */ }
}
