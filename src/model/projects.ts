import { storageGet, storageRemove, storageSet } from '../storage';
import { planFromJson, planToJson } from './serialize';
import { emptyPlan, newId, type Plan } from './types';

const INDEX_KEY = 'raumplaner.projects.v1';
const CURRENT_KEY = 'raumplaner.project.current';
const LEGACY_KEY = 'raumplaner.plan.v1';

export interface ProjectMeta {
  id: string;
  name: string;
  updated: number;
}

function plan_key(id: string): string {
  return `raumplaner.project.${id}`;
}

function read_index(): ProjectMeta[] {
  try {
    const raw = storageGet(INDEX_KEY);
    if (!raw) return [];
    const data = JSON.parse(raw) as ProjectMeta[];
    return Array.isArray(data) ? data.filter((p) => p && typeof p.id === 'string') : [];
  } catch {
    return [];
  }
}

function write_index(list: ProjectMeta[]): void {
  storageSet(INDEX_KEY, JSON.stringify(list));
}

export function list_projects(): ProjectMeta[] {
  migrate_legacy();
  return read_index().sort((a, b) => b.updated - a.updated);
}

export function current_project_id(): string | null {
  migrate_legacy();
  return storageGet(CURRENT_KEY);
}

export function load_project(id: string): Plan | null {
  try {
    const raw = storageGet(plan_key(id));
    if (!raw) return null;
    return planFromJson(raw);
  } catch {
    return null;
  }
}

export function save_project(id: string, plan: Plan): void {
  storageSet(plan_key(id), planToJson(plan));
  const list = read_index().filter((p) => p.id !== id);
  list.push({ id, name: plan.name || 'Plan', updated: Date.now() });
  write_index(list);
  storageSet(CURRENT_KEY, id);
  storageSet(LEGACY_KEY, planToJson(plan));
}

export function create_project(plan: Plan): string {
  const id = newId('proj');
  save_project(id, plan);
  return id;
}

export function delete_project(id: string): void {
  storageRemove(plan_key(id));
  write_index(read_index().filter((p) => p.id !== id));
  if (storageGet(CURRENT_KEY) === id) storageRemove(CURRENT_KEY);
}

export function ensure_project(plan: Plan): string {
  migrate_legacy();
  const current = storageGet(CURRENT_KEY);
  if (current && storageGet(plan_key(current))) return current;
  return create_project(plan);
}

function migrate_legacy(): void {
  if (read_index().length) return;
  const raw = storageGet(LEGACY_KEY);
  if (!raw) return;
  try {
    const plan = planFromJson(raw);
    create_project(plan);
  } catch {
    create_project(emptyPlan('Plan'));
  }
}
