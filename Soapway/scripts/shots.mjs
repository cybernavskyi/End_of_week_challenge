// PURPOSE: Take the README pictures, the card and the clip from the production build.
// USAGE:   npm run build && node scripts/shots.mjs [--dir dist] [--only clip|card|stills]     (needs ffmpeg for the clip)
// OUTPUT:  docs/screenshots/{card.jpg, play.jpg, result.jpg, doors.jpg, phone.jpg, soapway.gif}
// VERSION HISTORY:
//   1.0  2026-12-25  Initial release.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { startServer } from './serve.mjs';

const root = join(import.meta.dirname, '..');
const arg = (name, fallback) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);
const only = arg('only', 'all');
const out = join(root, 'docs', 'screenshots');
const tmp = join(root, '.tmp', 'clip');
mkdirSync(out, { recursive: true });
const server = await startServer({ dir: resolve(root, arg('dir', 'dist')) });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });

const META = { theme: 'lagoon', runs: 3, bestStep: 12 };
async function open(viewport, { theme = META.theme, seed, scale = 1, touch = false } = {}) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch, locale: 'en-US' });
  const page = await context.newPage();
  await page.goto(server.url);
  await page.waitForFunction(() => window.__soapway);
  // a player who has been here before: no lessons, any theme
  await page.evaluate((t) => {
    const meta = { ...window.__soapway.meta(), runs: 3, bestStep: 12, theme: t, themes: ['lagoon', 'sherbet', 'meadow', 'dusk'] };
    localStorage.setItem('soapway.meta', JSON.stringify(meta));
  }, theme);
  await page.goto(`${server.url}?x=${seed}#seed=${seed}`);
  await page.waitForFunction(() => window.__soapway?.state()?.phase === 'board' && window.__soapway.board() && window.__soapway.net());
  await page.waitForTimeout(1300);
  return page;
}
const board = (page) => page.waitForFunction(() => window.__soapway.state().phase === 'board' && window.__soapway.net() && window.__soapway.board());
async function solveOn(page, step, want) {
  for (let i = 0; i < 90; i++) {
    const s = await page.evaluate(() => { const q = window.__soapway.state(); return { phase: q.phase, step: q.step, doors: q.doors.map((d) => d.kind) }; });
    if (s.phase === 'board' && s.step >= step) { await board(page); await page.waitForTimeout(1500); return; }
    if (s.phase === 'board') {
      await board(page);
      await page.waitForTimeout(100);
      await page.evaluate(() => window.__soapway.solveNow());
      await page.waitForFunction(() => { const b = document.querySelector('.btn.set'); return b && !b.disabled && b.getAttribute('aria-disabled') !== 'true'; });
      await page.click('.btn.set');
      await page.waitForFunction(() => window.__soapway.state().phase !== 'board');
    } else if (s.phase === 'doors') {
      const i = Math.max(0, s.doors.indexOf(want));
      await page.locator('.pick').nth(i).click();
    } else if (s.phase === 'charm') await page.locator('.pick').first().click();
    else await page.locator('.panel .btn:not(.price-tag):not([disabled]), .sheet .btn:not([disabled])').last().click();
    await page.waitForTimeout(60);
  }
}
const jpg = (page, name) => page.screenshot({ path: join(out, name), type: 'jpeg', quality: 86 });
const settle = (page) => page.waitForFunction(() => window.__soapway.net().settled);

/** The films of the best net as pin and film drags cannot be read off simply, so a hand follows a nearest-first tree. */
const plan = (page) => page.evaluate(() => {
  const w = window.__soapway;
  const pins = w.board().pins.filter((p) => p.kind === 'pin');
  const inn = [pins[0]];
  const rest = pins.slice(1);
  const pairs = [];
  while (rest.length) {
    let best = null;
    for (const a of inn) for (const b of rest) { const d = Math.hypot(a.x - b.x, a.y - b.y); if (!best || d < best.d) best = { a, b, d }; }
    pairs.push([w.toScreen(best.a), w.toScreen(best.b)]);
    inn.push(best.b);
    rest.splice(rest.indexOf(best.b), 1);
  }
  return pairs;
});
async function drag(page, a, b, steps, pause) {
  await page.mouse.move(a.x, a.y, { steps: 4 });
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const e = t * t * (3 - 2 * t);
    await page.mouse.move(a.x + (b.x - a.x) * e, a.y + (b.y - a.y) * e);
    await page.waitForTimeout(16);
  }
  await page.mouse.up();
  await page.waitForTimeout(pause);
}

if (only === 'all' || only === 'stills' || only === 'card') {
  const card = await open({ width: 1200, height: 675 }, { theme: 'lagoon', seed: 7 });
  await solveOn(card, 7, 'thorns');
  await card.evaluate(() => window.__soapway.solveNow());
  await card.waitForTimeout(500);
  await settle(card);
  await jpg(card, 'card.jpg');
}
if (only === 'all' || only === 'stills') {
  const play = await open({ width: 1280, height: 800 }, { theme: 'sherbet', seed: 12 });
  await solveOn(play, 5, 'pearls');
  for (const [a, b] of (await plan(play)).slice(0, 4)) await drag(play, a, b, 8, 120);
  await jpg(play, 'play.jpg');
  const doors = await open({ width: 1280, height: 800 }, { theme: 'meadow', seed: 21 });
  await solveOn(doors, 6, 'plain');
  await doors.evaluate(() => window.__soapway.solveNow());
  await settle(doors);
  await doors.waitForTimeout(500);
  await doors.click('.btn.set');
  await doors.waitForTimeout(1800);
  await jpg(doors, 'result.jpg');
  await doors.locator('.sheet .btn').click();
  await doors.waitForTimeout(900);
  await jpg(doors, 'doors.jpg');
  const phone = await open({ width: 390, height: 844 }, { theme: 'dusk', seed: 33, scale: 2, touch: true });
  await solveOn(phone, 6, 'thorns');
  await phone.evaluate(() => window.__soapway.solveNow());
  await phone.waitForTimeout(500);
  await settle(phone);
  await jpg(phone, 'phone.jpg');
}
if (only === 'all' || only === 'clip') {
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  const page = await open({ width: 960, height: 540 }, { theme: 'lagoon', seed: Number(arg('seed', 7)) });
  await solveOn(page, Number(arg('step', 5)), 'plain');
  const pairs = await plan(page);
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    frames.push({ data, t: metadata.timestamp });
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {}); // the last frame can arrive after the page closed
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: 960, maxHeight: 540 });
  for (const [a, b] of pairs) await drag(page, a, b, 9, 260);
  await settle(page).catch(() => {});
  await page.waitForTimeout(500);
  await page.click('.btn.set', { force: true });
  await page.waitForTimeout(3000);
  await cdp.send('Page.stopScreencast');
  const list = frames.map((f, i) => {
    const name = `f${String(i).padStart(4, '0')}.jpg`;
    writeFileSync(join(tmp, name), Buffer.from(f.data, 'base64'));
    const next = frames[i + 1];
    return `file '${name}'\nduration ${(next ? next.t - f.t : 0.05).toFixed(4)}`;
  });
  writeFileSync(join(tmp, 'list.txt'), list.join('\n'));
  const width = Number(arg('width', 720));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-i', 'list.txt', '-vf',
    `fps=${arg('fps', 13)},scale=${width}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=${arg('colors', 96)}:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`,
    join(out, 'soapway.gif')], { cwd: tmp });
  console.log(`clip: ${frames.length} frames, ${(frames.at(-1).t - frames[0].t).toFixed(1)} s`);
}
await browser.close();
await server.close();
console.log('shots: done');
