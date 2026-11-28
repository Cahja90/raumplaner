import { chromium } from 'playwright-core';
import http from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const htmlPath = path.join(root, 'standalone', 'index.html');
const outDir = path.join(root, 'docs/screenshots/layout');
const ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 14; Blackview Shark 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36';

await mkdir(outDir, { recursive: true });
const html = await readFile(htmlPath, 'utf8');

const SIZES = [
  { id: '360x640', width: 360, height: 640, landscape: false },
  { id: '360x780', width: 360, height: 780, landscape: false },
  { id: '393x851', width: 393, height: 851, landscape: false },
  { id: '412x915', width: 412, height: 915, landscape: false },
  { id: '851x393', width: 851, height: 393, landscape: true },
];

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((_req, res) => {
      res.setHeader('content-type', 'text/html; charset=utf-8');
      res.setHeader('cache-control', 'no-store');
      res.end(html);
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, origin: `http://127.0.0.1:${port}` });
    });
  });
}

async function detectOverlaps(page) {
  return page.evaluate(() => {
    const chrome = [
      '[data-ui="topbar"]',
      '[data-ui="td3"]',
      '[data-ui="modebar"]',
      '[data-ui="tools"]',
      '[data-ui="sheet"]',
      '[data-ui="toast-slot"] .toast',
      '.stage-status .hint',
      '.stage-status .badge',
      '.stage-status .collision',
    ];
    const boxOf = (el) => {
      const r = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (
        style.display === 'none' ||
        style.visibility === 'hidden' ||
        style.opacity === '0' ||
        el.classList.contains('hidden') ||
        r.width < 1 ||
        r.height < 1
      ) {
        return null;
      }
      // ignore empty hints
      if ((el.classList.contains('hint') || el.classList.contains('badge')) && !el.textContent?.trim()) {
        return null;
      }
      return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom };
    };
    const items = [];
    const add = (el, name) => {
      if (!el || el.classList.contains('app') || el.id === 'app') return;
      if (el.closest('.menu, .modal, #rp-boot, #rp-error')) return;
      const box = boxOf(el);
      if (!box) return;
      const label = name || el.getAttribute('data-ui') || el.className || el.tagName;
      if (items.some((i) => i.el === el)) return;
      items.push({ name: String(label).slice(0, 80), box, el });
    };
    for (const sel of chrome) {
      document.querySelectorAll(sel).forEach((el) => add(el, el.getAttribute('data-ui') || sel));
    }
    document.querySelectorAll('body *').forEach((el) => {
      const style = getComputedStyle(el);
      if (style.position !== 'fixed' && style.position !== 'absolute') return;
      if (el.tagName === 'CANVAS') return;
      if (el.classList.contains('stage') || el.classList.contains('stage-status')) return;
      if (el.classList.contains('app') || el.id === 'app' || el === document.body || el === document.documentElement) return;
      add(el);
    });

    const overlaps = [];
    const slack = 1.5;
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const A = items[i], B = items[j];
        if (A.el.contains(B.el) || B.el.contains(A.el)) continue;
        const a = A.box, b = B.box;
        const hit = !(
          a.right <= b.x + slack ||
          b.right <= a.x + slack ||
          a.bottom <= b.y + slack ||
          b.bottom <= a.y + slack
        );
        if (hit) overlaps.push(`${A.name} ∩ ${B.name}`);
      }
    }
    const overlayCards = [...document.querySelectorAll('.menu-card, .modal-card')].filter((el) => {
      const p = el.closest('.menu, .modal');
      return p && !p.classList.contains('hidden') && boxOf(el);
    });
    if (overlayCards.length > 1) overlaps.push('multiple overlays open');
    return { overlaps, items: items.map((i) => `${i.name}@${Math.round(i.box.x)},${Math.round(i.box.y)} ${Math.round(i.box.w)}x${Math.round(i.box.h)}`) };
  });
}

async function settle(page, ms = 350) {
  await page.locator('.app').waitFor({ timeout: 15000 });
  const boot = page.locator('#rp-boot');
  if (await boot.count()) await boot.waitFor({ state: 'detached', timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(ms);
}

async function dismissOnboarding(page) {
  const demo = page.locator('[data-act="start-demo"]');
  if ((await demo.count()) && (await demo.isVisible().catch(() => false))) {
    await demo.click();
    await page.waitForTimeout(300);
  }
}

async function runState(page, sizeId, state, errors) {
  const shot = path.join(outDir, `${sizeId}-${state}.png`);
  await page.locator('.app').screenshot({ path: shot });
  const det = await detectOverlaps(page);
  if (det.overlaps.length) {
    errors.push(`${sizeId}/${state}: ${det.overlaps.join('; ')} | boxes: ${det.items.join(' / ')}`);
  }
  return shot;
}

const { server, origin } = await startServer();
const results = [];
const allErrors = [];

try {
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  for (const size of SIZES) {
    const context = await browser.newContext({
      viewport: { width: size.width, height: size.height },
      deviceScaleFactor: 2,
      isMobile: !size.landscape,
      hasTouch: true,
      locale: 'de-DE',
      userAgent: ANDROID_UA,
      serviceWorkers: 'block',
      acceptDownloads: true,
    });
    const page = await context.newPage();
    const jsErr = [];
    page.on('pageerror', (err) => jsErr.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') jsErr.push(msg.text());
    });

    try {
    await page.goto(`${origin}/?demo=beispielraum`, { waitUntil: 'domcontentloaded' });
    await settle(page);
    await dismissOnboarding(page);
    await page.locator('[data-view="2d"]').click();
    await page.locator('[data-mode="look"]').click();
    await page.waitForTimeout(250);
    await runState(page, size.id, 'view', allErrors);

    if (await page.locator('[data-view="3d"]').isEnabled()) {
      await page.locator('[data-view="3d"]').click();
      await page.waitForTimeout(500);
      await runState(page, size.id, 'view3d', allErrors);
      await page.locator('[data-view="2d"]').click();
      await page.waitForTimeout(200);
    }

    await page.locator('[data-mode="edit"]').click();
    await page.waitForTimeout(350);
    await runState(page, size.id, 'edit-catalog', allErrors);

    await page.locator('[data-act="rooms"]').click();
    await page.waitForTimeout(350);
    await runState(page, size.id, 'rooms', allErrors);

    // functional checks on the primary phone size
    if (size.id === '393x851') {
      const firstRoom = page.locator('[data-select-room]').first();
      await firstRoom.click();
      await page.waitForTimeout(200);
      const widthInput = page.locator('[data-r="width"]');
      if (await widthInput.count()) {
        await widthInput.fill('500');
        await widthInput.dispatchEvent('input');
        await widthInput.dispatchEvent('change');
        await page.waitForTimeout(500);
        const w = await page.evaluate(() => {
          const r = document.querySelector('[data-r="width"]');
          return r ? Number(r.value) : 0;
        });
        if (w !== 500) allErrors.push('room width input did not stay at 500');
        // plan vertices should update
        const planW = await page.evaluate(() => {
          const raw = localStorage.getItem('raumplaner.plan.v1');
          if (!raw) return null;
          const plan = JSON.parse(raw);
          const room = plan.rooms.find((x) => x.id === 'room_main') || plan.rooms[0];
          const xs = room.vertices.map((v) => v.x);
          return Math.round(Math.max(...xs) - Math.min(...xs));
        });
        if (planW !== 500) allErrors.push(`plan width after edit expected 500, got ${planW}`);
      } else {
        allErrors.push('width input missing in rooms panel');
      }
      await runState(page, size.id, 'room-resized', allErrors);

      await page.locator('[data-sheet="furniture"]').click();
      await page.waitForTimeout(200);
      await page.locator('[data-item="wardrobe"], .cat-item').first().click();
      await page.waitForTimeout(250);
      const canvas = page.locator('#view2d');
      const box = await canvas.boundingBox();
      if (!box) allErrors.push('2D canvas missing during drag');
      else {
        await page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.45);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.5, { steps: 8 });
        await page.mouse.up();
      }
      const undo = page.locator('[data-act="undo"]');
      if (await undo.isDisabled()) allErrors.push('undo disabled after add/drag');
      else await undo.click();
      await page.locator('[data-act="menu"]').click();
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 8000 }).catch(() => null),
        page.locator('[data-act="save"]').click(),
      ]);
      if (!download) allErrors.push('save did not trigger a download');
      await page.locator('.menu:not(.hidden) [data-close="1"]').first().click().catch(() => {});
      await runState(page, size.id, 'after-furniture', allErrors);
    }

    await page.locator('[data-act="help"]').click();
    await page.waitForTimeout(250);
    await runState(page, size.id, 'help', allErrors);
    await page.locator('.modal:not(.hidden) [data-close="1"], .menu:not(.hidden) [data-close="1"]').first().click();
    await page.waitForTimeout(200);

    // keyboard emulation: shrink viewport after focusing a room field
    if (!size.landscape) {
      await page.locator('[data-act="rooms"]').click();
      await page.waitForTimeout(250);
      const field = page.locator('[data-r="name"], [data-r="width"]').first();
      if (await field.count()) {
        await field.click();
        const kbH = Math.max(280, Math.round(size.height * 0.55));
        await page.setViewportSize({ width: size.width, height: kbH });
        await page.waitForTimeout(400);
        await runState(page, size.id, 'keyboard', allErrors);
        await page.evaluate(() => document.activeElement && document.activeElement.blur());
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.waitForTimeout(250);
      }
    }

    if (jsErr.length) allErrors.push(`${size.id} JS: ${jsErr.join(' | ')}`);
    results.push({ id: size.id, jsErr });
    } catch (err) {
      allErrors.push(`${size.id} threw: ${err && err.message ? err.message : err}`);
    } finally {
      await context.close();
    }
  }

  await browser.close();
} catch (err) {
  allErrors.push('runner: ' + (err && err.message ? err.message : String(err)));
} finally {
  server.close();
}

const summary = allErrors.length
  ? 'FAIL\n' + allErrors.map((e) => '- ' + e).join('\n')
  : 'PASS all sizes and states, zero overlaps';
await writeFile(path.join(outDir, 'results.txt'), summary + '\n', 'utf8');
console.log(summary);
if (allErrors.length) process.exitCode = 1;
