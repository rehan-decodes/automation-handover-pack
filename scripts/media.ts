// Real screenshots, the demo GIF and the social preview, with an invented bakery. Needs ffmpeg.
// npm run media
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const out = 'docs/media';
const file = 'tests/fixtures/bakery-orders.json';
const url = 'http://localhost:4341/automation-handover-pack/';
const server = await preview({ preview: { port: 4341, strictPort: true } });
const browser = await chromium.launch();
const context = await browser.newContext({ reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'] });
const tab = async (width: number, height: number) => {
  const page = await context.newPage();
  await page.setViewportSize({ width, height });
  await page.goto(url, { waitUntil: 'networkidle' });
  return page;
};

const page = await tab(1200, 860);
const tmp = mkdtempSync(join(tmpdir(), 'ahp-'));
const frames: string[] = [];
const frame = async (seconds: number) => {
  const name = `f${frames.length / 2}.png`;
  await page.screenshot({ path: join(tmp, name) });
  frames.push(`file '${name}'`, `duration ${seconds}`);
};
const to = (id: string, block: 'start' | 'center' = 'start') => page.locator(id).evaluate((n, block) => n.scrollIntoView({ block, behavior: 'instant' }), block);
const type = async (label: string, parts: string[], last: number) => {
  for (const part of parts) {
    await page.getByLabel(label).fill(part);
    await frame(part === parts.at(-1) ? last : 0.25);
  }
};
await frame(1.8);
await page.setInputFiles('#file', file);
await page.locator('#result').waitFor();
await frame(2.2);
await type('Contact', ['Omar', 'Omar, +1 555', 'Omar, +1 555 0100'], 1);
await to('#h-accounts');
await frame(1.4);
await type('Owner of Bakery Google', ['Sara', 'Sara, shop owner'], 1.2);
await to('#h-steps');
await frame(3);
await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
await page.getByRole('button', { name: 'Copy as Markdown' }).click();
await page.getByText('Copied.').waitFor();
await frame(2.6);
writeFileSync(join(tmp, 'list.txt'), [...frames, frames.at(-2)!].join('\n'));
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-i', 'list.txt', '-vf',
  'fps=10,scale=860:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=none', 'demo.gif'], { cwd: tmp });
writeFileSync(`${out}/demo.gif`, readFileSync(join(tmp, 'demo.gif')));

const big = await tab(1280, 800);
await big.screenshot({ path: `${out}/start.png` });
await big.setInputFiles('#file', file);
await big.locator('#result').waitFor();
await big.screenshot({ path: `${out}/pack.png` });
await big.setViewportSize({ width: 390, height: 844 });
await big.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
await big.screenshot({ path: `${out}/phone.png` });

// The printed page, on a white sheet the shape of A4.
const print = await tab(794, 1123);
await print.setInputFiles('#file', file);
await print.locator('#result').waitFor();
await print.getByLabel('Include the set-up list').uncheck();
await print.getByLabel('Contact').fill('Omar, +1 555 0100');
await print.getByLabel('Owner of Bakery Google').fill('Sara, shop owner');
await print.emulateMedia({ media: 'print' });
await print.evaluate(() => { document.body.style.cssText = 'background:#fff;padding:44px 48px'; });
const end = await print.locator('#page').evaluate((n) => n.getBoundingClientRect().bottom);
await print.screenshot({ path: `${out}/printed.png`, clip: { x: 0, y: 0, width: 794, height: Math.ceil(end) + 44 } });

// Social preview: a tangle of boxes on the left, the page a person can read on the right.
const font = (name: string) => `data:font/woff2;base64,${readFileSync(`public/fonts/${name}.woff2`, 'base64')}`;
const boxes = [[40, 70], [210, 30], [190, 170], [370, 90], [350, 240], [60, 260], [230, 330], [420, 370], [90, 420], [290, 470], [30, 550], [440, 520]] as const;
const lines = [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [4, 2], [5, 4], [5, 6], [6, 7], [7, 4], [8, 6], [6, 9], [9, 11], [10, 9], [8, 10], [11, 7], [1, 5], [0, 5]] as const;
const card = await browser.newPage({ viewport: { width: 1280, height: 640 } });
await card.setContent(`<style>
@font-face{font-family:B;src:url(${font('bricolage-grotesque')});font-weight:200 800}
@font-face{font-family:I;src:url(${font('inter')});font-weight:100 900}
*{box-sizing:border-box}body{margin:0;width:1280px;height:640px;background:#fafaf7;color:#0a0f0d;font-family:I;overflow:hidden;position:relative}
svg{position:absolute;left:10px;top:0}.p{position:absolute;left:600px;top:52px;width:620px;height:640px;background:#fff;border:1px solid #dfe4e0;box-shadow:0 30px 60px -30px rgb(10 15 13/35%);padding:40px 48px}
h1{font:800 37px/1.1 B;white-space:nowrap;letter-spacing:-.025em;margin:0 0 26px;border-bottom:3px solid #0a0f0d;padding-bottom:18px}
.r{display:flex;gap:16px;align-items:baseline;font-size:26px;margin:0 0 20px}.r i{flex:1;border-bottom:3px dotted #84908a}
ol{margin:26px 0 0;padding:22px 0 0 34px;border-top:3px solid #0a0f0d;font-size:25px;line-height:1.35}li{margin-bottom:12px}b.n{position:absolute;left:649px;bottom:48px;font:800 27px B;color:#047857}
</style>
<svg width="570" height="640" fill="none">${lines.map(([a, b]) => { const [x, y] = boxes[a], [u, v] = boxes[b]; return `<path d="M${x + 92} ${y + 28}C${x + 170} ${y + 28} ${u - 70} ${v + 28} ${u} ${v + 28}" stroke="#aeb7b2" stroke-width="3"/>`; }).join('')}${boxes.map(([x, y]) => `<rect x="${x}" y="${y}" width="92" height="56" rx="10" fill="#e4e8e5" stroke="#9aa59f" stroke-width="2.5"/>`).join('')}</svg>
<div class="p"><h1>When something goes wrong</h1><div class="r">Contact: <b>Omar</b><i></i></div><div class="r">Last tested:<i></i></div>
<ol><li><b>"Cake orders"</b> reads rows from Google Sheets.</li><li><b>"Warn the kitchen"</b> sends a message with Slack.</li></ol></div><b class="n">Automation Handover Pack</b>`);
await card.evaluate(() => document.fonts.ready);
await card.screenshot({ path: `${out}/social-preview.png` });
await browser.close();
await server.close();
process.exit(0);
