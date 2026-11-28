import { clonePlan, type Plan } from './types';

const MAX = 80;

export class History {
  private past: Plan[] = [];
  private future: Plan[] = [];

  clear(): void {
    this.past = [];
    this.future = [];
  }

  push(plan: Plan): void {
    this.past.push(clonePlan(plan));
    if (this.past.length > MAX) this.past.shift();
    this.future = [];
  }

  undo(current: Plan): Plan | null {
    const prev = this.past.pop();
    if (!prev) return null;
    this.future.push(clonePlan(current));
    return prev;
  }

  redo(current: Plan): Plan | null {
    const next = this.future.pop();
    if (!next) return null;
    this.past.push(clonePlan(current));
    return next;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }
  get canRedo(): boolean {
    return this.future.length > 0;
  }
}
