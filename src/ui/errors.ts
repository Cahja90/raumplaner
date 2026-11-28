const STYLE = [
  'position:fixed',
  'inset:0',
  'z-index:2147483647',
  'background:#1a1010',
  'color:#ffe8e8',
  'padding:24px',
  'font:16px/1.45 system-ui,sans-serif',
  'overflow:auto',
  'white-space:pre-wrap',
  'box-sizing:border-box',
].join(';');

let shown = false;

export function showErrorOverlay(message: string, extra?: string): void {
  const text = [message, extra].filter(Boolean).join('\n\n');
  let el = document.getElementById('rp-error');
  if (!el) {
    el = document.createElement('div');
    el.id = 'rp-error';
    el.setAttribute('role', 'alert');
    document.body.appendChild(el);
  }
  el.setAttribute('style', STYLE);
  const prev = el.textContent && el.dataset.filled === '1' ? el.textContent + '\n\n---\n\n' : '';
  el.textContent =
    prev +
    'Raumplaner / error\n\n' +
    text +
    '\n\nOpen this file in Chrome if you used an in-app preview.\nÖffnen Sie die Datei in Chrome, falls eine In-App-Vorschau genutzt wurde.';
  el.dataset.filled = '1';
  shown = true;
  const boot = document.getElementById('rp-boot');
  if (boot) boot.remove();
}

export function installErrorOverlay(): void {
  if (typeof window === 'undefined' || (window as unknown as { __rpErr?: boolean }).__rpErr) return;
  (window as unknown as { __rpErr?: boolean }).__rpErr = true;
  window.addEventListener('error', (e) => {
    const msg = e.message || String(e.error || 'Script error');
    const stack =
      e.error && e.error.stack ? String(e.error.stack) : `${e.filename}:${e.lineno}:${e.colno}`;
    showErrorOverlay(msg, stack);
  });
  window.addEventListener('unhandledrejection', (e) => {
    const reason = e.reason;
    const msg = reason instanceof Error ? reason.message : String(reason);
    const stack = reason instanceof Error && reason.stack ? reason.stack : '';
    showErrorOverlay(msg, stack);
  });
}

export function clearBootScreen(): void {
  const boot = document.getElementById('rp-boot');
  if (boot) boot.remove();
  void shown;
}
