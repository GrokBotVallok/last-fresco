import { describe, expect, it } from 'vitest';
import { EventBus } from '../../src/core/EventBus';

describe('EventBus', () => {
  it('delivers typed payloads to subscribers', () => {
    const bus = new EventBus();
    const rooms: string[] = [];
    const toasts: string[] = [];
    bus.on('explore:room', (payload) => rooms.push(payload.roomId));
    bus.on('toast', (payload) => toasts.push(`${payload.key}:${payload.vars?.n ?? ''}`));

    bus.emit('explore:room', { roomId: 'z1_porch' });
    bus.emit('toast', { key: 'item.picked', vars: { n: 2 } });

    expect(rooms).toEqual(['z1_porch']);
    expect(toasts).toEqual(['item.picked:2']);
  });

  it('unsubscribes with the returned function and clears all listeners', () => {
    const bus = new EventBus();
    let calls = 0;
    const off = bus.on('ui:refresh', () => {
      calls += 1;
    });
    bus.emit('ui:refresh', undefined);
    off();
    bus.emit('ui:refresh', undefined);
    expect(calls).toBe(1);

    bus.on('state:changed', () => {
      calls += 1;
    });
    bus.clear();
    bus.emit('state:changed', undefined);
    expect(calls).toBe(1);
  });

  it('is isolated per event type and handles missing listeners', () => {
    const bus = new EventBus();
    const ending: string[] = [];
    bus.on('ending', (payload) => ending.push(payload.id));
    bus.emit('state:changed', undefined);
    expect(ending).toEqual([]);
  });
});
