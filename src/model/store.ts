import { History } from './history';
import { clonePlan, emptyPlan, type Furniture, type Plan, type Room } from './types';
import { planFromJson, planToJson } from './serialize';

const SAVE_KEY = 'raumplaner.plan.v1';
const SETTINGS_KEY = 'raumplaner.settings.v1';

export type Lang = 'de' | 'en';
export type ViewMode = '2d' | '3d';
export type Tool = 'select' | 'rect' | 'poly' | 'door' | 'window' | 'measure' | 'delete';

export interface Settings {
  lang: Lang;
  view: ViewMode;
  showExisting: boolean;
  showDims: boolean;
  showGrid: boolean;
  snap: boolean;
}

const defaultSettings = (): Settings => ({
  lang: typeof navigator !== 'undefined' && navigator.language.startsWith('de') ? 'de' : 'en',
  view: '2d',
  showExisting: true,
  showDims: true,
  showGrid: true,
  snap: true,
});

type Listener = () => void;

export class Store {
  plan: Plan = emptyPlan();
  settings: Settings = defaultSettings();
  selectedFurnitureId: string | null = null;
  selectedRoomId: string | null = null;
  selectedEdge: { roomId: string; edge: number } | null = null;
  tool: Tool = 'select';
  dirty = false;
  readonly history = new History();
  private listeners: Listener[] = [];

  on(fn: Listener): () => void {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== fn);
    };
  }

  private emit(): void {
    this.dirty = true;
    for (const l of this.listeners) l();
    this.scheduleSave();
  }

  private saveTimer = 0;
  private scheduleSave(): void {
    if (typeof window === 'undefined') return;
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.autosave(), 250);
  }

  autosave(): void {
    try {
      localStorage.setItem(SAVE_KEY, planToJson(this.plan));
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    } catch {
      /* quota / private mode */
    }
  }

  loadAutosave(): boolean {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      this.plan = planFromJson(raw);
      const s = localStorage.getItem(SETTINGS_KEY);
      if (s) this.settings = { ...defaultSettings(), ...JSON.parse(s) };
      this.history.clear();
      this.emit();
      return true;
    } catch {
      return false;
    }
  }

  setPlan(plan: Plan, record = false): void {
    if (record) this.history.push(this.plan);
    this.plan = clonePlan(plan);
    this.emit();
  }

  beginChange(): void {
    this.history.push(this.plan);
  }

  commit(): void {
    this.emit();
  }

  mutate(fn: (plan: Plan) => void, record = true): void {
    if (record) this.history.push(this.plan);
    const next = clonePlan(this.plan);
    fn(next);
    this.plan = next;
    this.emit();
  }

  undo(): void {
    const p = this.history.undo(this.plan);
    if (p) {
      this.plan = p;
      this.emit();
    }
  }

  redo(): void {
    const p = this.history.redo(this.plan);
    if (p) {
      this.plan = p;
      this.emit();
    }
  }

  setTool(t: Tool): void {
    this.tool = t;
    this.emit();
  }

  setSettings(partial: Partial<Settings>): void {
    this.settings = { ...this.settings, ...partial };
    this.emit();
  }

  selectFurniture(id: string | null): void {
    this.selectedFurnitureId = id;
    if (id) {
      this.selectedRoomId = null;
      this.selectedEdge = null;
    }
    this.emit();
  }

  selectRoom(id: string | null, edge: number | null = null): void {
    this.selectedRoomId = id;
    this.selectedEdge = id != null && edge != null ? { roomId: id, edge } : null;
    if (id) this.selectedFurnitureId = null;
    this.emit();
  }

  get selectedFurniture(): Furniture | null {
    return this.plan.furniture.find((f) => f.id === this.selectedFurnitureId) ?? null;
  }

  get selectedRoom(): Room | null {
    return this.plan.rooms.find((r) => r.id === this.selectedRoomId) ?? null;
  }
}

export const store = new Store();
