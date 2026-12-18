// PURPOSE: Take the README's pictures and the frames of its clip from a production build, served
//          from a copy under /unfold/ in headless Chromium on the GPU.
// USAGE:   node scripts/shots.mjs [--dir dist] [--only card|views|sheets|clip]
//          then, for the clip (ffmpeg on PATH):
//            ffmpeg -y -framerate 12 -i .tmp/shots/frames/f%04d.png -vf "palettegen=max_colors=128:stats_mode=diff" .tmp/shots/palette.png
//            ffmpeg -y -framerate 12 -i .tmp/shots/frames/f%04d.png -i .tmp/shots/palette.png -lavfi "paletteuse=dither=none:diff_mode=rectangle" docs/screenshots/unfold.gif
// OUTPUT:  docs/screenshots/card.jpg (1200 x 675), open.jpg, cutting.jpg, phone.jpg, sheet-plain.png,
//          sheet-neon.png, and .tmp/shots/frames/f0000.png onwards (960 x 540). One ASCII line each.
// VERSION HISTORY:
//   1.0  2026-12-18  Initial release.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { startServer } from './serve.mjs';

const root = join(import.meta.dirname, '..');
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const dir = resolve(root, arg('dir', 'dist'));
const only = arg('only', '');
const out = join(root, 'docs', 'screenshots');
const frames = join(root, '.tmp', 'shots', 'frames');
mkdirSync(out, { recursive: true });

const GPU_ARGS = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];
const server = await startServer({ dir });
const browser = await chromium.launch({ headless: true, args: GPU_ARGS });

const ready = (page) => page.waitForFunction(() => window.__unfold !== undefined && window.__unfold.frames() > 2);
const folded = (page, target) => page.waitForFunction((t) => Math.abs(window.__unfold.drawnFold() - t) < 0.005, target, { timeout: 15000 });
const say = (name) => console.log(`wrote ${name}`);
/** Wait until a ready-made net has been cut to its last edge. */
const settle = (page) => page.waitForFunction(() => !window.__unfold.busy(), null, { timeout: 5000 });

/** Click the middle of an edge as drawn. */
async function clickEdge(page, edgeId) {
  const p = await page.evaluate((e) => {
    const at = window.__unfold.edge(e);
    const box = document.getElementById('view').getBoundingClientRect();
    return at ? [box.left + at[0], box.top + at[1]] : null;
  }, edgeId);
  if (p) await page.mouse.click(p[0], p[1]);
  return p !== null;
}

try {
  if (!only || only === 'card' || only === 'views') {
    const context = await browser.newContext({ viewport: { width: 1200, height: 675 }, deviceScaleFactor: 1, locale: 'en-US' });
    const page = await context.newPage();
    // the card: a dodecahedron caught half open
    await page.goto(`${server.url}#s=dodecahedron`, { waitUntil: 'load' });
    await ready(page);
    await page.click('#classic');
    await settle(page);
    await folded(page, 1);
    await page.locator('#fold').fill('0.5');
    await folded(page, 0.5);
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(out, 'card.jpg'), type: 'jpeg', quality: 86 });
    say('docs/screenshots/card.jpg');
    if (only !== 'card') {
      // open flat
      await page.locator('#fold').fill('1');
      await folded(page, 1);
      await page.waitForTimeout(300);
      await page.screenshot({ path: join(out, 'open.jpg'), type: 'jpeg', quality: 86 });
      say('docs/screenshots/open.jpg');
      // cutting by hand: an icosahedron with a few edges cut
      await page.goto('about:blank');
      await page.goto(`${server.url}#s=icosahedron`, { waitUntil: 'load' });
      await ready(page);
      await page.waitForTimeout(600);
      let made = 0;
      for (let e = 0; e < 30 && made < 5; e++) {
        const before = (await page.evaluate(() => window.__unfold.state())).cuts.length;
        await clickEdge(page, e);
        await page.waitForTimeout(150);
        if ((await page.evaluate(() => window.__unfold.state())).cuts.length > before) made++;
      }
      await page.mouse.move(600, 640);
      await page.waitForTimeout(400);
      await page.screenshot({ path: join(out, 'cutting.jpg'), type: 'jpeg', quality: 86 });
      say('docs/screenshots/cutting.jpg');
    }
    await context.close();
  }

  if (!only || only === 'views') {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-US' });
    const page = await context.newPage();
    await page.goto(`${server.url}#s=cuboctahedron`, { waitUntil: 'load' });
    await ready(page);
    await page.tap('#classic');
    await settle(page);
    await folded(page, 1);
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(out, 'phone.jpg'), type: 'jpeg', quality: 84 });
    say('docs/screenshots/phone.jpg');
    await context.close();
  }

  if (!only || only === 'sheets') {
    const context = await browser.newContext({ viewport: { width: 1200, height: 675 }, locale: 'en-US' });
    const page = await context.newPage();
    await page.goto(`${server.url}#s=truncated-icosahedron`, { waitUntil: 'load' });
    await ready(page);
    await page.click('#classic');
    await settle(page);
    for (const style of ['plain', 'neon']) {
      await page.locator(`input[name="style"][value="${style}"]`).check({ force: true });
      const sheet = await page.evaluate(() => {
        const s = window.__unfold.sheet();
        return { svg: s.svg, w: s.widthMm, h: s.heightMm };
      });
      const sheetPage = await context.newPage();
      const width = 900;
      const height = Math.round((width * sheet.h) / sheet.w);
      await sheetPage.setViewportSize({ width, height });
      await sheetPage.setContent(`<style>html,body{margin:0;background:#fff}svg{display:block;width:${width}px;height:${height}px}</style>${sheet.svg}`);
      await sheetPage.screenshot({ path: join(out, `sheet-${style}.png`) });
      await sheetPage.close();
      say(`docs/screenshots/sheet-${style}.png`);
    }
    await context.close();
  }

  if (!only || only === 'clip') {
    rmSync(frames, { recursive: true, force: true });
    mkdirSync(frames, { recursive: true });
    const context = await browser.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1, locale: 'en-US' });
    const page = await context.newPage();
    await page.goto(`${server.url}#s=cube`, { waitUntil: 'load' });
    await ready(page);
    let n = 0;
    const started = Date.now();
    /** Take frames for `ms`, 12 a second by the clock. */
    const roll = async (ms) => {
      const until = Date.now() + ms;
      while (Date.now() < until) {
        const due = started + (n * 1000) / 12;
        const wait = due - Date.now();
        if (wait > 0) await page.waitForTimeout(wait);
        writeFileSync(join(frames, `f${String(n).padStart(4, '0')}.png`), await page.screenshot({ type: 'png' }));
        n++;
      }
    };
    await roll(700);
    // cut the cube by hand: whichever edges answer, until it opens
    for (let pass = 0; pass < 6; pass++) {
      for (let e = 0; e < 12; e++) {
        const s = await page.evaluate(() => window.__unfold.state());
        if (s.isNet) break;
        if (s.cuts.includes(e)) continue;
        if (await clickEdge(page, e)) await roll(330);
      }
    }
    await roll(3000);
    await page.click('[data-solid="dodecahedron"]');
    await roll(900);
    await page.click('#classic');
    await roll(4200);
    await page.click('[data-solid="truncated-icosahedron"]');
    await roll(700);
    await page.click('#shuffle');
    await roll(4400);
    console.log(`wrote ${n} frames to .tmp/shots/frames`);
    await context.close();
  }
} finally {
  await browser.close();
  await server.close();
}
