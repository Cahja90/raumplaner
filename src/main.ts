import { beispielraum } from './demo/beispielraum';
import { planFromHash } from './model/serialize';
import { store } from './model/store';
import { App, ONBOARD_KEY } from './ui/app';
import './ui/styles.css';

function boot(): void {
  const root = document.querySelector<HTMLElement>('#app');
  if (!root) throw new Error('#app missing');

  const params = new URLSearchParams(location.search);
  const hashPlan = planFromHash(location.hash) ?? planFromHash(location.search);
  const wantDemo = params.get('demo') === 'beispielraum';
  const onboarded = localStorage.getItem(ONBOARD_KEY) === '1';

  const app = new App(root);
  app.start();

  if (hashPlan) {
    store.setPlan(hashPlan);
    localStorage.setItem(ONBOARD_KEY, '1');
  } else if (wantDemo) {
    store.setPlan(beispielraum());
    localStorage.setItem(ONBOARD_KEY, '1');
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

  void registerPwa();
}

async function registerPwa(): Promise<void> {
  try {
    const mod = await import('virtual:pwa-register');
    mod.registerSW({ immediate: true });
  } catch {
    /* standalone / no plugin */
  }
}

boot();
