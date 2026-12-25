// PURPOSE: Smoke-test the production build of Soapway the way a visitor meets it: dist/ served from
//          a subfolder (/soapway/), in headless Chromium on the GPU. In parallel pages:
//          desktop (1280 x 800): first lesson joined with real mouse drags, Set, result; then whole
//          run to its end through the buttons, reload in the middle, workshop; extras: spent soap
//          stays spent over a reload, the Bath, the proof page; phone (390 x 844,
//          touch): real finger drags on the first lesson, nothing overflowing; Russian and Ukrainian
//          pages; no WebGL: a plain message. Every page: no error, no request outside the folder.
// USAGE:   npm run build && npm run smoke          (node scripts/smoke.mjs --dir <folder>: another build)
// OUTPUT:  one ASCII line per check ("ok  " or "FAIL"), then "smoke: PASS" or "smoke: FAIL"; exit 0 / 1.
// VERSION HISTORY:
//   1.0  2026-12-25  Initial release.
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { startServer } from './serve.mjs';

const root = join(import.meta.dirname, '..');
const at = process.argv.indexOf('--dir');
const dir = at > 0 ? resolve(process.argv[at + 1]) : join(root, 'dist');
const GPU = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];

let failed = false;
const check = (ok, msg) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${String(msg).replace(/[^\x20-\x7e]+/g, '?')}`);
  if (!ok) failed = true;
};

const server = await startServer({ dir });
const browser = await chromium.launch({ args: GPU });

async function open(name, { viewport = { width: 1280, height: 800 }, touch = false, locale = 'en-US', init, hash = '' } = {}) {
  const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1, locale, serviceWorkers: 'block' });
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const problems = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));
  page.on('request', (r) => !/^(data|blob):/.test(r.url()) && !r.url().startsWith(server.url) && problems.push(`outside: ${r.url()}`));
  page.on('response', (r) => r.status() >= 400 && problems.push(`status ${r.status()}: ${r.url()}`));
  await page.goto(server.url + hash, { waitUntil: 'load' });
  return { name, page, context, problems, done: async () => {
    check(problems.length === 0, `${name}: no errors, nothing outside the folder ${problems.join(' | ')}`);
    await context.close();
  } };
}

const phase = (page) => page.evaluate(() => window.__soapway.state()?.phase ?? null);
const waitPhase = (page, ...list) => page.waitForFunction((l) => l.includes(window.__soapway.state()?.phase), list);
const ready = (page) => page.waitForFunction(() => window.__soapway.state()?.phase === 'board' && window.__soapway.board() && window.__soapway.net());
const setEnabled = (page) => page.waitForFunction(() => {
  const b = document.querySelector('.btn.set');
  return b && !b.disabled && b.getAttribute('aria-disabled') !== 'true';
});
/** screen points of the pins, once the drop-in has had time to finish */
const pins = async (page) => {
  await page.waitForTimeout(900);
  return page.evaluate(() => window.__soapway.board().pins.map((p) => window.__soapway.toScreen(p)));
};
const overflow = (page) => page.evaluate(() => {
  const w = document.documentElement.clientWidth;
  const wide = [...document.querySelectorAll('#app button, #app h1, #app h2, #app p, #app .card')].filter((e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && getComputedStyle(e).visibility !== 'hidden' && (r.left < -1 || r.right > w + 1);
  });
  return [document.documentElement.scrollWidth > w ? 'page scrolls sideways' : '', ...wide.map((e) => e.className || e.tagName)].filter(Boolean);
});

/** Presses whatever moves the run on from the phase it is in. */
async function advance(page, steps) {
  const now = await phase(page);
  if (now === 'board') {
    await ready(page);
    await page.waitForTimeout(150);
    const reached = await page.evaluate(() => window.__soapway.solveNow());
    if (!reached) throw new Error('solveNow could not reach the best net');
    await setEnabled(page);
    await page.click('.btn.set');
    await waitPhase(page, 'result', 'lost');
    steps.push((await page.evaluate(() => window.__soapway.state().result.grade)));
  } else if (now === 'doors' || now === 'charm') {
    await page.locator('.pick').first().click();
  } else {
    await page.locator('.panel .btn:not(.price-tag):not([disabled]), .sheet .btn:not([disabled])').last().click();
  }
  await page.waitForFunction((p) => window.__soapway.state()?.phase !== p || p === 'board', now);
}

async function desktop() {
  const s = await open('desktop');
  const { page } = s;
  await page.locator('.title .btn.big').first().click();
  await ready(page);
  const p = await pins(page);
  check(p.length === 3, 'desktop: a first run opens on the three-pin lesson');
  for (const [a, b] of [[0, 1], [1, 2]]) {
    await page.mouse.move(p[a].x, p[a].y);
    await page.mouse.down();
    await page.mouse.move((p[a].x + p[b].x) / 2, (p[a].y + p[b].y) / 2, { steps: 4 });
    await page.mouse.move(p[b].x, p[b].y, { steps: 4 });
    await page.mouse.up();
  }
  check(await page.evaluate(() => window.__soapway.net().connected), 'desktop: two mouse drags join the pins');
  await setEnabled(page);
  await page.click('.btn.set');
  await waitPhase(page, 'result');
  check(await page.evaluate(() => window.__soapway.state().result.grade === 'perfect'), 'desktop: the soap finds the three-pin net by itself, graded perfect');
  await page.waitForTimeout(400);
  check((await overflow(page)).length === 0, `desktop: result fits ${await overflow(page)}`);
  const grades = [];
  let reloaded = false;
  for (let i = 0; i < 80 && !['won', 'lost'].includes(await phase(page)); i++) {
    if (!reloaded && (await page.evaluate(() => window.__soapway.state().step)) === 4 && (await phase(page)) === 'board') {
      reloaded = true;
      const before = await page.evaluate(() => JSON.stringify([window.__soapway.state().seed, window.__soapway.state().tank]));
      await page.reload({ waitUntil: 'load' });
      await page.locator('.title .btn.big').first().click();
      await ready(page);
      const after = await page.evaluate(() => JSON.stringify([window.__soapway.state().seed, window.__soapway.state().tank]));
      check(before === after, 'desktop: a reload in mid-run continues the same run');
    }
    await advance(page, grades);
  }
  check((await phase(page)) === 'won' && grades.length === 11, `desktop: best nets win the run (${await phase(page)}, boards after the first: ${grades.length})`);
  check(grades.every((g) => g === 'perfect'), `desktop: every solved board is perfect (${grades.join(' ')})`);
  check(reloaded, 'desktop: the reload was exercised');
  await page.waitForTimeout(500);
  const bank = await page.evaluate(() => window.__soapway.meta().bank);
  check(bank > 0, `desktop: pearls are banked (${bank})`);
  await page.locator('.end-row .btn').nth(1).click();
  await page.locator('.workshop .price-tag:not([disabled])').first().click();
  check((await page.evaluate(() => window.__soapway.meta().bank)) < bank, 'desktop: the workshop sells an upgrade');
  await page.keyboard.press('Escape');
  await s.done();
}

/** A burst is paid for even if the board is left and opened again; Bath and proof page open and close. */
async function extras() {
  const s = await open('extras', { hash: '#seed=4' });
  const { page } = s;
  await ready(page);
  await pins(page);
  await page.evaluate(() => window.__soapway.solveNow());
  await setEnabled(page);
  const tank = () => page.evaluate(() => window.__soapway.state().tank);
  const before = await tank();
  const mid = await page.evaluate(() => {
    const { nodes, films } = window.__soapway.net().snapshot;
    const long = films.map((f) => [f.a, f.b].map((id) => nodes.find((n) => n.id === id))).sort((p, q) => Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y) - Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y))[0];
    return window.__soapway.toScreen({ x: (long[0].x + long[1].x) / 2, y: (long[0].y + long[1].y) / 2 });
  });
  await page.mouse.click(mid.x, mid.y);
  await page.waitForFunction((t) => window.__soapway.state().tank < t, before);
  const paid = await tank();
  await page.goto(server.url, { waitUntil: 'load' });
  await page.reload({ waitUntil: 'load' });
  await page.locator('.title .btn.big').first().click();
  await ready(page);
  check(Math.abs((await tank()) - paid) < 1e-9 && paid < before, 'extras: a reload does not give spent soap back');
  await page.goto(`${server.url}#bath`, { waitUntil: 'load' });
  await page.reload({ waitUntil: 'load' });
  await page.locator('.bath-room').waitFor();
  await page.waitForTimeout(600);
  check((await overflow(page)).length === 0, 'extras: the Bath opens from its address');
  await page.goto(`${server.url}validation.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__validation?.done, null, { timeout: 60000 });
  check((await page.evaluate(() => window.__validation.failed)) === 0, 'extras: the proof page agrees with the published lengths');
  check((await overflow(page)).length === 0, 'extras: the proof page fits');
  await s.done();
}

async function phone() {
  const s = await open('phone', { viewport: { width: 390, height: 844 }, touch: true });
  const { page, context } = s;
  check((await overflow(page)).length === 0, `phone: title fits ${await overflow(page)}`);
  await page.locator('.title .btn.big').first().tap();
  await ready(page);
  const p = await pins(page);
  const cdp = await context.newCDPSession(page);
  const touch = (type, q) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: q ? [{ x: q.x, y: q.y }] : [] });
  for (const [a, b] of [[0, 1], [1, 2]]) {
    await touch('touchStart', p[a]);
    for (let i = 1; i <= 6; i++) await touch('touchMove', { x: p[a].x + ((p[b].x - p[a].x) * i) / 6, y: p[a].y + ((p[b].y - p[a].y) * i) / 6 });
    await touch('touchEnd');
  }
  check(await page.evaluate(() => window.__soapway.net().connected), 'phone: two finger drags join the pins');
  check((await overflow(page)).length === 0, `phone: board fits ${await overflow(page)}`);
  await setEnabled(page);
  // a tap on a film bursts it
  const mid = await page.evaluate(() => {
    const { nodes, films } = window.__soapway.net().snapshot;
    const [a, b] = [films[0].a, films[0].b].map((id) => nodes.find((n) => n.id === id));
    return window.__soapway.toScreen({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  });
  await touch('touchStart', mid);
  await touch('touchEnd');
  await page.waitForFunction(() => !window.__soapway.net().connected).then(() => check(true, 'phone: a tap bursts a film'), () => check(false, 'phone: a tap bursts a film'));
  await advance(page, []);
  await page.waitForTimeout(400);
  check((await overflow(page)).length === 0, `phone: result fits ${await overflow(page)}`);
  await s.done();
}

async function languages() {
  for (const [locale, lang] of [['ru-RU', 'ru'], ['uk-UA', 'uk']]) {
    const s = await open(lang, { viewport: { width: 390, height: 844 }, locale });
    await s.page.locator('.title .btn.big').first().waitFor();
    const got = await s.page.evaluate(() => [document.documentElement.lang, /[\u0400-\u04ff]/.test(document.querySelector('.title .btn.big').textContent)]);
    check(got[0] === lang && got[1], `${lang}: the page speaks it`);
    check((await overflow(s.page)).length === 0, `${lang}: title fits a phone ${await overflow(s.page)}`);
    await s.done();
  }
}

async function noWebgl() {
  const s = await open('no WebGL', { init: () => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return /webgl/.test(type) ? null : get.call(this, type, ...rest); };
  } });
  await s.page.locator('.broken').waitFor();
  check((await s.page.locator('.broken').innerText()).length > 20, 'no WebGL: a plain message says so');
  s.problems.splice(0, s.problems.length, ...s.problems.filter((p) => !/WebGL/i.test(p)));
  await s.done();
}

const guard = setTimeout(() => { console.log('FAIL the smoke test ran longer than 4 minutes\nsmoke: FAIL'); process.exit(1); }, 240000);
const parts = { desktop, extras, phone, languages, noWebgl };
await Promise.all(Object.entries(parts).map(([name, f]) => f().catch((e) => check(false, `${name}: ${e.message.split('\n')[0]}`))));
check(server.outside.length === 0, `no request outside /soapway/ ${server.outside.join(' ')}`);
await browser.close();
await server.close();
clearTimeout(guard);
console.log(`smoke: ${failed ? 'FAIL' : 'PASS'}`);
process.exit(failed ? 1 : 0);
