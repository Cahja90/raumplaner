#!/usr/bin/env node
/**
 * Build and deploy only the Cloudflare Worker named "raumplaner".
 * Refuses any other Worker/Pages name, custom domain, or route flag.
 */
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ALLOWED = 'raumplaner';

const raw = readFileSync(path.join(root, 'wrangler.jsonc'), 'utf8');
const cfg = JSON.parse(raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/,\s*([}\]])/g, '$1'));
if (cfg.name !== ALLOWED) {
  console.error(`Refusing to deploy: wrangler.jsonc name is "${cfg.name}", expected "${ALLOWED}".`);
  process.exit(1);
}
if (cfg.routes || cfg.route || cfg.zones || cfg.zone_id) {
  console.error('Refusing to deploy: wrangler config must not set routes, zones, or custom domains.');
  process.exit(1);
}

const banned = process.argv.slice(2);
if (banned.some((a) => /^--(name|project-name|routes?|custom-domain|dispatch-namespace)=?.*/.test(a))) {
  console.error('Refusing extra deploy flags that could target another project.');
  process.exit(1);
}

const run = (cmd, args, env) => {
  const res = spawnSync(cmd, args, { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } });
  if (res.status !== 0) process.exit(res.status ?? 1);
};

run('npm', ['run', 'build'], { VITE_BASE: '/' });
run('npx', ['wrangler', 'deploy'], {});
