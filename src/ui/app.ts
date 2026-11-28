import { CATALOG, CATEGORIES, catalogById, type Category } from '../catalog/items';
import { beispielraum } from '../demo/beispielraum';
import { catLabel, itemLabel, t } from '../i18n';
import { edgeLength, setEdgeLength } from '../model/geometry';
import { planFromJson, planToHash, planToJson } from '../model/serialize';
import { store, type Tool } from '../model/store';
import { emptyPlan, newId, type Furniture } from '../model/types';
import { Scene3D } from '../render/scene3d';
import { isWebGLAvailable } from '../render/webgl';
import { storageSet } from '../storage';
import { scalePlan, View2D } from '../render/view2d';
import { helpItems } from './help';

const ONBOARD_KEY = 'raumplaner.onboarded';

export class App {
  private root: HTMLElement;
  private view2d!: View2D;
  private view3d: Scene3D | null = null;
  private webgl = false;
  private mode: 'look' | 'edit' = 'look';
  private category: Category = 'storage';
  private sheetOpen = true;
  private toastTimer = 0;
  private chromeKey = '';
  private deferredPrompt: { prompt: () => Promise<void> } | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
  }

  relayout(): void {
    this.view2d.fit();
    this.view3d?.rebuild();
    this.view3d?.frame(this.view3d.topView);
  }

  start(): void {
    this.root.innerHTML = this.shell();
    const c2 = this.el<HTMLCanvasElement>('#view2d');
    const c3 = this.el<HTMLCanvasElement>('#view3d');
    this.view2d = new View2D(c2);
    this.view2d.onHint = (s) => this.setHint(s);
    this.view2d.onMeasureDone = (cm) => this.onMeasure(cm);
    this.webgl = false;
    if (isWebGLAvailable()) {
      try {
        this.view3d = new Scene3D(c3);
        this.webgl = true;
        this.view3d.startLoop();
      } catch (err) {
        this.view3d = null;
        this.webgl = false;
        console.warn('WebGL init failed', err);
      }
    }
    if (!this.webgl) {
      store.setSettings({ view: '2d' });
      c3.classList.add('hidden');
    }
    this.bind();
    store.on(() => this.sync());
    window.addEventListener('resize', () => this.resize());
    window.visualViewport?.addEventListener('resize', () => this.resize());
    this.resize();
    this.view2d.fit();
    this.view3d?.rebuild();
    this.view3d?.frame(true);
    this.sync();
    this.applyMode('look', true);
    if (!this.webgl) this.toast(this.msg('webglNotice'));
  }

  private el<T extends HTMLElement>(sel: string): T {
    const n = this.root.querySelector(sel);
    if (!n) throw new Error(`missing ${sel}`);
    return n as T;
  }

  private shell(): string {
    return `
      <div class="app">
        <header class="topbar">
          <button class="icon-btn" data-act="menu" title="">☰</button>
          <h1 data-ref="title"></h1>
          <div class="view-toggle">
            <button type="button" data-view="2d"></button>
            <button type="button" data-view="3d"></button>
          </div>
          <button class="icon-btn" data-act="help" title="">?</button>
        </header>
        <div class="stage">
          <canvas id="view2d"></canvas>
          <canvas id="view3d" class="hidden"></canvas>
          <div class="hint" data-ref="hint"></div>
          <div class="badge" data-ref="badge"></div>
          <div class="collision hidden" data-ref="collision"></div>
          <div class="td3 hidden" data-ref="td3">
            <button type="button" data-act="top"></button>
            <button type="button" data-act="angled"></button>
            <button type="button" data-act="ceiling"></button>
          </div>
        </div>
        <div class="col-right">
          <div class="modebar">
            <button type="button" data-mode="look"></button>
            <button type="button" data-mode="edit"></button>
            <button type="button" data-act="undo">↩</button>
            <button type="button" data-act="redo">↪</button>
            <button type="button" data-act="fit">⤢</button>
          </div>
          <div class="tools" data-ref="tools"></div>
          <div class="sheet" data-ref="sheet">
            <div class="sheet-handle" data-act="sheet"></div>
            <div class="sheet-tabs" data-ref="cats"></div>
            <div class="sheet-body" data-ref="body"></div>
          </div>
        </div>
        <div class="menu hidden" data-ref="menu"></div>
        <div class="modal hidden" data-ref="modal"></div>
        <div class="toast hidden" data-ref="toast"></div>
        <input type="file" accept="application/json,.json" hidden data-ref="file" />
      </div>`;
  }

  private bind(): void {
    this.root.addEventListener('click', (e) => this.onClick(e));
    this.root.addEventListener('change', (e) => this.onChange(e));
    this.root.addEventListener('input', (e) => this.onInput(e));
    window.addEventListener('keydown', (e) => this.onKey(e));
    this.el<HTMLInputElement>('[data-ref="file"]').addEventListener('change', (e) =>
      this.onFile(e),
    );
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferredPrompt = e as unknown as { prompt: () => Promise<void> };
      this.sync();
    });
  }

  private onClick(e: Event): void {
    const t = (e.target as HTMLElement).closest<HTMLElement>(
      '[data-act],[data-view],[data-mode],[data-tool],[data-cat],[data-item],[data-close]',
    );
    if (!t) return;
    if (t.dataset.view) {
      const next = t.dataset.view as '2d' | '3d';
      if (next === '3d' && !this.webgl) {
        this.toast(this.msg('webglNotice'));
        store.setSettings({ view: '2d' });
        return;
      }
      store.setSettings({ view: next });
      requestAnimationFrame(() => {
        this.resize();
        if (store.settings.view === '3d' && this.webgl) this.view3d?.frame();
        else this.view2d.fit();
      });
      return;
    }
    if (t.dataset.mode) {
      this.applyMode(t.dataset.mode as 'look' | 'edit');
      return;
    }
    if (t.dataset.tool) {
      store.setTool(t.dataset.tool as Tool);
      this.view2d.clearDraft();
      this.setHint(this.toolHint(store.tool));
      return;
    }
    if (t.dataset.cat) {
      this.category = t.dataset.cat as Category;
      this.sync();
      return;
    }
    if (t.dataset.item) {
      this.addFurniture(t.dataset.item);
      return;
    }
    if (t.dataset.close) {
      this.el('[data-ref="menu"]').classList.add('hidden');
      this.el('[data-ref="modal"]').classList.add('hidden');
      return;
    }
    switch (t.dataset.act) {
      case 'menu':
        this.openMenu();
        break;
      case 'help':
        this.openHelp();
        break;
      case 'undo':
        store.undo();
        break;
      case 'redo':
        store.redo();
        break;
      case 'fit':
        this.view2d.fit();
        this.view3d?.frame();
        break;
      case 'sheet':
        this.sheetOpen = !this.sheetOpen;
        this.sync();
        break;
      case 'top':
        this.view3d?.setTopView(true);
        break;
      case 'angled':
        this.view3d?.setTopView(false);
        break;
      case 'ceiling':
        if (this.view3d) {
          this.view3d.ceiling = !this.view3d.ceiling;
          this.view3d.rebuild();
          this.sync();
        }
        break;
      case 'close-poly':
        this.view2d.tryClosePolygon();
        break;
      case 'cancel-draw':
        this.view2d.clearDraft();
        store.setTool('select');
        break;
      case 'rot90':
        this.withSelected((f) => {
          f.rot = (f.rot + 90) % 360;
        });
        break;
      case 'dup':
        this.duplicateSelected();
        break;
      case 'del':
        this.deleteSelected();
        break;
      case 'new':
        this.newPlan();
        break;
      case 'demo':
        store.setPlan(beispielraum(), true);
        this.afterPlanLoad();
        break;
      case 'save':
        this.saveJson();
        break;
      case 'load':
        this.el<HTMLInputElement>('[data-ref="file"]').click();
        break;
      case 'png':
        this.exportPng();
        break;
      case 'share':
        void this.share();
        break;
      case 'install':
        void this.install();
        break;
      case 'lang-de':
        store.setSettings({ lang: 'de' });
        break;
      case 'lang-en':
        store.setSettings({ lang: 'en' });
        break;
      case 'scale-apply':
        this.applyScale();
        break;
      case 'start-empty':
        storageSet(ONBOARD_KEY, '1');
        store.setPlan(emptyPlan('Untitled'));
        this.el('[data-ref="modal"]').classList.add('hidden');
        store.setTool('rect');
        this.applyMode('edit');
        this.setHint(this.msg('addRoomHint'));
        break;
      case 'start-demo':
        storageSet(ONBOARD_KEY, '1');
        store.setPlan(beispielraum());
        this.el('[data-ref="modal"]').classList.add('hidden');
        this.afterPlanLoad();
        break;
      default:
        break;
    }
  }

  private onChange(e: Event): void {
    const input = e.target as HTMLInputElement;
    const key = input.dataset.set;
    if (!key) return;
    if (key === 'grid' || key === 'dims' || key === 'snap') {
      const map = { grid: 'showGrid', dims: 'showDims', snap: 'snap' } as const;
      store.setSettings({ [map[key]]: input.checked });
    }
  }

  private onInput(e: Event): void {
    const input = e.target as HTMLInputElement;
    const fkey = input.dataset.f;
    const rkey = input.dataset.r;
    const okey = input.dataset.o;
    if (fkey && store.selectedFurniture) {
      const id = store.selectedFurniture.id;
      const n = input.type === 'number' ? Number(input.value) : 0;
      store.mutate((plan) => {
        const f = plan.furniture.find((x) => x.id === id);
        if (!f) return;
        if (fkey === 'name') f.name = input.value;
        else if (fkey === 'color') f.color = input.value;
        else if (
          fkey === 'x' ||
          fkey === 'y' ||
          fkey === 'w' ||
          fkey === 'd' ||
          fkey === 'h' ||
          fkey === 'rot'
        ) {
          if (Number.isFinite(n)) f[fkey] = n;
        }
      }, false);
    }
    if (rkey && store.selectedRoom) {
      const id = store.selectedRoom.id;
      store.mutate((plan) => {
        const r = plan.rooms.find((x) => x.id === id);
        if (!r) return;
        if (rkey === 'name') r.name = input.value;
        if (rkey === 'color') r.wallColor = input.value;
        if (rkey === 'floor') r.floorColor = input.value;
        if (rkey === 'height' || rkey === 'wallThickness') {
          const n = Number(input.value);
          if (Number.isFinite(n) && n > 0) r[rkey] = n;
        }
        if (rkey === 'wallLength' && store.selectedEdge) {
          const n = Number(input.value);
          if (Number.isFinite(n) && n > 10)
            r.vertices = setEdgeLength(r.vertices, store.selectedEdge.edge, n);
        }
      }, false);
    }
    if (okey && store.selectedRoom) {
      const [oid, field] = okey.split(':');
      store.mutate((plan) => {
        const r = plan.rooms.find((x) => x.id === store.selectedRoomId);
        const o = r?.openings.find((x) => x.id === oid);
        if (!o) return;
        const n = Number(input.value);
        if (!Number.isFinite(n)) return;
        if (field === 'width' || field === 'height' || field === 'sill' || field === 'offset')
          o[field] = n;
      }, false);
    }
  }

  private onKey(e: KeyboardEvent): void {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) store.redo();
      else store.undo();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      store.redo();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      this.duplicateSelected();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      this.deleteSelected();
    } else if (e.key.toLowerCase() === 'r') {
      this.withSelected((f) => {
        f.rot = (f.rot + 90) % 360;
      });
    } else if (e.key === 'Escape') {
      this.view2d.clearDraft();
      store.setTool('select');
      store.selectFurniture(null);
    } else if (
      e.key === 'ArrowLeft' ||
      e.key === 'ArrowRight' ||
      e.key === 'ArrowUp' ||
      e.key === 'ArrowDown'
    ) {
      const step = store.settings.snap ? 10 : 1;
      const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
      const dy = e.key === 'ArrowDown' ? -step : e.key === 'ArrowUp' ? step : 0;
      this.withSelected((f) => {
        f.x += dx;
        f.y += dy;
      });
      e.preventDefault();
    }
  }

  private onFile(e: Event): void {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    void file.text().then((text) => {
      try {
        store.setPlan(planFromJson(text), true);
        this.afterPlanLoad();
        this.toast(this.msg('toastLoaded'));
      } catch (err) {
        this.toast(String(err));
      }
    });
  }

  private msg(key: string): string {
    return t(store.settings.lang, key);
  }

  private applyMode(mode: 'look' | 'edit', silent = false): void {
    this.mode = mode;
    this.view2d.mode = mode;
    if (this.view3d) {
      this.view3d.mode = mode;
      this.view3d.syncControls();
    }
    if (mode === 'look') store.setTool('select');
    this.sync();
    if (!silent) this.toast(this.msg(mode === 'look' ? 'toastLook' : 'toastEdit'));
  }

  private toolHint(tool: Tool): string {
    if (tool === 'rect') return this.msg('addRoomHint');
    if (tool === 'poly') return this.msg('drawPolyHint');
    if (tool === 'door' || tool === 'window') return this.msg('placeOpeningHint');
    if (tool === 'measure') return this.msg('measureHint');
    return '';
  }

  private afterPlanLoad(): void {
    this.view2d.fit();
    this.view3d?.rebuild();
    this.view3d?.frame(this.view3d.topView);
  }

  private resize(): void {
    this.view2d.resize();
    this.view3d?.resize();
  }

  private withSelected(fn: (f: Furniture) => void): void {
    const id = store.selectedFurnitureId;
    if (!id) return;
    store.mutate((plan) => {
      const f = plan.furniture.find((x) => x.id === id);
      if (f) fn(f);
    });
  }

  private duplicateSelected(): void {
    const f = store.selectedFurniture;
    if (!f) return;
    const copy: Furniture = { ...f, id: newId('f'), x: f.x + 20, y: f.y + 20 };
    store.mutate((plan) => {
      plan.furniture.push(copy);
    });
    store.selectFurniture(copy.id);
  }

  private deleteSelected(): void {
    const f = store.selectedFurniture;
    if (f) {
      store.mutate((plan) => {
        plan.furniture = plan.furniture.filter((x) => x.id !== f.id);
      });
      store.selectFurniture(null);
      return;
    }
    const room = store.selectedRoom;
    if (room && confirm(this.msg('delete') + ': ' + room.name + '?')) {
      store.mutate((plan) => {
        plan.rooms = plan.rooms.filter((r) => r.id !== room.id);
      });
      store.selectRoom(null);
    }
  }

  private addFurniture(id: string): void {
    const item = catalogById(id);
    if (!item) return;
    const room = store.selectedRoom ?? store.plan.rooms[0];
    let x = 200;
    let y = 200;
    if (room) {
      const cx = room.vertices.reduce((s, v) => s + v.x, 0) / room.vertices.length;
      const cy = room.vertices.reduce((s, v) => s + v.y, 0) / room.vertices.length;
      x = cx;
      y = cy;
    }
    const f: Furniture = {
      id: newId('f'),
      catalogId: item.id,
      name: '',
      x,
      y,
      rot: 0,
      w: item.w,
      d: item.d,
      h: item.h,
      color: item.color,
    };
    store.mutate((plan) => {
      plan.furniture.push(f);
    });
    store.selectFurniture(f.id);
    this.applyMode('edit', true);
    this.toast(`${itemLabel(store.settings.lang, item.id)} ${this.msg('toastAdded')}`);
  }

  private newPlan(): void {
    if (!confirm(this.msg('newPlanConfirm'))) return;
    store.setPlan(emptyPlan('Untitled'), true);
    this.afterPlanLoad();
    store.setTool('rect');
    this.applyMode('edit');
  }

  private saveJson(): void {
    const blob = new Blob([planToJson(store.plan)], { type: 'application/json' });
    this.download(blob, `${store.plan.name || 'plan'}.json`);
    this.toast(this.msg('toastSaved'));
  }

  private exportPng(): void {
    const canvas = this.view2d.exportPngFitted(2000);
    canvas.toBlob((blob) => {
      if (!blob) return;
      this.download(blob, `${store.plan.name || 'plan'}.png`);
    });
  }

  private download(blob: Blob, name: string): void {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  private async share(): Promise<void> {
    const hash = planToHash(store.plan);
    const url = `${location.origin}${location.pathname}${hash}`;
    if (url.length > 8000) {
      this.toast(this.msg('shareFailed'));
      this.saveJson();
      return;
    }
    try {
      if (navigator.share) {
        await navigator.share({ title: store.plan.name, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      this.toast(this.msg('shareCopied'));
    } catch {
      try {
        await navigator.clipboard.writeText(url);
        this.toast(this.msg('shareCopied'));
      } catch {
        this.toast(this.msg('shareFailed'));
      }
    }
  }

  private async install(): Promise<void> {
    if (this.deferredPrompt) {
      await this.deferredPrompt.prompt();
      this.deferredPrompt = null;
    } else {
      this.toast(this.msg('install'));
    }
  }

  private onMeasure(cm: number): void {
    this.el('[data-ref="badge"]').textContent = `${this.msg('distance')}: ${Math.round(cm)} cm`;
    this.openScale(cm);
  }

  private openScale(cm: number): void {
    const lang = store.settings.lang;
    this.el('[data-ref="modal"]').classList.remove('hidden');
    this.el('[data-ref="modal"]').innerHTML = `
      <div class="modal-card">
        <h2>${t(lang, 'scale')}</h2>
        <p>${t(lang, 'scalePrompt')}</p>
        <p>${t(lang, 'distance')}: <strong>${Math.round(cm)}</strong> cm</p>
        <label>${t(lang, 'wallLength')}
          <input type="number" data-ref="scale-real" value="${Math.round(cm)}" />
        </label>
        <div class="row" style="display:flex;gap:8px;margin-top:12px">
          <button type="button" data-act="scale-apply">${t(lang, 'apply')}</button>
          <button type="button" class="ghost" data-close="1">${t(lang, 'cancel')}</button>
        </div>
      </div>`;
    (this.el('[data-ref="modal"]') as HTMLElement).dataset.measured = String(cm);
  }

  private applyScale(): void {
    const measured = Number((this.el('[data-ref="modal"]') as HTMLElement).dataset.measured);
    const real = Number(this.el<HTMLInputElement>('[data-ref="scale-real"]').value);
    this.el('[data-ref="modal"]').classList.add('hidden');
    if (!measured || !real || real <= 0) return;
    scalePlan(real / measured);
    this.afterPlanLoad();
    this.toast(this.msg('toastScale'));
  }

  private setHint(text: string): void {
    this.el('[data-ref="hint"]').textContent = text;
  }

  private toast(text: string): void {
    const el = this.el('[data-ref="toast"]');
    el.textContent = text;
    el.classList.remove('hidden');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => el.classList.add('hidden'), 2800);
  }

  private openMenu(): void {
    this.el('[data-ref="toast"]').classList.add('hidden');
    const lang = store.settings.lang;
    const s = store.settings;
    this.el('[data-ref="menu"]').classList.remove('hidden');
    this.el('[data-ref="menu"]').innerHTML = `
      <div class="menu-card">
        <h2>${t(lang, 'menu')}</h2>
        <div class="stack">
          <button type="button" data-act="new">${t(lang, 'newPlan')}</button>
          <button type="button" data-act="demo">${t(lang, 'demoRoom')}</button>
          <button type="button" data-act="save">${t(lang, 'save')}</button>
          <button type="button" data-act="load">${t(lang, 'load')}</button>
          <button type="button" data-act="png">${t(lang, 'exportPng')}</button>
          <button type="button" data-act="share">${t(lang, 'share')}</button>
          ${this.deferredPrompt ? `<button type="button" data-act="install">${t(lang, 'install')}</button>` : ''}
        </div>
        <div class="checks">
          <label><input type="checkbox" data-set="grid" ${s.showGrid ? 'checked' : ''}/> ${t(lang, 'showGrid')}</label>
          <label><input type="checkbox" data-set="dims" ${s.showDims ? 'checked' : ''}/> ${t(lang, 'showDims')}</label>
          <label><input type="checkbox" data-set="snap" ${s.snap ? 'checked' : ''}/> ${t(lang, 'snap')}</label>
        </div>
        <div class="row" style="display:flex;gap:8px">
          <button type="button" data-act="lang-de" ${lang === 'de' ? 'class="active"' : ''}>Deutsch</button>
          <button type="button" data-act="lang-en" ${lang === 'en' ? 'class="active"' : ''}>English</button>
        </div>
        <p><button type="button" class="ghost" data-close="1" style="width:100%;text-align:center;margin-top:12px">${t(lang, 'close')}</button></p>
      </div>`;
  }

  private openHelp(): void {
    this.el('[data-ref="toast"]').classList.add('hidden');
    const lang = store.settings.lang;
    const items = helpItems(lang)
      .map((p) => `<li>${p}</li>`)
      .join('');
    this.el('[data-ref="modal"]').classList.remove('hidden');
    this.el('[data-ref="modal"]').innerHTML = `
      <div class="modal-card">
        <h2 style="display:flex;align-items:center;justify-content:space-between;gap:8px">
          ${t(lang, 'helpTitle')}
          <button type="button" class="icon-btn ghost" data-close="1" title="${t(lang, 'close')}">×</button>
        </h2>
        <ul class="help-list">${items}</ul>
      </div>`;
  }

  openOnboarding(): void {
    const lang = store.settings.lang;
    this.el('[data-ref="modal"]').classList.remove('hidden');
    this.el('[data-ref="modal"]').innerHTML = `
      <div class="modal-card">
        <h2>${t(lang, 'onboardingTitle')}</h2>
        <p>${t(lang, 'onboardingBody')}</p>
        <div class="stack">
          <button type="button" data-act="start-demo">${t(lang, 'startDemo')}</button>
          <button type="button" class="ghost" data-act="start-empty">${t(lang, 'startEmpty')}</button>
        </div>
      </div>`;
  }

  private sync(): void {
    this.view2d.draw();
    this.view3d?.syncFromStore();
    this.el('[data-ref="collision"]').classList.toggle('hidden', !this.view2d.colliding);
    this.el('[data-ref="collision"]').textContent = this.msg('collision');
    const lang = store.settings.lang;
    const key = [
      lang,
      store.settings.view,
      store.tool,
      this.mode,
      store.selectedFurnitureId,
      store.selectedRoomId,
      store.selectedEdge?.edge,
      store.history.canUndo,
      store.history.canRedo,
      this.category,
      this.sheetOpen,
      this.view3d?.ceiling,
      store.plan.name,
      store.plan.rooms.length,
      store.plan.furniture.length,
    ].join('|');
    if (key === this.chromeKey) {
      this.updateLiveFields();
      return;
    }
    this.chromeKey = key;
    this.renderChrome();
  }

  private updateLiveFields(): void {
    const f = store.selectedFurniture;
    if (!f) return;
    const root = this.el('[data-ref="body"]');
    for (const name of ['x', 'y', 'w', 'd', 'h', 'rot'] as const) {
      const input = root.querySelector<HTMLInputElement>(`[data-f="${name}"]`);
      if (input && document.activeElement !== input) input.value = String(Math.round(f[name]));
    }
  }

  private renderChrome(): void {
    const lang = store.settings.lang;
    document.documentElement.lang = lang;
    this.el('[data-ref="title"]').textContent = store.plan.name || this.msg('appName');
    const v2 = this.root.querySelector('[data-view="2d"]') as HTMLButtonElement;
    const v3 = this.root.querySelector('[data-view="3d"]') as HTMLButtonElement;
    v2.textContent = '2D';
    v3.textContent = '3D';
    v2.title = this.msg('view2d');
    v3.title = this.msg('view3d');
    v2.classList.toggle('active', store.settings.view === '2d');
    v3.classList.toggle('active', store.settings.view === '3d');
    (this.root.querySelector('[data-mode="look"]') as HTMLElement).textContent = this.msg('look');
    (this.root.querySelector('[data-mode="edit"]') as HTMLElement).textContent = this.msg('edit');
    this.root.querySelector('[data-mode="look"]')?.classList.toggle('active', this.mode === 'look');
    this.root.querySelector('[data-mode="edit"]')?.classList.toggle('active', this.mode === 'edit');
    (this.root.querySelector('[data-act="undo"]') as HTMLButtonElement).disabled =
      !store.history.canUndo;
    (this.root.querySelector('[data-act="redo"]') as HTMLButtonElement).disabled =
      !store.history.canRedo;
    (this.root.querySelector('[data-act="undo"]') as HTMLElement).title = this.msg('undo');
    (this.root.querySelector('[data-act="redo"]') as HTMLElement).title = this.msg('redo');
    const show3d = this.webgl && store.settings.view === '3d';
    this.el('#view2d').classList.toggle('hidden', show3d);
    this.el('#view3d').classList.toggle('hidden', !show3d);
    this.el('[data-ref="td3"]').classList.toggle('hidden', !show3d);
    const t3 = this.el('[data-ref="td3"]');
    t3.querySelector('[data-act="top"]')!.textContent = this.msg('fromAbove');
    t3.querySelector('[data-act="angled"]')!.textContent = this.msg('angled');
    t3.querySelector('[data-act="ceiling"]')!.textContent = this.view3d?.ceiling
      ? this.msg('ceilingOff')
      : this.msg('ceilingOn');
    v3.disabled = false;
    if (!this.webgl) v3.setAttribute('data-unavailable', '1');
    else v3.removeAttribute('data-unavailable');
    v3.title = this.webgl ? this.msg('view3d') : this.msg('webglNotice');
    const tools = this.el('[data-ref="tools"]');
    tools.style.display = this.mode === 'edit' ? 'flex' : 'none';
    const toolBtn = (id: import('../model/store').Tool, label: string) =>
      `<button type="button" data-tool="${id}" class="${store.tool === id ? 'active' : ''}">${label}</button>`;
    tools.innerHTML =
      toolBtn('select', this.msg('toolSelect')) +
      toolBtn('rect', this.msg('toolRect')) +
      toolBtn('poly', this.msg('toolPoly')) +
      toolBtn('door', this.msg('toolDoor')) +
      toolBtn('window', this.msg('toolWindow')) +
      toolBtn('measure', this.msg('toolMeasure')) +
      toolBtn('delete', this.msg('toolDelete')) +
      (store.tool === 'poly'
        ? `<button type="button" data-act="close-poly">${this.msg('closePoly')}</button>
           <button type="button" class="ghost" data-act="cancel-draw">${this.msg('cancelDraw')}</button>`
        : '');
    const side = this.root.querySelector('.col-right') as HTMLElement | null;
    if (side) {
      side.classList.toggle('compact', this.mode !== 'edit');
      side.style.width = '';
    }
    const sheet = this.el('[data-ref="sheet"]');
    sheet.classList.toggle('collapsed', !this.sheetOpen);
    sheet.style.display = this.mode === 'edit' ? 'flex' : 'none';
    const cats = this.el('[data-ref="cats"]');
    cats.innerHTML = CATEGORIES.map(
      (c) =>
        `<button type="button" data-cat="${c}" class="${this.category === c ? 'active' : ''}">${catLabel(lang, c)}</button>`,
    ).join('');
    this.el('[data-ref="body"]').innerHTML = this.bodyHtml();
    this.view2d.draw();
    this.resize();
  }

  private bodyHtml(): string {
    const lang = store.settings.lang;
    const f = store.selectedFurniture;
    const room = store.selectedRoom;
    if (f) {
      return `
        <div class="props">
          <label class="span2">${this.msg('selected')}
            <input data-f="name" value="${escapeAttr(f.name || itemLabel(lang, f.catalogId))}" />
          </label>
          <label>${this.msg('width')} (cm)<input type="number" data-f="w" value="${Math.round(f.w)}" /></label>
          <label>${this.msg('depth')} (cm)<input type="number" data-f="d" value="${Math.round(f.d)}" /></label>
          <label>${this.msg('height')} (cm)<input type="number" data-f="h" value="${Math.round(f.h)}" /></label>
          <label>${this.msg('rotate90').replace('90° ', '')} °<input type="number" data-f="rot" value="${Math.round(f.rot)}" /></label>
          <label>X (cm)<input type="number" data-f="x" value="${Math.round(f.x)}" /></label>
          <label>Y (cm)<input type="number" data-f="y" value="${Math.round(f.y)}" /></label>
          <label>${this.msg('color')}<input type="color" data-f="color" value="${toHex(f.color)}" /></label>
          <div class="row">
            <button type="button" data-act="rot90">${this.msg('rotate90')}</button>
            <button type="button" data-act="dup">${this.msg('duplicate')}</button>
            <button type="button" class="danger" data-act="del">${this.msg('delete')}</button>
          </div>
        </div>`;
    }
    if (room) {
      const edge = store.selectedEdge;
      const len = edge ? Math.round(edgeLength(room.vertices, edge.edge)) : '';
      const openings = room.openings
        .map(
          (o) => `
          <label class="span2">${o.type === 'door' ? this.msg('door') : this.msg('window')}
            — ${this.msg('width')}/${this.msg('height')}/${this.msg('sill')}
            <span style="display:flex;gap:6px">
              <input type="number" data-o="${o.id}:width" value="${Math.round(o.width)}" />
              <input type="number" data-o="${o.id}:height" value="${Math.round(o.height)}" />
              <input type="number" data-o="${o.id}:sill" value="${Math.round(o.sill)}" />
            </span>
          </label>`,
        )
        .join('');
      return `
        <div class="props">
          <label class="span2">${this.msg('name')}<input data-r="name" value="${escapeAttr(room.name)}" /></label>
          <label>${this.msg('height')} (cm)<input type="number" data-r="height" value="${Math.round(room.height)}" /></label>
          <label>${this.msg('wallThickness')} (cm)<input type="number" data-r="wallThickness" value="${Math.round(room.wallThickness)}" /></label>
          ${edge ? `<label class="span2">${this.msg('wallLength')} (cm)<input type="number" data-r="wallLength" value="${len}" /></label>` : ''}
          <label>${this.msg('color')}<input type="color" data-r="color" value="${toHex(room.wallColor)}" /></label>
          <label>${this.msg('roomSize')}<input type="color" data-r="floor" value="${toHex(room.floorColor)}" /></label>
          ${openings}
          <div class="row"><button type="button" class="danger" data-act="del">${this.msg('delete')}</button></div>
        </div>`;
    }
    const items = CATALOG.filter((c) => c.category === this.category)
      .map(
        (c) => `
        <button type="button" class="cat-item" data-item="${c.id}">
          <strong>${itemLabel(lang, c.id)}</strong>
          <small>${c.w}×${c.d}×${c.h} cm</small>
        </button>`,
      )
      .join('');
    return `<div class="catalog-grid">${items}</div>`;
  }
}

function escapeAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function toHex(c: string): string {
  if (/^#[0-9a-fA-F]{6}$/.test(c)) return c;
  return '#888888';
}

export { ONBOARD_KEY };
