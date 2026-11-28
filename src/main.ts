import { beispielraum } from './demo/beispielraum';
import { planFromHash } from './model/serialize';
import { store } from './model/store';
import { storageGet, storageSet } from './storage';
import { App, ONBOARD_KEY } from './ui/app';
import { clearBootScreen, installErrorOverlay, showErrorOverlay } from './ui/errors';
import './ui/styles.css';

installErrorOverlay();

function boot(): void {
  const root = document.querySelector<HTMLElement>('#app');
  if (!root) throw new Error('#app missing');

  const params = new URLSearchParams(location.search);
  const hashPlan = planFromHash(location.hash) ?? planFromHash(location.search);
  const wantDemo = params.get('demo') === 'beispielraum';
  const onboarded = storageGet(ONBOARD_KEY) === '1';

  const app = new App(root);
  app.start();
  clearBootScreen();

  if (hashPlan) {
    store.setPlan(hashPlan);
    storageSet(ONBOARD_KEY, '1');
  } else if (wantDemo) {
    store.setPlan(beispielraum());
    storageSet(ONBOARD_KEY, '1');
  } else if (store.loadAutosave()) {
    /* restored */
  } else if (!onboarded) {
    app.openOnboarding();
  } else {
    store.setPlan(beispielraum());
  }

  requestAnimationFrame(() => {
    app.relayout();
  });

  // PWA only when bundled by Vite (not the standalone IIFE).
  if (import.meta.env.VITE_STANDALONE !== '1') void registerPwa();
}

function canRegisterSW(): boolean {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return false;
  const { protocol, hostname } = location;
  return protocol === 'https:' || hostname === 'localhost' || hostname === '127.0.0.1';
}

async function registerPwa(): Promise<void> {
  // Never register a service worker in the standalone file, or on file:// / opaque origins.
  if (import.meta.env.VITE_STANDALONE === '1') return;
  if (!canRegisterSW()) return;
  try {
    const mod = await import('virtual:pwa-register');
    mod.registerSW({ immediate: true });
  } catch {
    /* no plugin / unsupported */
  }
}

try {
  boot();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  const stack = err instanceof Error && err.stack ? err.stack : '';
  showErrorOverlay(message, stack);
}
