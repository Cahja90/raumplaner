import { CATALOG, CATEGORIES, catalogById, type Category } from '../catalog/items';
import { beispielraum } from '../demo/beispielraum';
import { raum_nach_mass, vorlage, VORLAGEN, type VorlageId } from '../demo/vorlagen';
import { canvas_jpeg, jpeg_pdf } from '../export/pdf';
import { catLabel, itemLabel, t } from '../i18n';
import {
  clampOpeningsToWalls,
  edgeLength,
  isAxisAlignedRect,
  plan_area_m2,
  planBounds,
  rectVertices,
  room_area_m2,
  roomRectSize,
  setEdgeLength,
  setRoomRectSize,
} from '../model/geometry';
import { FLOOR_PRESETS, WALL_PRESETS, floor_preset } from '../model/materials';
import {
  create_project,
  delete_project,
  list_projects,
  load_project,
  save_project,
} from '../model/projects';
import { planFromJson, planToHash, planToJson } from '../model/serialize';
import { store, type Tool } from '../model/store';
import {
  DEFAULT_HEIGHT,
  DEFAULT_WALL,
  emptyPlan,
  newId,
  type FloorMaterial,
  type Furniture,
} from '../model/types';
import { Scene3D } from '../render/scene3d';
import { isWebGLAvailable } from '../render/webgl';
import { storageSet } from '../storage';
import { scalePlan, View2D } from '../render/view2d';
import { helpItems } from './help';
import { cat_icon, icon, kind_icon } from './icons';
import { tpl_preview } from './tpl_preview';

const ONBOARD_KEY = 'raumplaner.onboarded';

export class App {
  private root: HTMLElement;
  private view2d!: View2D;
  private view3d: Scene3D | null = null;
  private webgl = false;
  private mode: 'look' | 'edit' = 'look';
  private category: Category = 'storage';
  private catalog_query = '';
  private sheetState: 'collapsed' | 'half' | 'full' = 'half';
  private sheetTab: 'furniture' | 'rooms' = 'furniture';
  private lastFurnSel: string | null = null;
  private lastRoomSel: string | null = null;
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
    this.view2d.onLongPress = () => {
      if (this.mode === 'look') this.applyMode('edit');
    };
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
        <header class="topbar" data-ui="topbar">
          <button class="icon-btn" data-act="menu" title="">${icon('menu')}</button>
          <h1 data-ref="title"></h1>
          <div class="view-toggle">
            <button type="button" data-view="2d"></button>
            <button type="button" data-view="3d"></button>
          </div>
          <button class="icon-btn" data-act="help" title="">${icon('help')}</button>
        </header>
        <div class="stage-bar hidden" data-ref="td3" data-ui="td3">
          <button type="button" data-act="top"></button>
          <button type="button" data-act="angled"></button>
          <button type="button" data-act="ceiling"></button>
        </div>
        <div class="stage" data-ui="stage">
          <canvas id="view2d"></canvas>
          <canvas id="view3d" class="hidden"></canvas>
          <div class="stage-status" data-ui="status">
            <div class="hint" data-ref="hint"></div>
            <div class="badge" data-ref="badge"></div>
            <div class="collision hidden" data-ref="collision"></div>
          </div>
          <div class="zoom-stack" data-ui="zoom">
            <button type="button" data-act="zoom-in" title="">${icon('plus')}</button>
            <button type="button" data-act="zoom-out" title="">${icon('minus')}</button>
            <button type="button" data-act="fit" title="">${icon('fit')}</button>
          </div>
          <div class="walk-pad hidden" data-ref="walkpad" data-ui="walkpad">
            <button type="button" class="up" data-walk="f">${icon('up')}</button>
            <button type="button" class="left" data-walk="l">${icon('left')}</button>
            <button type="button" class="down" data-walk="b">${icon('down')}</button>
            <button type="button" class="right" data-walk="r">${icon('right')}</button>
          </div>
          <div class="toast-slot" data-ui="toast-slot">
            <div class="toast hidden" data-ref="toast"></div>
          </div>
        </div>
        <footer class="dock" data-ui="dock">
          <div class="modebar" data-ui="modebar">
            <button type="button" data-mode="look"></button>
            <button type="button" data-mode="edit"></button>
            <button type="button" data-act="rooms" data-ref="rooms-btn"></button>
            <button type="button" class="icon-only" data-act="undo">${icon('undo')}</button>
            <button type="button" class="icon-only" data-act="redo">${icon('redo')}</button>
          </div>
          <div class="tools" data-ref="tools" data-ui="tools"></div>
          <div class="sheet" data-ref="sheet" data-ui="sheet">
            <div class="sheet-handle" data-act="sheet" title=""></div>
            <div class="sheet-tabs" data-ref="cats"></div>
            <div class="sheet-body" data-ref="body"></div>
          </div>
        </footer>
        <div class="menu hidden" data-ref="menu" data-ui="menu"></div>
        <div class="modal hidden" data-ref="modal" data-ui="modal"></div>
        <input type="file" accept="application/json,.json" hidden data-ref="file" />
      </div>`;
  }

  private bind(): void {
    this.root.addEventListener('click', (e) => this.onClick(e));
    this.root.addEventListener('pointerdown', (e) => this.on_walk_hold(e, true));
    this.root.addEventListener('pointerup', (e) => this.on_walk_hold(e, false));
    this.root.addEventListener('pointercancel', (e) => this.on_walk_hold(e, false));
    this.root.addEventListener('pointerleave', (e) => this.on_walk_hold(e, false));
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
    window.visualViewport?.addEventListener('scroll', () => this.resize());
    this.root.addEventListener('focusin', (e) => {
      if ((e.target as HTMLElement).tagName === 'INPUT' && this.sheetState === 'full') {
        this.sheetState = 'half';
        this.resize();
      }
    });
  }

  private onClick(e: Event): void {
    const t = (e.target as HTMLElement).closest<HTMLElement>(
      '[data-act],[data-view],[data-mode],[data-tool],[data-cat],[data-item],[data-close],[data-sheet],[data-select-room],[data-tpl],[data-project],[data-drop-project],[data-floor],[data-wall]',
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
    if (t.dataset.tpl) {
      this.load_template(t.dataset.tpl as VorlageId);
      return;
    }
    if (t.dataset.project) {
      this.open_saved(t.dataset.project);
      return;
    }
    if (t.dataset.dropProject) {
      delete_project(t.dataset.dropProject);
      this.open_projects();
      return;
    }
    if (t.dataset.floor) {
      this.set_floor(t.dataset.floor as FloorMaterial);
      return;
    }
    if (t.dataset.wall) {
      this.set_wall(t.dataset.wall);
      return;
    }
    if (t.dataset.sheet) {
      this.sheetTab = t.dataset.sheet as 'furniture' | 'rooms';
      if (this.sheetState === 'collapsed') this.sheetState = 'half';
      this.sync();
      return;
    }
    if (t.dataset.selectRoom) {
      store.selectRoom(t.dataset.selectRoom);
      this.sheetTab = 'rooms';
      if (this.sheetState === 'collapsed') this.sheetState = 'half';
      this.sync();
      return;
    }
    if (t.dataset.close) {
      this.el('[data-ref="menu"]').classList.add('hidden');
      this.el('[data-ref="modal"]').classList.add('hidden');
      this.el('[data-ref="modal"]').classList.remove('start-modal');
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
      case 'zoom-in':
        this.view2d.zoom_by(1.2);
        break;
      case 'zoom-out':
        this.view2d.zoom_by(1 / 1.2);
        break;
      case 'sheet':
        this.cycleSheet();
        break;
      case 'rooms':
        this.openRoomsPanel();
        break;
      case 'add-room':
        this.addDefaultRoom();
        break;
      case 'top':
        this.view3d?.setTopView(true);
        break;
      case 'angled':
        this.view3d?.setTopView(false);
        this.setHint('');
        break;
      case 'walk':
        if (this.view3d) {
          this.view3d.set_walk(!this.view3d.walk);
          if (this.view3d.walk) this.sheetState = 'collapsed';
          this.setHint(this.view3d.walk ? this.msg('walkHint') : '');
          this.sync();
          requestAnimationFrame(() => this.view3d?.resize());
        }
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
      case 'mirror':
        this.withSelected((f) => {
          f.rot = (360 - f.rot) % 360;
        });
        break;
      case 'flip-door':
        this.flip_door();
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
      case 'pdf':
        void this.export_pdf();
        break;
      case 'templates':
        this.open_templates();
        break;
      case 'wizard':
        this.open_wizard();
        break;
      case 'wizard-apply':
        this.apply_wizard();
        break;
      case 'custom':
        this.open_custom();
        break;
      case 'custom-apply':
        this.apply_custom();
        break;
      case 'projects':
        this.open_projects();
        break;
      case 'save-project':
        this.keep_project();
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
      case 'theme':
        store.setSettings({ theme: store.settings.theme === 'dark' ? 'light' : 'dark' });
        if (!this.el('[data-ref="menu"]').classList.contains('hidden')) this.openMenu();
        break;
      case 'scale-apply':
        this.applyScale();
        break;
      case 'start-empty':
        storageSet(ONBOARD_KEY, '1');
        store.setPlan(emptyPlan('Plan'));
        this.el('[data-ref="modal"]').classList.add('hidden');
        this.el('[data-ref="modal"]').classList.remove('start-modal');
        this.open_wizard();
        break;
      case 'start-templates':
        storageSet(ONBOARD_KEY, '1');
        this.open_templates();
        break;
      case 'start-demo':
        storageSet(ONBOARD_KEY, '1');
        store.setPlan(beispielraum());
        this.el('[data-ref="modal"]').classList.add('hidden');
        this.el('[data-ref="modal"]').classList.remove('start-modal');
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
    if (input.dataset.ref === 'catalog-q') {
      this.catalog_query = input.value;
      this.chromeKey = '';
      this.sync();
      const again = this.root.querySelector<HTMLInputElement>('[data-ref="catalog-q"]');
      if (again) {
        again.focus();
        again.setSelectionRange(again.value.length, again.value.length);
      }
      return;
    }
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
        if (rkey === 'width' || rkey === 'depth') {
          const n = Number(input.value);
          if (!Number.isFinite(n) || n < 30) return;
          const size = roomRectSize(r.vertices);
          const w = rkey === 'width' ? n : size.w;
          const d = rkey === 'depth' ? n : size.d;
          r.vertices = setRoomRectSize(r.vertices, w, d);
          r.openings = clampOpeningsToWalls(r.vertices, r.openings);
        }
        if (rkey === 'wallLength' && store.selectedEdge) {
          const n = Number(input.value);
          if (Number.isFinite(n) && n > 10) {
            r.vertices = setEdgeLength(r.vertices, store.selectedEdge.edge, n);
            r.openings = clampOpeningsToWalls(r.vertices, r.openings);
          }
        }
        if (rkey.startsWith('wall:')) {
          const edge = Number(rkey.slice(5));
          const n = Number(input.value);
          if (Number.isFinite(edge) && Number.isFinite(n) && n > 10) {
            r.vertices = setEdgeLength(r.vertices, edge, n);
            r.openings = clampOpeningsToWalls(r.vertices, r.openings);
          }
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
    if (mode === 'edit') {
      if (window.innerHeight < 450) this.sheetState = 'collapsed';
      else if (this.sheetState === 'collapsed') this.sheetState = 'half';
    }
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
    this.layoutChrome();
    this.view2d.resize();
    this.view3d?.resize();
    const stage_h = (this.root.querySelector('.stage') as HTMLElement | null)?.clientHeight ?? 0;
    const show3d = this.webgl && store.settings.view === '3d';
    (this.root.querySelector('.zoom-stack') as HTMLElement | null)?.classList.toggle(
      'hidden',
      show3d || stage_h < 170,
    );
  }

  private layoutChrome(): void {
    const app = this.root.querySelector('.app') as HTMLElement | null;
    if (!app) return;
    const vv = window.visualViewport;
    const h = Math.round(vv?.height ?? window.innerHeight);
    const top = Math.round(vv?.offsetTop ?? 0);
    app.style.height = `${h}px`;
    app.style.top = `${top}px`;
    const sheet = this.root.querySelector<HTMLElement>('[data-ref="sheet"]');
    if (
      !sheet ||
      sheet.classList.contains('hidden') ||
      window.matchMedia('(min-width: 900px)').matches
    ) {
      if (sheet && window.matchMedia('(min-width: 900px)').matches) sheet.style.height = '';
      return;
    }
    const focused = document.activeElement as HTMLElement | null;
    const typing = !!(
      focused &&
      this.root.contains(focused) &&
      (focused.tagName === 'INPUT' || focused.tagName === 'TEXTAREA')
    );
    app.classList.toggle('kb-open', typing && h < 580);
    const topH = (this.root.querySelector('.topbar') as HTMLElement | null)?.offsetHeight ?? 52;
    const stageBar = this.root.querySelector('.stage-bar') as HTMLElement | null;
    const barH = stageBar && !stageBar.classList.contains('hidden') ? stageBar.offsetHeight : 0;
    const modeH = (this.root.querySelector('.modebar') as HTMLElement | null)?.offsetHeight ?? 52;
    const tools = this.root.querySelector('.tools') as HTMLElement | null;
    const toolsHidden =
      !tools || tools.style.display === 'none' || app.classList.contains('kb-open');
    const toolsH = toolsHidden ? 0 : tools.offsetHeight;
    const dock = this.root.querySelector('.dock') as HTMLElement | null;
    const dockPad = dock ? parseFloat(getComputedStyle(dock).paddingBottom) || 0 : 0;
    const reserved = topH + barH + modeH + toolsH + dockPad;
    const minStage = Math.min(
      140,
      Math.max(typing ? 72 : 88, Math.round(h * (h < 420 ? 0.2 : 0.26))),
    );
    const maxSheet = Math.max(40, h - reserved - minStage);
    let target: number;
    if (this.sheetState === 'collapsed') {
      const handle = sheet.querySelector('.sheet-handle') as HTMLElement | null;
      const tabs = sheet.querySelector('.sheet-tabs') as HTMLElement | null;
      target = (handle?.offsetHeight ?? 22) + (tabs?.offsetHeight ?? 0);
    } else if (this.sheetState === 'half') {
      const floor = h < 420 ? 96 : 292;
      const ratio = h < 420 ? 0.28 : 0.38;
      target = Math.min(maxSheet, Math.max(floor, Math.round(h * ratio)));
    } else {
      target = maxSheet;
    }
    if (typing) target = Math.min(maxSheet, Math.max(target, Math.min(maxSheet, 200)));
    sheet.style.height = `${Math.min(target, maxSheet)}px`;
    if (typing && focused) {
      requestAnimationFrame(() => focused.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
    }
  }

  private cycleSheet(): void {
    const order: Array<'collapsed' | 'half' | 'full'> = ['collapsed', 'half', 'full'];
    this.sheetState = order[(order.indexOf(this.sheetState) + 1) % order.length];
    this.sync();
  }

  private openRoomsPanel(): void {
    if (this.mode !== 'edit') this.applyMode('edit', true);
    this.sheetTab = 'rooms';
    this.sheetState = 'half';
    if (!store.selectedRoomId && store.plan.rooms[0]) store.selectRoom(store.plan.rooms[0].id);
    this.sync();
  }

  private addDefaultRoom(): void {
    const b = planBounds(store.plan.rooms, store.plan.furniture);
    const x = Number.isFinite(b.max.x) ? b.max.x + 40 : 0;
    const y = Number.isFinite(b.min.y) ? b.min.y : 0;
    const id = newId('room');
    const n = store.plan.rooms.length + 1;
    store.mutate((plan) => {
      plan.rooms.push({
        id,
        name: `${t(store.settings.lang, 'roomSize')} ${n}`,
        height: DEFAULT_HEIGHT,
        wallThickness: DEFAULT_WALL,
        vertices: rectVertices(x, y, 400, 300),
        openings: [],
        floorColor: '#c9c3b6',
        wallColor: '#efeae0',
      });
    });
    store.selectRoom(id);
    this.sheetTab = 'rooms';
    if (this.sheetState === 'collapsed') this.sheetState = 'half';
    requestAnimationFrame(() => this.view2d.fit());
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
    const opening = store.selectedOpening;
    if (opening && store.selectedRoomId) {
      const room_id = store.selectedRoomId;
      store.mutate((plan) => {
        const room = plan.rooms.find((r) => r.id === room_id);
        if (room) room.openings = room.openings.filter((o) => o.id !== opening.id);
      });
      store.selectRoom(room_id);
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
    store.setPlan(emptyPlan('Plan'), true);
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
    this.toastTimer = window.setTimeout(() => {
      el.classList.add('hidden');
    }, 2400);
  }

  private openMenu(): void {
    this.el('[data-ref="toast"]').classList.add('hidden');
    const lang = store.settings.lang;
    const s = store.settings;
    this.el('[data-ref="menu"]').classList.remove('hidden');
    this.el('[data-ref="menu"]').innerHTML = `
      <div class="menu-card">
        <h2>${t(lang, 'menu')}</h2>
        <div class="menu-scroll">
        <div class="stack">
          <button type="button" data-act="new">${icon('plus')}<span>${t(lang, 'newPlan')}</span></button>
          <button type="button" data-act="wizard">${icon('home')}<span>${t(lang, 'roomWizard')}</span></button>
          <button type="button" data-act="templates">${icon('spark')}<span>${t(lang, 'templates')}</span></button>
          <button type="button" data-act="demo">${icon('eye')}<span>${t(lang, 'demoRoom')}</span></button>
          <button type="button" data-act="projects">${icon('folder')}<span>${t(lang, 'projects')}</span></button>
          <button type="button" data-act="save-project">${icon('save')}<span>${t(lang, 'saveProject')}</span></button>
          <button type="button" data-act="save">${icon('save')}<span>${t(lang, 'save')}</span></button>
          <button type="button" data-act="load">${icon('folder')}<span>${t(lang, 'load')}</span></button>
          <button type="button" data-act="png">${icon('image')}<span>${t(lang, 'exportPng')}</span></button>
          <button type="button" data-act="pdf">${icon('image')}<span>${t(lang, 'exportPdf')}</span></button>
          <button type="button" data-act="share">${icon('share')}<span>${t(lang, 'share')}</span></button>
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
          <button type="button" data-act="theme">${icon(store.settings.theme === 'dark' ? 'sun' : 'moon')}<span>${store.settings.theme === 'dark' ? t(lang, 'lightMode') : t(lang, 'darkMode')}</span></button>
        </div>
        </div>
        <button type="button" class="ghost menu-close" data-close="1">${t(lang, 'close')}</button>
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
          <button type="button" class="icon-btn ghost" data-close="1" title="${t(lang, 'close')}">${icon('close')}</button>
        </h2>
        <ul class="help-list">${items}</ul>
      </div>`;
  }

  openOnboarding(): void {
    const lang = store.settings.lang;
    const modal = this.el('[data-ref="modal"]');
    modal.classList.remove('hidden');
    modal.classList.add('start-modal');
    modal.innerHTML = `
      <div class="modal-card start-card">
        <div class="start-hero">
          <p class="start-kicker">${t(lang, 'startKicker')}</p>
          <h2>${t(lang, 'onboardingTitle')}</h2>
          <p>${t(lang, 'onboardingBody')}</p>
        </div>
        <div class="tpl-grid">
          ${this.template_cards(lang)}
        </div>
        <div class="start-actions">
          <button type="button" class="primary" data-act="start-empty">${icon('home')}<span>${t(lang, 'roomWizard')}</span></button>
          <button type="button" class="ghost" data-act="start-demo">${t(lang, 'startDemo')}</button>
        </div>
      </div>`;
  }

  private template_cards(lang: typeof store.settings.lang): string {
    return VORLAGEN.map(
      (v) => `<button type="button" class="tpl-card" data-tpl="${v.id}">
        <span class="tpl-preview">${tpl_preview(v.id)}</span>
        <strong>${t(lang, v.key)}</strong>
        <small>${t(lang, `${v.key}Hint`)}</small>
      </button>`,
    ).join('');
  }

  private sync(): void {
    this.view2d.draw();
    this.view3d?.syncFromStore();
    this.el('[data-ref="collision"]').classList.toggle('hidden', !this.view2d.colliding);
    this.el('[data-ref="collision"]').textContent = this.msg('collision');
    if (store.selectedFurnitureId && store.selectedFurnitureId !== this.lastFurnSel) {
      this.sheetTab = 'furniture';
      if (this.mode === 'edit' && this.sheetState === 'collapsed') this.sheetState = 'half';
    } else if (
      !store.selectedFurnitureId &&
      store.selectedRoomId &&
      store.selectedRoomId !== this.lastRoomSel
    ) {
      this.sheetTab = 'rooms';
      if (this.mode === 'edit' && this.sheetState === 'collapsed') this.sheetState = 'half';
    }
    this.lastFurnSel = store.selectedFurnitureId;
    this.lastRoomSel = store.selectedRoomId;
    const lang = store.settings.lang;
    document.documentElement.lang = lang;
    document.documentElement.dataset.theme = store.settings.theme;
    const key = [
      lang,
      store.settings.theme,
      store.settings.view,
      store.tool,
      this.mode,
      store.selectedFurnitureId,
      store.selectedRoomId,
      store.selectedOpeningId,
      store.selectedEdge?.edge,
      this.catalog_query,
      this.view3d?.walk,
      store.history.canUndo,
      store.history.canRedo,
      this.category,
      this.sheetState,
      this.sheetTab,
      this.view3d?.ceiling,
      store.plan.name,
      store.plan.rooms
        .map((r) => {
          const s = roomRectSize(r.vertices);
          return `${r.id}:${r.name}:${Math.round(s.w)}x${Math.round(s.d)}x${Math.round(r.height)}`;
        })
        .join(','),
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
    const root = this.el('[data-ref="body"]');
    const f = store.selectedFurniture;
    if (f) {
      for (const name of ['x', 'y', 'w', 'd', 'h', 'rot'] as const) {
        const input = root.querySelector<HTMLInputElement>(`[data-f="${name}"]`);
        if (input && document.activeElement !== input) input.value = String(Math.round(f[name]));
      }
    }
    const room = store.selectedRoom;
    if (room && isAxisAlignedRect(room.vertices)) {
      const size = roomRectSize(room.vertices);
      const wIn = root.querySelector<HTMLInputElement>('[data-r="width"]');
      const dIn = root.querySelector<HTMLInputElement>('[data-r="depth"]');
      if (wIn && document.activeElement !== wIn) wIn.value = String(Math.round(size.w));
      if (dIn && document.activeElement !== dIn) dIn.value = String(Math.round(size.d));
    }
  }

  private renderChrome(): void {
    const lang = store.settings.lang;
    document.documentElement.lang = lang;
    document.documentElement.dataset.theme = store.settings.theme;
    const plan_name = store.plan.name === 'Untitled' ? this.msg('appName') : store.plan.name;
    this.el('[data-ref="title"]').textContent = plan_name || this.msg('appName');
    const v2 = this.root.querySelector('[data-view="2d"]') as HTMLButtonElement;
    const v3 = this.root.querySelector('[data-view="3d"]') as HTMLButtonElement;
    v2.textContent = '2D';
    v3.textContent = '3D';
    v2.title = this.msg('view2d');
    v3.title = this.msg('view3d');
    v2.classList.toggle('active', store.settings.view === '2d');
    v3.classList.toggle('active', store.settings.view === '3d');
    (this.root.querySelector('[data-mode="look"]') as HTMLElement).innerHTML =
      `${icon('eye')}<span>${this.msg('look')}</span>`;
    (this.root.querySelector('[data-mode="edit"]') as HTMLElement).innerHTML =
      `${icon('pencil')}<span>${this.msg('edit')}</span>`;
    this.root.querySelector('[data-mode="look"]')?.classList.toggle('active', this.mode === 'look');
    this.root.querySelector('[data-mode="edit"]')?.classList.toggle('active', this.mode === 'edit');
    (this.root.querySelector('[data-act="undo"]') as HTMLButtonElement).disabled =
      !store.history.canUndo;
    (this.root.querySelector('[data-act="redo"]') as HTMLButtonElement).disabled =
      !store.history.canRedo;
    (this.root.querySelector('[data-act="undo"]') as HTMLElement).title = this.msg('undo');
    (this.root.querySelector('[data-act="redo"]') as HTMLElement).title = this.msg('redo');
    const roomsBtn = this.root.querySelector('[data-act="rooms"]') as HTMLElement | null;
    if (roomsBtn) {
      roomsBtn.innerHTML = `${icon('rooms')}<span>${this.msg('rooms')}</span>`;
      roomsBtn.classList.toggle('active', this.mode === 'edit' && this.sheetTab === 'rooms');
    }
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
    const walk_btn = t3.querySelector('[data-act="walk"]');
    if (!walk_btn) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.act = 'walk';
      t3.appendChild(b);
    }
    const walk_el = t3.querySelector('[data-act="walk"]') as HTMLButtonElement;
    walk_el.textContent = this.msg('walk');
    walk_el.classList.toggle('active', !!this.view3d?.walk);
    this.el('[data-ref="walkpad"]').classList.toggle('hidden', !this.view3d?.walk || !show3d);
    const zin = this.root.querySelector('[data-act="zoom-in"]') as HTMLElement;
    const zout = this.root.querySelector('[data-act="zoom-out"]') as HTMLElement;
    zin.title = this.msg('zoomIn');
    zout.title = this.msg('zoomOut');
    const stage_h = (this.root.querySelector('.stage') as HTMLElement | null)?.clientHeight ?? 0;
    (this.root.querySelector('.zoom-stack') as HTMLElement).classList.toggle(
      'hidden',
      show3d || stage_h < 170,
    );
    v3.disabled = false;
    if (!this.webgl) v3.setAttribute('data-unavailable', '1');
    else v3.removeAttribute('data-unavailable');
    v3.title = this.webgl ? this.msg('view3d') : this.msg('webglNotice');
    const tools = this.el('[data-ref="tools"]');
    tools.style.display = this.mode === 'edit' ? 'flex' : 'none';
    const tool_icon: Record<string, string> = {
      select: 'select',
      rect: 'rooms',
      poly: 'pencil',
      door: 'door',
      window: 'window',
      measure: 'ruler',
      delete: 'trash',
    };
    const toolBtn = (id: import('../model/store').Tool, label: string) =>
      `<button type="button" data-tool="${id}" title="${label}" class="${store.tool === id ? 'active' : ''}">${icon(tool_icon[id] ?? 'select')}<span>${label}</span></button>`;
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
    const sheet = this.el('[data-ref="sheet"]');
    const showSheet = this.mode === 'edit';
    sheet.classList.toggle('hidden', !showSheet);
    sheet.dataset.state = this.sheetState;
    const cats = this.el('[data-ref="cats"]');
    const tabBtn = (id: 'furniture' | 'rooms', label: string) =>
      `<button type="button" data-sheet="${id}" class="${this.sheetTab === id ? 'active' : ''}">${label}</button>`;
    cats.innerHTML =
      tabBtn('furniture', this.msg('furnitureTab')) + tabBtn('rooms', this.msg('roomsTab'));
    this.el('[data-ref="body"]').innerHTML = this.bodyHtml();
    this.view2d.draw();
    this.resize();
  }

  private bodyHtml(): string {
    const lang = store.settings.lang;
    if (this.sheetTab === 'rooms') return this.roomsHtml();
    const f = store.selectedFurniture;
    if (f) {
      return `
        <div class="props">
          <p class="span2 area-line">${this.msg('furnitureList')}</p>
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
            <button type="button" data-act="mirror">${this.msg('mirror')}</button>
            <button type="button" data-act="dup">${this.msg('duplicate')}</button>
            <button type="button" class="danger" data-act="del">${this.msg('delete')}</button>
          </div>
        </div>`;
    }
    const cats = CATEGORIES.map(
      (c) =>
        `<button type="button" data-cat="${c}" class="${this.category === c ? 'active' : ''}">${cat_icon(c)}<span>${catLabel(lang, c)}</span></button>`,
    ).join('');
    const q = this.catalog_query.trim().toLowerCase();
    const pool = q
      ? CATALOG.filter((c) => itemLabel(lang, c.id).toLowerCase().includes(q))
      : CATALOG.filter((c) => c.category === this.category);
    const items = pool
      .map(
        (c) => `
        <button type="button" class="cat-item" data-item="${c.id}">
          <span class="thumb" style="--swatch:${c.color}">${kind_icon(c.kind)}</span>
          <strong>${itemLabel(lang, c.id)}</strong>
          <small>${c.w}×${c.d}×${c.h} cm</small>
        </button>`,
      )
      .join('');
    const custom = `<button type="button" class="cat-item" data-act="custom">
          <span class="thumb" style="--swatch:#d7c4a4">${icon('plus')}</span>
          <strong>${this.msg('customFurniture')}</strong>
          <small>${this.msg('width')} × ${this.msg('depth')}</small>
        </button>`;
    return `<input class="catalog-search" data-ref="catalog-q" value="${escapeAttr(this.catalog_query)}" placeholder="${this.msg('searchCatalog')}" />
      <div class="sheet-cats">${cats}</div>
      ${items || !q ? `<div class="catalog-grid">${q ? '' : custom}${items}</div>` : `<p class="empty">${this.msg('emptyCatalog')}</p>`}`;
  }

  private roomsHtml(): string {
    const rooms = store.plan.rooms;
    const list =
      rooms
        .map((r) => {
          const size = roomRectSize(r.vertices);
          const area = room_area_m2(r.vertices).toFixed(1);
          const dim = isAxisAlignedRect(r.vertices)
            ? `${Math.round(size.w)} × ${Math.round(size.d)} cm · ${area} m²`
            : `${r.vertices.length} ${this.msg('wall')} · ${area} m²`;
          const active = store.selectedRoomId === r.id ? 'active' : '';
          return `<button type="button" class="room-item ${active}" data-select-room="${r.id}">
            <strong>${escapeAttr(r.name || r.id)}</strong>
            <small>${dim}</small>
          </button>`;
        })
        .join('') || `<p>${this.msg('noRooms')}</p>`;
    const room = store.selectedRoom;
    let details = '';
    if (room) {
      const rect = isAxisAlignedRect(room.vertices);
      const size = roomRectSize(room.vertices);
      const walls = room.vertices
        .map((_, i) => {
          const len = Math.round(edgeLength(room.vertices, i));
          return `<label>${this.msg('wall')} ${i + 1} (cm)<input type="number" data-r="wall:${i}" value="${len}" /></label>`;
        })
        .join('');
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
      details = `
        <div class="props">
          <label class="span2">${this.msg('name')}<input data-r="name" value="${escapeAttr(room.name)}" /></label>
          ${
            rect
              ? `<label>${this.msg('width')} (cm)<input type="number" data-r="width" value="${Math.round(size.w)}" /></label>
                 <label>${this.msg('depth')} (cm)<input type="number" data-r="depth" value="${Math.round(size.d)}" /></label>`
              : ''
          }
          <label>${this.msg('height')} (cm)<input type="number" data-r="height" value="${Math.round(room.height)}" /></label>
          <label>${this.msg('wallThickness')} (cm)<input type="number" data-r="wallThickness" value="${Math.round(room.wallThickness)}" /></label>
          ${rect ? `<p class="span2" style="margin:0;color:var(--muted);font-size:12px">${this.msg('dimensions')}: ${Math.round(size.w)} × ${Math.round(size.d)} cm</p>` : `<div class="span2">${walls}</div>`}
          <p class="span2 area-line">${this.msg('area')}: ${room_area_m2(room.vertices).toFixed(2)} m² · ${this.msg('totalArea')}: ${plan_area_m2(store.plan.rooms).toFixed(2)} m²</p>
          <label>${this.msg('wallColor')}<input type="color" data-r="color" value="${toHex(room.wallColor)}" /></label>
          <label>${this.msg('floorMaterial')}<input type="color" data-r="floor" value="${toHex(room.floorColor)}" /></label>
          <div class="span2 chips">${WALL_PRESETS.map((c) => `<button type="button" data-wall="${c}" style="background:${c}" title="${this.msg('wallColor')}"></button>`).join('')}</div>
          <div class="span2 chips">${FLOOR_PRESETS.map((p) => `<button type="button" data-floor="${p.id}" class="${room.floorMaterial === p.id ? 'active' : ''}">${this.msg('mat_' + p.id)}</button>`).join('')}</div>
          ${openings}
          <div class="row">
            ${store.selectedOpening?.type === 'door' ? `<button type="button" data-act="flip-door">${this.msg('flipDoor')}</button>` : ''}
            <button type="button" class="danger" data-act="del">${this.msg('delete')}</button>
          </div>
        </div>`;
    }
    return `
      <p class="area-line">${this.msg('totalArea')}: ${plan_area_m2(rooms).toFixed(2)} m²</p>
      <div class="room-list">${list}</div>
      ${details}
      <div class="row room-actions">
        <button type="button" data-act="add-room">${this.msg('addRoom')}</button>
        <button type="button" data-tool="rect">${this.msg('toolRect')}</button>
        <button type="button" data-tool="poly">${this.msg('toolPoly')}</button>
      </div>`;
  }

  private on_walk_hold(e: Event, down: boolean): void {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-walk]');
    if (!btn || !this.view3d) return;
    const dir = btn.dataset.walk;
    const v = down ? 1 : 0;
    if (dir === 'f') this.view3d.walk_forward = v;
    if (dir === 'b') this.view3d.walk_forward = -v;
    if (dir === 'l') this.view3d.walk_strafe = -v;
    if (dir === 'r') this.view3d.walk_strafe = v;
  }

  private flip_door(): void {
    const opening = store.selectedOpening;
    const room_id = store.selectedRoomId;
    if (!opening || !room_id || opening.type !== 'door') return;
    store.mutate((plan) => {
      const o = plan.rooms.find((r) => r.id === room_id)?.openings.find((x) => x.id === opening.id);
      if (o) o.swing = o.swing === -1 ? 1 : -1;
    });
  }

  private set_floor(id: FloorMaterial): void {
    const room = store.selectedRoom;
    if (!room) return;
    const preset = floor_preset(id);
    store.mutate((plan) => {
      const r = plan.rooms.find((x) => x.id === room.id);
      if (!r) return;
      r.floorMaterial = id;
      if (id !== 'farbe') r.floorColor = preset.color;
    });
  }

  private set_wall(color: string): void {
    const room = store.selectedRoom;
    if (!room) return;
    store.mutate((plan) => {
      const r = plan.rooms.find((x) => x.id === room.id);
      if (r) r.wallColor = color;
    });
  }

  private load_template(id: VorlageId): void {
    storageSet(ONBOARD_KEY, '1');
    store.setPlan(vorlage(id), true);
    store.projectId = create_project(store.plan);
    this.el('[data-ref="modal"]').classList.add('hidden');
    this.el('[data-ref="modal"]').classList.remove('start-modal');
    this.afterPlanLoad();
    this.applyMode('edit', true);
  }

  private open_templates(): void {
    this.el('[data-ref="menu"]').classList.add('hidden');
    const lang = store.settings.lang;
    const modal = this.el('[data-ref="modal"]');
    modal.classList.remove('hidden');
    modal.classList.remove('start-modal');
    modal.innerHTML = `
      <div class="modal-card">
        <h2>${t(lang, 'templates')}</h2>
        <div class="tpl-grid">${this.template_cards(lang)}</div>
        <p><button type="button" class="ghost" data-close="1" style="width:100%;text-align:center;margin-top:12px">${t(lang, 'close')}</button></p>
      </div>`;
  }

  private open_wizard(): void {
    this.el('[data-ref="menu"]').classList.add('hidden');
    const lang = store.settings.lang;
    this.el('[data-ref="modal"]').classList.remove('hidden');
    this.el('[data-ref="modal"]').innerHTML = `
      <div class="modal-card">
        <h2>${t(lang, 'roomWizard')}</h2>
        <p>${t(lang, 'roomWizardHint')}</p>
        <div class="props">
          <label class="span2">${t(lang, 'name')}<input data-ref="wiz-name" value="${t(lang, 'roomSize')}" /></label>
          <label>${t(lang, 'width')} (cm)<input type="number" data-ref="wiz-w" value="400" /></label>
          <label>${t(lang, 'depth')} (cm)<input type="number" data-ref="wiz-d" value="320" /></label>
          <label>${t(lang, 'height')} (cm)<input type="number" data-ref="wiz-h" value="250" /></label>
          <label>${t(lang, 'wallColor')}<input type="color" data-ref="wiz-wall" value="#efeae0" /></label>
          <label class="span2">${t(lang, 'floorMaterial')}
            <select data-ref="wiz-floor">
              ${FLOOR_PRESETS.map((p) => `<option value="${p.id}">${t(lang, 'mat_' + p.id)}</option>`).join('')}
            </select>
          </label>
          <label class="span2 checks"><span><input type="checkbox" data-ref="wiz-door" checked /> ${t(lang, 'includeDoor')}</span></label>
          <label class="span2 checks"><span><input type="checkbox" data-ref="wiz-window" checked /> ${t(lang, 'includeWindow')}</span></label>
        </div>
        <div class="row" style="display:flex;gap:8px;margin-top:12px">
          <button type="button" data-act="wizard-apply">${t(lang, 'createRoom')}</button>
          <button type="button" class="ghost" data-close="1">${t(lang, 'cancel')}</button>
        </div>
      </div>`;
  }

  private apply_wizard(): void {
    const name = this.el<HTMLInputElement>('[data-ref="wiz-name"]').value || this.msg('roomSize');
    const w = Math.max(80, Number(this.el<HTMLInputElement>('[data-ref="wiz-w"]').value) || 400);
    const d = Math.max(80, Number(this.el<HTMLInputElement>('[data-ref="wiz-d"]').value) || 320);
    const height = Math.max(
      200,
      Number(this.el<HTMLInputElement>('[data-ref="wiz-h"]').value) || 250,
    );
    const wall = this.el<HTMLInputElement>('[data-ref="wiz-wall"]').value;
    const material = this.el<HTMLSelectElement>('[data-ref="wiz-floor"]').value as FloorMaterial;
    const door = this.el<HTMLInputElement>('[data-ref="wiz-door"]').checked;
    const window_on = this.el<HTMLInputElement>('[data-ref="wiz-window"]').checked;
    const preset = floor_preset(material);
    const plan = raum_nach_mass({
      name,
      w,
      d,
      height,
      wall,
      floor: preset.color,
      material,
      door,
      window: window_on,
    });
    storageSet(ONBOARD_KEY, '1');
    store.setPlan(plan, true);
    store.projectId = create_project(plan);
    this.el('[data-ref="modal"]').classList.add('hidden');
    this.el('[data-ref="modal"]').classList.remove('start-modal');
    this.afterPlanLoad();
    this.applyMode('edit', true);
    this.sheetTab = 'furniture';
  }

  private open_custom(): void {
    const lang = store.settings.lang;
    this.el('[data-ref="modal"]').classList.remove('hidden');
    this.el('[data-ref="modal"]').innerHTML = `
      <div class="modal-card">
        <h2>${t(lang, 'customFurniture')}</h2>
        <div class="props">
          <label class="span2">${t(lang, 'name')}<input data-ref="cus-name" value="${t(lang, 'customFurniture')}" /></label>
          <label>${t(lang, 'width')} (cm)<input type="number" data-ref="cus-w" value="80" /></label>
          <label>${t(lang, 'depth')} (cm)<input type="number" data-ref="cus-d" value="40" /></label>
          <label>${t(lang, 'height')} (cm)<input type="number" data-ref="cus-h" value="75" /></label>
          <label>${t(lang, 'color')}<input type="color" data-ref="cus-color" value="#c4a574" /></label>
        </div>
        <div class="row" style="display:flex;gap:8px;margin-top:12px">
          <button type="button" data-act="custom-apply">${t(lang, 'apply')}</button>
          <button type="button" class="ghost" data-close="1">${t(lang, 'cancel')}</button>
        </div>
      </div>`;
  }

  private apply_custom(): void {
    const name = this.el<HTMLInputElement>('[data-ref="cus-name"]').value;
    const w = Math.max(10, Number(this.el<HTMLInputElement>('[data-ref="cus-w"]').value) || 80);
    const d = Math.max(10, Number(this.el<HTMLInputElement>('[data-ref="cus-d"]').value) || 40);
    const h = Math.max(5, Number(this.el<HTMLInputElement>('[data-ref="cus-h"]').value) || 75);
    const color = this.el<HTMLInputElement>('[data-ref="cus-color"]').value;
    const room = store.selectedRoom ?? store.plan.rooms[0];
    const x = room ? room.vertices.reduce((s, v) => s + v.x, 0) / room.vertices.length : 200;
    const y = room ? room.vertices.reduce((s, v) => s + v.y, 0) / room.vertices.length : 200;
    const f: Furniture = {
      id: newId('f'),
      catalogId: 'custom',
      name,
      x,
      y,
      rot: 0,
      w,
      d,
      h,
      color,
    };
    store.mutate((plan) => {
      plan.furniture.push(f);
    });
    store.selectFurniture(f.id);
    this.el('[data-ref="modal"]').classList.add('hidden');
    this.applyMode('edit', true);
  }

  private keep_project(): void {
    const id = store.projectId ?? create_project(store.plan);
    store.projectId = id;
    save_project(id, store.plan);
    this.toast(this.msg('toastProject'));
  }

  private open_projects(): void {
    const lang = store.settings.lang;
    const rows = list_projects()
      .map(
        (p) => `<div class="row" style="display:flex;gap:6px">
          <button type="button" data-project="${p.id}" style="flex:1">${escapeAttr(p.name)}</button>
          <button type="button" class="danger" data-drop-project="${p.id}">×</button>
        </div>`,
      )
      .join('');
    this.el('[data-ref="menu"]').classList.add('hidden');
    this.el('[data-ref="modal"]').classList.remove('hidden');
    this.el('[data-ref="modal"]').innerHTML = `
      <div class="modal-card">
        <h2>${t(lang, 'projects')}</h2>
        <div class="stack">${rows || `<p>${t(lang, 'noRooms')}</p>`}</div>
        <p><button type="button" class="ghost" data-close="1" style="width:100%;text-align:center;margin-top:12px">${t(lang, 'close')}</button></p>
      </div>`;
  }

  private open_saved(id: string): void {
    const plan = load_project(id);
    if (!plan) return;
    store.projectId = id;
    store.setPlan(plan, true);
    this.el('[data-ref="modal"]').classList.add('hidden');
    this.afterPlanLoad();
  }

  private async export_pdf(): Promise<void> {
    const canvas = this.view2d.exportPngFitted(1600);
    const jpeg = await canvas_jpeg(canvas);
    const lines = [
      `${this.msg('totalArea')}: ${plan_area_m2(store.plan.rooms).toFixed(2)} m2`,
      ...store.plan.rooms.map((r) => `${r.name}: ${room_area_m2(r.vertices).toFixed(2)} m2`),
      `${this.msg('furnitureList')}: ${store.plan.furniture.length}`,
    ];
    const blob = jpeg_pdf(
      jpeg,
      canvas.width,
      canvas.height,
      store.plan.name || this.msg('pdfTitle'),
      lines,
    );
    this.download(blob, `${store.plan.name || 'plan'}.pdf`);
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
