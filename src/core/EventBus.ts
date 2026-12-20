import type { DeathRecord } from './schemas';

export interface BusEvents {
  'state:changed': undefined;
  'explore:room': { roomId: string };
  /** A hero has just died; scenes play the 5–6 frame death animation (#32). */
  death: DeathRecord;
  'toast': { key: string; vars?: Record<string, string | number> };
  'ui:refresh': undefined;
  'ui:openMap': undefined;
  'ui:openSave': undefined;
  'prototype:end': undefined;
  fx: { kind: 'flash' | 'fade'; durationMs?: number };
  'longAction:start': { id: string; durationMs: number; labelKey?: string };
  'longAction:end': { id: string };
  ending: { id: string };
}

type Handler<K extends keyof BusEvents> = (payload: BusEvents[K]) => void;

export class EventBus {
  private listeners = new Map<string, Set<(payload: never) => void>>();

  on<K extends keyof BusEvents>(type: K, fn: Handler<K>): () => void {
    const set = this.listeners.get(type) ?? new Set();
    const wrapped = fn as (payload: never) => void;
    set.add(wrapped);
    this.listeners.set(type, set);
    return () => {
      set.delete(wrapped);
    };
  }

  emit<K extends keyof BusEvents>(type: K, payload: BusEvents[K]): void {
    const set = this.listeners.get(type);
    if (!set) return;
    for (const fn of [...set]) fn(payload as never);
  }

  clear(): void {
    this.listeners.clear();
  }
}
