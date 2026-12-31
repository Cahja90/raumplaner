import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'docs/screenshots');
const base = process.env.BASE_URL || 'http://127.0.0.1:4173';
const url = `${base}/?demo=beispielraum`;

await mkdir(outDir, { recursive: true });

const errors = [];
function attach(page, label) {
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`[${label} console] ${msg.text()}`);
  });
  page.on('pageerror', (err) => {
    errors.push(`[${label} page] ${err.message}`);
  });
}

async function settle(page, ms = 400) {
  await page.waitForTimeout(ms);
  await page.waitForFunction(() => {
    const c = document.querySelector('canvas:not(.hidden)');
    return c && c.width > 0 && c.height > 0;
  });
  await page.waitForTimeout(200);
}

const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

async function shot(page, name) {
  await page.evaluate(() => document.querySelector('[data-ref="toast"]')?.classList.add('hidden'));
  const file = path.join(outDir, name);
  await page.screenshot({ path: file, fullPage: false });
  console.log('wrote', file);
}

// Desktop
{
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    locale: 'de-DE',
    hasTouch: false,
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  attach(page, 'desktop');
  await page.goto(url, { waitUntil: 'networkidle' });
  await settle(page, 600);
  // close leftover modal just in case
  const close = page.locator('[data-close="1"]');
  if (await close.count()) await close.click().catch(() => {});
  await page.locator('[data-view="2d"]').click();
  await settle(page);
  await shot(page, 'desktop-2d.png');
  await page.locator('[data-view="3d"]').click();
  await settle(page, 700);
  await shot(page, 'desktop-3d.png');
  await page.locator('[data-view="2d"]').click();
  await page.locator('[data-mode="edit"]').click();
  await settle(page);
  await shot(page, 'desktop-edit.png');
  await context.close();
}

// Mobile portrait 393x851
{
  const context = await browser.newContext({
    viewport: { width: 393, height: 851 },
    deviceScaleFactor: 2,
    locale: 'de-DE',
    isMobile: true,
    hasTouch: true,
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; Pixel 6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36',
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  attach(page, 'mobile-portrait');
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await shot(page, 'mobile-start.png');
  await page.goto(url, { waitUntil: 'networkidle' });
  await settle(page, 700);
  const close = page.locator('[data-close="1"]');
  if (await close.count()) await close.click().catch(() => {});
  await page.locator('[data-view="2d"]').click();
  await settle(page);
  await shot(page, 'mobile-portrait-2d.png');
  await page.locator('[data-mode="edit"]').click();
  await settle(page);
  await shot(page, 'mobile-portrait-edit.png');
  // drag furniture roughly in the canvas
  const canvas = page.locator('#view2d');
  const box = await canvas.boundingBox();
  if (box) {
    const x = box.x + box.width * 0.72;
    const y = box.y + box.height * 0.45;
    await page.touchscreen.tap(x, y);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 30, y + 10, { steps: 8 });
    await page.mouse.up();
    await settle(page, 300);
  }
  await page.locator('[data-act="help"]').click();
  await settle(page, 300);
  await shot(page, 'mobile-portrait-help.png');
  await page.locator('[data-close="1"]').click();
  await page.locator('[data-view="3d"]').click();
  await page.locator('[data-mode="look"]').click();
  await settle(page, 800);
  await shot(page, 'mobile-portrait-3d.png');
  await context.close();
}

// Mobile landscape 851x393 (same CSS size as 393x851 rotated)
{
  const context = await browser.newContext({
    viewport: { width: 851, height: 393 },
    deviceScaleFactor: 2,
    locale: 'de-DE',
    isMobile: true,
    hasTouch: true,
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; Pixel 6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36',
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  attach(page, 'mobile-landscape');
  await page.goto(url, { waitUntil: 'networkidle' });
  await settle(page, 700);
  const close = page.locator('[data-close="1"]');
  if (await close.count()) await close.click().catch(() => {});
  await page.locator('[data-view="2d"]').click();
  await settle(page);
  await shot(page, 'mobile-landscape-2d.png');
  await page.locator('[data-view="3d"]').click();
  await settle(page, 800);
  await shot(page, 'mobile-landscape-3d.png');
  await context.close();
}

await browser.close();

if (errors.length) {
  console.error('CONSOLE/PAGE ERRORS:');
  for (const e of errors) console.error(' -', e);
  process.exitCode = 1;
} else {
  console.log('No console or page errors.');
}
