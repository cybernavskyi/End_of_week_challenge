// PURPOSE: Smoke-test the production build of Unfold the way a visitor meets it: dist/ served from
//          a subfolder (/unfold/), in headless Chromium on the GPU. Desktop (1280 x 800): no page
//          error, console error or request outside the folder; frames drawn and cyan edges on the
//          canvas; a click on an edge cuts it and a drag does not; a refused cut changes nothing;
//          Classic opens the solid and the drawn fold follows; the sheet preview has one polygon
//          per face; the address restores the net after a reload; a cut edge rejoins; Shuffle,
//          the other solids, the fold slider, the paper and style switches, Save SVG, the
//          gallery of nets, the link button, the sound button, Print (with the print window
//          stood in for) and the sheet alone in print media.
//          Phone (390 x 844, touch): nothing overflowing sideways, the stage keeps its height, a
//          finger tap cuts an edge, Classic opens, the sheet panel opens. No WebGL: the plain
//          message, no page error, and the sheet still builds. Everything is read through
//          window.__unfold.
// USAGE:   npm run build && npm run smoke          (node scripts/smoke.mjs --dir <folder>: another build;
//          --engine firefox|webkit: the same checks in another engine, which the gate does not run)
// OUTPUT:  one ASCII line per check ("ok  " or "FAIL"), then "smoke: PASS" or "smoke: FAIL";
//          exit 0 / 1. Limits on time are wide on purpose, so a busy machine does not fail the run.
// VERSION HISTORY:
//   1.0  2026-12-18  Initial release.
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { inflateSync } from 'node:zlib';
import { chromium, firefox, webkit } from 'playwright';
import { startServer } from './serve.mjs';

const root = join(import.meta.dirname, '..');
const GPU_ARGS = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];
const LIMITS = { bootMs: 20000, foldMs: 12000, totalMs: 180000 };

const ascii = (text) => String(text).replace(/[^\x20-\x7e]+/g, '?');
let failed = false;
const check = (ok, msg) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${ascii(msg)}`);
  if (!ok) failed = true;
};
const note = (msg) => console.log(`     ${ascii(msg)}`);

const dirArg = process.argv.indexOf('--dir');
const dir = dirArg > 0 ? resolve(process.argv[dirArg + 1]) : join(root, 'dist');
const engineArg = process.argv.indexOf('--engine');
const engineName = engineArg > 0 ? process.argv[engineArg + 1] : 'chromium';
const engine = { chromium, firefox, webkit }[engineName];
if (!engine) throw new Error('unknown engine');
// Playwright's WebKit build for Windows shows any WebGL canvas empty once its drawing buffer has
// been resized, a bare page that paints every frame included (observed 2026-12-18, WebKit 27.2),
// so the two checks of the picture after a resize are not made there.
const RESIZE_OK = !(engineName === 'webkit' && process.platform === 'win32');

/** Decode an 8-bit RGB or RGBA PNG (what a screenshot is) to { width, height, channels, data }. */
function decodePng(buffer) {
  let pos = 8;
  let width = 0;
  let height = 0;
  let channels = 4;
  const parts = [];
  while (pos < buffer.length) {
    const size = buffer.readUInt32BE(pos);
    const type = buffer.toString('latin1', pos + 4, pos + 8);
    const body = buffer.subarray(pos + 8, pos + 8 + size);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      channels = body[9] === 2 ? 3 : 4;
    } else if (type === 'IDAT') parts.push(body);
    pos += size + 12;
  }
  const raw = inflateSync(Buffer.concat(parts));
  const stride = width * channels;
  const data = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? data[y * stride + x - channels] : 0;
      const b = y > 0 ? data[(y - 1) * stride + x] : 0;
      const c = x >= channels && y > 0 ? data[(y - 1) * stride + x - channels] : 0;
      let value = line[x];
      if (filter === 1) value += a;
      else if (filter === 2) value += b;
      else if (filter === 3) value += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        value += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      data[y * stride + x] = value & 255;
    }
  }
  return { width, height, channels, data };
}

/** The share of the canvas's pixels that are neon cyan and neon magenta. */
async function neon(page) {
  const png = decodePng(await page.locator('#view').screenshot());
  let cyan = 0;
  let magenta = 0;
  const n = png.width * png.height;
  for (let i = 0; i < n; i++) {
    const r = png.data[i * png.channels];
    const g = png.data[i * png.channels + 1];
    const b = png.data[i * png.channels + 2];
    if (b > 170 && g > 170 && r < g - 40) cyan++;
    if (r > 170 && b > 150 && g < r - 60) magenta++;
  }
  return { cyan: cyan / n, magenta: magenta / n };
}

/** a page on the served build, with everything that should not happen collected */
async function open(browser, url, base, { viewport, touch = false, init } = {}) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: touch ? 2 : 1,
    isMobile: touch && engineName !== 'firefox', // Firefox has no mobile emulation
    hasTouch: touch,
    reducedMotion: 'no-preference',
    serviceWorkers: 'block',
    acceptDownloads: true,
    locale: 'en-US',
  });
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (error) => problems.push(`page error: ${error?.message ?? error}`));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console error: ${message.text()}`);
  });
  page.on('request', (request) => {
    const u = request.url();
    if (!u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('blob:')) problems.push(`request outside the folder: ${u}`);
  });
  page.on('requestfailed', (request) => problems.push(`request failed: ${request.url()}`));
  page.on('response', (response) => {
    if (response.status() >= 400) problems.push(`status ${response.status()}: ${response.url()}`);
  });
  await page.goto(url, { waitUntil: 'load', timeout: LIMITS.bootMs });
  await page.waitForFunction(() => window.__unfold !== undefined, null, { timeout: LIMITS.bootMs });
  return { context, page, problems };
}

const state = (page) => page.evaluate(() => window.__unfold.state());
/** Wait until a ready-made net has been cut to its last edge. */
const settle = (page) => page.waitForFunction(() => !window.__unfold.busy(), null, { timeout: 5000 });
const waitFold = (page, target) =>
  page.waitForFunction((t) => Math.abs(window.__unfold.drawnFold() - t) < 0.01, target, { timeout: LIMITS.foldMs }).then(
    () => true,
    () => false,
  );

/** Where an edge is on the page, or null. Only edges clear of the overlays at the stage's rim. */
async function edgePoint(page, edgeId) {
  return page.evaluate((e) => {
    const p = window.__unfold.edge(e);
    if (!p) return null;
    const box = document.getElementById('view').getBoundingClientRect();
    if (p[0] < 30 || p[1] < 90 || p[0] > box.width - 30 || p[1] > box.height - 80) return null;
    return [box.left + p[0], box.top + p[1]];
  }, edgeId);
}

/** Tap edges until one answers; returns the edge that changed the cuts, or -1. */
async function tapSomeEdge(page, edges, tap, want) {
  for (const e of edges) {
    const before = await state(page);
    if (before.cuts.includes(e) !== want) continue;
    const p = await edgePoint(page, e);
    if (!p) continue;
    await tap(p[0], p[1]);
    await page.waitForTimeout(120);
    const after = await state(page);
    if (after.cuts.includes(e) !== before.cuts.includes(e)) return e;
    if (after.cuts.length !== before.cuts.length) return -2; // another edge answered
  }
  return -1;
}

const killer = setTimeout(() => {
  console.log('FAIL the run took too long');
  console.log('smoke: FAIL');
  process.exit(1);
}, LIMITS.totalMs);

const server = await startServer({ dir });
const browser = await engine.launch({ headless: true, args: engineName === 'chromium' ? GPU_ARGS : [] });
note(`engine: ${engineName} ${browser.version()}`);
try {
  // ---------- desktop ----------
  {
    const { context, page, problems } = await open(browser, server.url, server.url, { viewport: { width: 1280, height: 800 } });
    const renderer = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      return gl && ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
    });
    note(`renderer: ${renderer}`);
    check(await page.evaluate(() => window.__unfold.webgl), 'desktop: the view started on WebGL');
    const first = await state(page);
    check(first.solidId === 'cube' && first.cuts.length === 0 && !first.isNet && first.needed === 7, 'desktop: opens on the closed cube, 7 cuts needed');

    const f0 = await page.evaluate(() => window.__unfold.frames());
    await page.waitForTimeout(1000);
    const f1 = await page.evaluate(() => window.__unfold.frames());
    check(f1 - f0 >= 10, `desktop: frames are drawn (${f1 - f0} in 1 s)`);
    const closed = await neon(page);
    check(closed.cyan > 0.0005, `desktop: cyan edges on the canvas (${(closed.cyan * 100).toFixed(2)}% of pixels)`);

    // a drag turns the solid and cuts nothing
    await page.mouse.move(640, 420);
    await page.mouse.down();
    await page.mouse.move(760, 470, { steps: 8 });
    await page.mouse.up();
    check((await state(page)).cuts.length === 0, 'desktop: a drag cuts nothing');

    // a click on an edge cuts it
    const all = [...Array(12).keys()];
    const click = (x, y) => page.mouse.click(x, y);
    const cut = await tapSomeEdge(page, all, click, false);
    check(cut >= 0, `desktop: a click on an edge cuts that edge (edge ${cut})`);
    await page.waitForTimeout(300);
    const one = await neon(page);
    check(one.magenta > 0.0002, `desktop: the cut edge is magenta (${(one.magenta * 100).toFixed(2)}% of pixels)`);
    check((await page.locator('#status').innerText()).includes('6 more cuts'), 'desktop: the status counts the cuts left');
    check(/#s=cube&c=[0-9a-z]+$/.test(page.url()), 'desktop: the address holds the cut');
    // and a second click rejoins it
    const back = await tapSomeEdge(page, [cut], click, true);
    check(back === cut && (await state(page)).cuts.length === 0, 'desktop: a click on a cut edge rejoins it');

    // Classic opens the cube
    await page.click('#classic');
    await settle(page);
    const net = await state(page);
    check(net.isNet && net.cuts.length === 7 && net.fold === 1 && net.overlapping === 0, 'desktop: Classic makes a net of 7 cuts with no overlap');
    check(await waitFold(page, 1), 'desktop: the solid opens flat');
    check((await page.locator('#preview polygon.face').count()) === 6, 'desktop: the sheet preview has 6 faces');
    check((await page.locator('#print').isEnabled()) && (await page.locator('#save').isEnabled()), 'desktop: Print and Save SVG are on');
    check(await page.locator('#print').evaluate((b) => { const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight; }), 'desktop: Print is in sight without scrolling');
    // a window resize must not blank the canvas
    if (RESIZE_OK) {
      await page.setViewportSize({ width: 1180, height: 760 });
      await page.waitForTimeout(400);
      const afterResize = await neon(page);
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.waitForTimeout(300);
      check(afterResize.cyan > 0.0005 && afterResize.magenta > 0.0005, 'desktop: the net is still drawn after the window changed size');
    } else note('skipped: the picture after a resize (this engine build loses any WebGL canvas that is resized)');
    const sheet = await page.evaluate(() => {
      const s = window.__unfold.sheet();
      return s && { w: s.widthMm, h: s.heightMm, edge: s.edgeMm, tabs: s.tabCount, faces: s.faceCount, paper: s.paper, style: s.style };
    });
    check(sheet && sheet.paper === 'letter' && sheet.tabs === 7 && sheet.faces === 6 && sheet.edge > 30, `desktop: the sheet is Letter, 7 tabs, edge ${sheet?.edge?.toFixed(1)} mm`);

    // a fold of the net cannot be cut
    const joined = all.filter((e) => !net.cuts.includes(e));
    let refused = false;
    for (const e of joined) {
      const p = await edgePoint(page, e);
      if (!p) continue;
      await page.mouse.click(p[0], p[1]);
      await page.waitForTimeout(150);
      const after = await state(page);
      refused = after.cuts.length === 7 && (await page.locator('#status').innerText()).includes('fall off');
      break;
    }
    check(refused, 'desktop: cutting a fold of the net is refused and said');

    // the fold slider
    await page.locator('#fold').fill('0.5');
    check(Math.abs((await state(page)).fold - 0.5) < 0.01 && (await waitFold(page, 0.5)), 'desktop: the slider folds the net half way');
    await page.locator('#fold').fill('1');
    await waitFold(page, 1);

    // the switches
    const plain = await page.evaluate(() => window.__unfold.sheet().svg);
    await page.locator('input[name="style"][value="neon"]').check({ force: true });
    await page.locator('input[name="paper"][value="a4"]').check({ force: true });
    const neonSheet = await page.evaluate(() => {
      const s = window.__unfold.sheet();
      return { svg: s.svg, paper: s.paper, style: s.style, w: s.widthMm, h: s.heightMm };
    });
    check(neonSheet.paper === 'a4' && neonSheet.style === 'neon' && neonSheet.svg !== plain && Math.min(neonSheet.w, neonSheet.h) === 210, 'desktop: A4 and Neon change the sheet');

    // Save SVG
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), page.click('#save')]);
    const saved = await readFile(await download.path(), 'utf8');
    check(download.suggestedFilename() === 'unfold-cube-a4-neon.svg' && saved.includes('<svg') && (saved.match(/class="face"/g) ?? []).length === 6 && !/NaN|undefined/.test(saved), 'desktop: Save SVG gives a file with 6 faces');

    // Print: the sheet alone, at the paper's size (the print window itself is stood in for)
    await page.evaluate(() => {
      window.__printed = 0;
      window.print = () => {
        window.__printed++;
        window.dispatchEvent(new Event('beforeprint'));
      };
    });
    await page.click('#print');
    const printed = await page.evaluate(() => ({
      calls: window.__printed,
      hosts: document.querySelectorAll('#unfold-print-sheet').length,
      faces: document.querySelectorAll('#unfold-print-sheet polygon.face').length,
    }));
    await page.emulateMedia({ media: 'print' });
    const onPaper = await page.evaluate(() => {
      const host = document.getElementById('unfold-print-sheet');
      return {
        app: getComputedStyle(document.querySelector('.app')).display,
        host: host ? getComputedStyle(host).display : 'missing',
        widthMm: host ? (host.getBoundingClientRect().width / 96) * 25.4 : 0,
      };
    });
    await page.emulateMedia({ media: 'screen' });
    check(
      printed.calls === 1 && printed.hosts === 1 && printed.faces === 6 && onPaper.app === 'none' && onPaper.host === 'block' && Math.abs(onPaper.widthMm - 210) < 1,
      `desktop: Print puts the sheet alone on an A4 page (${onPaper.widthMm.toFixed(1)} mm wide)`,
    );
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await page.keyboard.press('Shift');
    check((await page.locator('#unfold-print-sheet').count()) === 0, 'desktop: the printed sheet leaves the page at the next key or touch');

    // the address restores the net
    const address = page.url();
    await page.goto('about:blank');
    await page.goto(address, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__unfold !== undefined);
    const restored = await state(page);
    check(restored.isNet && restored.cuts.join() === net.cuts.join(), 'desktop: the address restores the net after a reload');
    check(await waitFold(page, 1), 'desktop: the restored net opens');

    // a cut edge of the open net rejoins and the solid closes
    const rejoined = await tapSomeEdge(page, net.cuts, click, true);
    check(rejoined >= 0 && !(await state(page)).isNet, 'desktop: a click on a cut edge of the open net rejoins it');
    check(await waitFold(page, 0), 'desktop: the solid closes again');

    // every solid: Classic and Shuffle
    const census = { tetrahedron: 4, cube: 6, octahedron: 8, dodecahedron: 12, icosahedron: 20, cuboctahedron: 14, icosidodecahedron: 32, 'truncated-icosahedron': 32, rhombicuboctahedron: 26 };
    let solidsOk = true;
    for (const [id, faces] of Object.entries(census)) {
      await page.click(`[data-solid="${id}"]`);
      const fresh = await state(page);
      await page.click('#classic');
    await settle(page);
      const classic = await state(page);
      const drawn = await page.locator('#preview polygon.face').count();
      await page.click('#shuffle');
    await settle(page);
      const shuffled = await state(page);
      const ok = fresh.solidId === id && fresh.cuts.length === 0 && classic.isNet && classic.overlapping === 0 && drawn === faces && shuffled.isNet && shuffled.overlapping === 0;
      if (!ok) {
        solidsOk = false;
        note(`${id}: fresh ${fresh.cuts.length} cuts, classic net ${classic.isNet} overlap ${classic.overlapping}, ${drawn} faces drawn, shuffle net ${shuffled.isNet} overlap ${shuffled.overlapping}`);
      }
    }
    check(solidsOk, 'desktop: all nine solids open with Classic and with Shuffle, one sheet polygon per face');
    check(await waitFold(page, 1), 'desktop: the largest net opens flat');
    const big = await neon(page);
    check(big.cyan > 0.0005 && big.magenta > 0.0005, 'desktop: the open net is on the canvas in both colours');
    await page.click('#reset');
    check((await state(page)).cuts.length === 0, 'desktop: Rejoin all closes it');

    // the gallery: every net of the cube, found by the page
    await page.click('[data-solid="cube"]');
    const thumbs = page.locator('#gallery .gallery-net');
    check((await thumbs.count()) === 11, 'desktop: the gallery shows the 11 nets of the cube');
    await thumbs.nth(3).click();
    await settle(page);
    const picked = await state(page);
    check(picked.isNet && picked.cuts.length === 7 && picked.overlapping === 0 && (await thumbs.nth(3).getAttribute('aria-pressed')) === 'true', 'desktop: a net picked in the gallery opens and is marked');
    await page.click('[data-solid="dodecahedron"]');
    check((await thumbs.count()) === 8 && (await page.locator('#gallery button', { hasText: 'More' }).count()) === 1, 'desktop: a large solid shows 8 nets and More');

    // the link button
    await page.click('#share');
    const answered = await page.waitForFunction(() => document.getElementById('status').textContent.includes('holds this solid'), null, { timeout: 3000 }).then(
      () => true,
      () => false,
    );
    check(answered, 'desktop: the link button answers in the status line');

    // the sound button: on by default, off when asked, and remembered
    const soundOn = await page.locator('#mute').getAttribute('aria-pressed');
    await page.click('#mute');
    const soundOff = await page.locator('#mute').getAttribute('aria-pressed');
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__unfold !== undefined);
    const remembered = await page.locator('#mute').getAttribute('aria-pressed');
    await page.click('#mute');
    check(soundOn === 'true' && soundOff === 'false' && remembered === 'false' && (await page.locator('#mute').getAttribute('aria-pressed')) === 'true', 'desktop: the sound button turns sound off, remembers it over a reload, and turns it on again');

    // the about dialog
    await page.click('#about-open');
    check(await page.locator('#about').evaluate((d) => d.open), 'desktop: the help opens');
    await page.keyboard.press('Escape');

    check(problems.length === 0, `desktop: no page error, console error or stray request${problems.length ? `: ${problems.slice(0, 3).join(' | ')}` : ''}`);
    await context.close();
  }

  // ---------- phone ----------
  {
    const { context, page, problems } = await open(browser, server.url, server.url, { viewport: { width: 390, height: 844 }, touch: true });
    const layout = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      stage: document.getElementById('view').getBoundingClientRect().height,
      panel: document.querySelector('.panel').getBoundingClientRect().height,
    }));
    check(layout.overflow <= 0, 'phone: nothing overflows sideways');
    check(layout.stage >= 300, `phone: the stage keeps its height (${Math.round(layout.stage)} px of 844)`);
    const f0 = await page.evaluate(() => window.__unfold.frames());
    await page.waitForTimeout(1000);
    const f1 = await page.evaluate(() => window.__unfold.frames());
    check(f1 - f0 >= 5, `phone: frames are drawn (${f1 - f0} in 1 s)`);
    const tap = (x, y) => page.touchscreen.tap(x, y);
    const cut = await tapSomeEdge(page, [...Array(12).keys()], tap, false);
    check(cut >= 0, `phone: a finger tap on an edge cuts that edge (edge ${cut})`);
    await page.tap('#classic');
    await settle(page);
    check((await state(page)).isNet && (await waitFold(page, 1)), 'phone: Classic opens the cube');
    const open0 = await page.locator('#sheet-group').evaluate((d) => d.open);
    await page.tap('#sheet-group summary');
    const open1 = await page.locator('#sheet-group').evaluate((d) => d.open);
    check(!open0 && open1 && (await page.locator('#preview polygon.face').count()) === 6, 'phone: the sheet panel opens with the net in it');
    // the stage has just changed size: the picture must survive it (it once went blank in WebKit)
    await page.waitForTimeout(400);
    const resized = await neon(page);
    if (RESIZE_OK) check(resized.cyan > 0.0005 && resized.magenta > 0.0005, `phone: the net is still drawn after the stage changed size (${(resized.cyan * 100).toFixed(2)}% cyan)`);
    else note('skipped: the picture after the stage changed size');
    check(await page.locator('#print').evaluate((b) => { const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight; }), 'phone: Print is in sight with the sheet open');
    const after = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      stage: document.getElementById('view').getBoundingClientRect().height,
    }));
    check(after.overflow <= 0 && after.stage >= 240, `phone: the stage is still there with the sheet open (${Math.round(after.stage)} px)`);
    await page.tap('[data-solid="truncated-icosahedron"]');
    await page.tap('#shuffle');
    await settle(page);
    const large = await state(page);
    check(large.isNet && large.overlapping === 0 && (await waitFold(page, 1)), 'phone: the largest solid shuffles and opens');
    check(problems.length === 0, `phone: no page error, console error or stray request${problems.length ? `: ${problems.slice(0, 3).join(' | ')}` : ''}`);
    await context.close();
  }

  // ---------- reduced motion ----------
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`${server.url}#s=octahedron`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__unfold !== undefined);
    await page.click('#classic');
    await settle(page);
    const quick = await page.waitForFunction(() => window.__unfold.drawnFold() > 0.99, null, { timeout: 1500 }).then(
      () => true,
      () => false,
    );
    check(quick && errors.length === 0, 'reduced motion: the octahedron snaps open');
    await context.close();
  }

  // ---------- no WebGL ----------
  {
    const init = () => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
        return /webgl/i.test(type) ? null : original.call(this, type, ...rest);
      };
    };
    const { context, page, problems } = await open(browser, server.url, server.url, { viewport: { width: 1280, height: 800 }, init });
    const shown = await page.locator('#nogl').isVisible();
    await page.click('#classic');
    await settle(page);
    const faces = await page.locator('#preview polygon.face').count();
    const pageErrors = problems.filter((p) => p.startsWith('page error'));
    check(shown && faces === 6 && pageErrors.length === 0, `no WebGL: the page says so and the sheet still builds${pageErrors.length ? `: ${pageErrors[0]}` : ''}`);
    await context.close();
  }

  check(server.outside.length === 0, `nothing was asked for outside /unfold/${server.outside.length ? `: ${server.outside.slice(0, 3).join(', ')}` : ''}`);
} catch (error) {
  check(false, `the run stopped: ${error?.message ?? error}`);
} finally {
  await browser.close();
  await server.close();
  clearTimeout(killer);
}
console.log(failed ? 'smoke: FAIL' : 'smoke: PASS');
process.exit(failed ? 1 : 0);
