import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');
const jsonc = (p: string) =>
  JSON.parse(
    read(p)
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
      .replace(/,\s*([}\]])/g, '$1'),
  );

const OTHER_PROJECTS = ['imkerei-zilke', 'kiwebseiten', 'imkerei-webseite'];

describe('Cloudflare hosting config', () => {
  const wrangler = jsonc('wrangler.jsonc');

  it('deploys only a new worker named raumplaner', () => {
    expect(wrangler.name).toBe('raumplaner');
    expect(wrangler.workers_dev).toBe(true);
    expect(wrangler.assets.directory).toMatch(/^\.\/dist\/?$/);
    expect(wrangler.assets.not_found_handling).toBe('single-page-application');
  });

  it('does not attach routes, zones, or custom domains', () => {
    expect(wrangler.routes).toBeUndefined();
    expect(wrangler.route).toBeUndefined();
    expect(wrangler.zones).toBeUndefined();
    expect(wrangler.zone_id).toBeUndefined();
    expect(wrangler.dispatch_namespaces).toBeUndefined();
  });

  it('does not mention other Cahja90 projects', () => {
    const files = [
      'wrangler.jsonc',
      '.github/workflows/deploy-cloudflare.yml',
      'scripts/deploy-cloudflare.mjs',
    ];
    for (const file of files) {
      const text = read(file).toLowerCase();
      for (const name of OTHER_PROJECTS) {
        expect(text, `${file} must not mention ${name}`).not.toContain(name);
      }
    }
  });
});

describe('GitHub Action', () => {
  const yml = read('.github/workflows/deploy-cloudflare.yml');

  it('deploys only Cahja90/raumplaner (or raumplaner-app) with wrangler deploy', () => {
    expect(yml).toContain('command: deploy');
    expect(yml).toContain("github.repository == 'Cahja90/raumplaner'");
    expect(yml).toContain('Cahja90/raumplaner-app');
    expect(yml).toMatch(/npm test/);
    expect(yml).toMatch(/npm run build/);
    expect(yml).not.toMatch(/--name\s+\S+/);
  });
});

describe('PWA manifest', () => {
  const manifest = jsonc('public/manifest.webmanifest');

  it('is installable as a standalone app', () => {
    expect(manifest.name).toBe('Raumplaner');
    expect(manifest.short_name).toBe('Raumplaner');
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);
    expect(manifest.icons.some((i: { sizes: string }) => i.sizes === '192x192')).toBe(true);
    expect(manifest.icons.some((i: { sizes: string }) => i.sizes === '512x512')).toBe(true);
    expect(manifest.start_url).toBeTruthy();
    expect(manifest.scope).toBeTruthy();
  });
});

describe('README hosting section', () => {
  it('documents the hosted PWA in English and German', () => {
    const en = read('README.md');
    const de = read('README.de.md');
    expect(en).toMatch(/Cloudflare/);
    expect(en).toMatch(/install/i);
    expect(en).toMatch(/raumplaner/);
    expect(de).toMatch(/Cloudflare/);
    expect(de).toMatch(/installier/i);
    expect(de).toMatch(/raumplaner/);
    expect(en).toContain('https://raumplaner.cahja90.workers.dev');
    expect(de).toContain('https://raumplaner.cahja90.workers.dev');
  });
});
