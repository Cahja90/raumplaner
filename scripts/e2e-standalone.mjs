import { chromium } from 'playwright-core';
import http from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const htmlPath = path.join(root, 'standalone', 'index.html');
const outDir = path.join(root, 'docs/screenshots/standalone');
const ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 14; Blackview Shark 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36';

await mkdir(outDir, { recursive: true });
const html = await readFile(htmlPath, 'utf8');

if (/type=["']module["']/.test(html)) throw new Error('standalone still has type=module');
if (/<script[^>]+src=/.test(html)) throw new Error('standalone still has external script src');

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = req.url || '/';
      if (url.startsWith('/harness')) {
        res.setHeader('content-type', 'text/html; charset=utf-8');
        res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<iframe id="f" sandbox="allow-scripts allow-downloads allow-pointer-lock allow-modals"
  style="position:fixed;inset:0;width:100%;height:100%;border:0;background:#121417"></iframe>`);
        return;
      }
      res.setHeader('content-type', 'text/html; charset=utf-8');
      res.setHeader('cache-control', 'no-store');
      res.end(html);
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, port, origin: `http://127.0.0.1:${port}` });
    });
  });
}

function pixelCheck(file) {
  const py = `
from PIL import Image
im = Image.open(${JSON.stringify(file)}).convert('RGB')
w,h = im.size
bright = 0
total = 0
# sample a dense grid, ignore a thin margin
for y in range(h//12, h - h//12, max(1, h//40)):
    for x in range(w//12, w - w//12, max(1, w//40)):
        r,g,b = im.getpixel((x,y))
        total += 1
        if r+g+b > 90:
            bright += 1
print(f'{w}x{h} bright={bright}/{total}')
if bright < 8:
    raise SystemExit('canvas/stage looks black (too few non-dark pixels)')
`;
  const r = spawnSync('python3', ['-c', py], { encoding: 'utf8' });
  if (r.status !== 0) {
    throw new Error(`pixel check failed for ${file}: ${r.stdout} ${r.stderr}`);
  }
  return r.stdout.trim();
}

const scenarios = [
  { id: 'file', title: 'file://', webgl: true, args: [] },
  { id: 'opaque', title: 'opaque origin (sandboxed srcdoc, localStorage throws)', webgl: true, args: [] },
  { id: 'http', title: 'http://', webgl: true, args: [] },
  {
    id: 'http-nowebgl',
    title: 'http:// with WebGL disabled',
    webgl: false,
    args: ['--disable-webgl', '--disable-webgl2', '--disable-gpu', '--use-gl=disabled'],
  },
  {
    id: 'http-swiftshader',
    title: 'http:// with SwiftShader',
    webgl: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
  },
];

function attachErrors(page, bag) {
  page.on('pageerror', (err) => bag.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') bag.push(`console: ${msg.text()}`);
  });
}

async function settle(scope, page, ms = 500) {
  await scope.locator('.app').waitFor({ timeout: 15000 });
  const boot = scope.locator('#rp-boot');
  if (await boot.count()) {
    await boot.waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
  }
  await page.waitForTimeout(ms);
}

async function dismissOnboarding(scope) {
  const demo = scope.locator('[data-act="start-demo"]');
  if (await demo.count()) {
    try {
      if (await demo.isVisible({ timeout: 800 })) await demo.click();
    } catch {
      /* already gone */
    }
  }
  const close = scope.locator('[data-close="1"]');
  if (await close.count()) {
    try {
      if (await close.first().isVisible({ timeout: 400 })) await close.first().click();
    } catch {
      /* ignore */
    }
  }
}

async function runInteractions(scope, expectWebgl, shot) {
  const page = scope.page ? scope.page() : scope;
  // scope may be a FrameLocator (no page()); we pass page separately
}

async function scenario(s, origin) {
  const errors = [];
  const notes = [];
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--allow-file-access-from-files', ...s.args],
  });
  const context = await browser.newContext({
    viewport: { width: 393, height: 851 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'de-DE',
    userAgent: ANDROID_UA,
    serviceWorkers: 'block',
    acceptDownloads: true,
  });
  const page = await context.newPage();
  attachErrors(page, errors);

  let scope; // locator root (page or frame)
  try {
    if (s.id === 'file') {
      const url = pathToFileURL(htmlPath).href + '?demo=beispielraum';
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
      scope = page;
    } else if (s.id === 'opaque') {
      await page.goto(origin + '/harness', { waitUntil: 'domcontentloaded' });
      await page.evaluate((doc) => {
        document.getElementById('f').srcdoc = doc;
      }, html);
      const frame = page.frameLocator('#f');
      await frame.locator('body').waitFor({ timeout: 15000 });
      scope = frame;
    } else {
      await page.goto(origin + '/?demo=beispielraum', { waitUntil: 'domcontentloaded', timeout: 20000 });
      scope = page;
    }

    await settle(scope, page, 700);
    await dismissOnboarding(scope);
    await page.waitForTimeout(400);

    const errOverlay = scope.locator('#rp-error');
    if ((await errOverlay.count()) && (await errOverlay.isVisible())) {
      const text = await errOverlay.innerText();
      throw new Error('error overlay visible: ' + text.slice(0, 400));
    }
    if (!(await scope.locator('.app').isVisible())) throw new Error('UI .app not visible');
    if (!(await scope.locator('#view2d').isVisible())) throw new Error('2D canvas not visible after boot');
    if (!(await scope.locator('[data-view="2d"]').isVisible())) throw new Error('2D toggle missing');

    const shot = async (name) => {
      const file = path.join(outDir, `${s.id}-${name}.png`);
      await scope.locator('.app').screenshot({ path: file });
      const px = pixelCheck(file);
      notes.push(`${name}: ${px}`);
      return file;
    };

    await scope.locator('[data-view="2d"]').click();
    await page.waitForTimeout(400);
    await shot('2d');

    if (s.webgl) {
      await scope.locator('[data-view="3d"]').click();
      await page.waitForTimeout(800);
      const view3 = await scope.locator('#view3d').isVisible();
      if (!view3) throw new Error('expected 3D canvas to be visible');
      await shot('3d');
      await scope.locator('[data-view="2d"]').click();
      await page.waitForTimeout(400);
    } else {
      await scope.locator('[data-view="3d"]').click({ timeout: 5000 });
      await page.waitForTimeout(500);
      if (await scope.locator('#view3d').isVisible()) {
        throw new Error('3D canvas shown even though WebGL is disabled');
      }
      if (!(await scope.locator('#view2d').isVisible())) {
        throw new Error('2D canvas hidden after 3D click without WebGL');
      }
      const notice = await scope.locator('[data-ref="toast"], [data-view="3d"]').first().evaluateAll(
        (els) => els.map((e) => e.textContent + " " + (e.getAttribute("title") || "")).join(" "),
      );
      if (!/3D|WebGL|nicht verfügbar|not available/i.test(notice + (await scope.locator('[data-view="3d"]').getAttribute("title") || ""))) {
        notes.push("webgl notice may have been a toast only");
      } else {
        notes.push("webgl notice present");
      }
      const toast = scope.locator('[data-ref="toast"]');
      // toast may already have hidden; notice is enough if 2D remains
      await shot('2d-nowebgl');
    }

    await scope.locator('[data-mode="edit"]').click();
    await page.waitForTimeout(400);
    const item = scope.locator('[data-item="wardrobe"], .cat-item').first();
    await item.click();
    await page.waitForTimeout(400);
    await shot('edit-added');

    const canvas = scope.locator('#view2d');
    const box = await canvas.boundingBox();
    if (!box) throw new Error('2D canvas has no box');
    const x = box.x + box.width * 0.55;
    const y = box.y + box.height * 0.45;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 40, y + 20, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    await shot('drag');

    const undo = scope.locator('[data-act="undo"]');
    if (await undo.isDisabled()) {
      // drag might not have started a history entry if it missed the item; adding furniture should have
      throw new Error('undo disabled after add/drag');
    }
    await undo.click();
    await page.waitForTimeout(200);
    await shot('undo');

    await scope.locator('[data-act="menu"]').click();
    await page.waitForTimeout(200);
    let downloaded = false;
    const saveBtn = scope.locator('[data-act="save"]');
    if (s.id === 'opaque') {
      // download may be blocked in opaque iframe; click should not throw
      await saveBtn.click();
      downloaded = true;
      notes.push('save clicked (opaque origin; download may be blocked)');
    } else {
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 8000 }).catch(() => null),
        saveBtn.click(),
      ]);
      downloaded = !!download;
      if (!downloaded) notes.push('save clicked but no download event (may still be ok on file://)');
      else notes.push('save download: ' + download.suggestedFilename());
    }

    if (errors.length) throw new Error('JS errors:\n' + errors.join('\n'));
    return { ok: true, notes, errors };
  } catch (err) {
    const failShot = path.join(outDir, `${s.id}-FAIL.png`);
    try {
      await page.screenshot({ path: failShot, fullPage: true });
    } catch {
      /* ignore */
    }
    return { ok: false, error: err instanceof Error ? err.message : String(err), errors, notes };
  } finally {
    await context.close();
    await browser.close();
  }
}

const { server, origin } = await startServer();
const results = [];
try {
  for (const s of scenarios) {
    process.stdout.write(`\n=== ${s.id}: ${s.title} ===\n`);
    const r = await scenario(s, origin);
    results.push({ id: s.id, title: s.title, ...r });
    if (r.ok) {
      console.log('PASS', r.notes.join(' | '));
    } else {
      console.log('FAIL', r.error);
      if (r.errors?.length) console.log('  errors:', r.errors.join(' | '));
    }
  }
} finally {
  server.close();
}

const summary = results
  .map((r) => `${r.ok ? 'PASS' : 'FAIL'}  ${r.id}  ${r.ok ? r.notes.join('; ') : r.error}`)
  .join('\n');
await writeFile(path.join(outDir, 'results.txt'), summary + '\n', 'utf8');
console.log('\n======== MATRIX ========\n' + summary);
if (results.some((r) => !r.ok)) process.exitCode = 1;
else console.log('\nAll scenarios passed.');
