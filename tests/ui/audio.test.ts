import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUDIO_ALIASES, AUDIO_NAMES, AudioBus } from '../../src/ui/audio';

class FakeSource {
  buffer: unknown = null;
  loop = false;
  started = 0;
  stopped = 0;
  connect(): void {
    /* noop */
  }
  start(): void {
    this.started += 1;
  }
  stop(): void {
    this.stopped += 1;
  }
}

class FakeContext {
  state = 'suspended';
  destination = {};
  sources: FakeSource[] = [];
  createBufferSource(): FakeSource {
    const source = new FakeSource();
    this.sources.push(source);
    return source;
  }
  decodeAudioData(): Promise<unknown> {
    return Promise.resolve({ duration: 1 });
  }
  resume(): Promise<void> {
    this.state = 'running';
    return Promise.resolve();
  }
}

const contexts: FakeContext[] = [];

function context(): FakeContext | undefined {
  return contexts[0];
}

function stubAudio(available: string[]): void {
  contexts.length = 0;
  const files = new Set(available);
  vi.stubGlobal('fetch', async (url: string) => {
    const match = /audio\/([a-z0-9_]+)\.wav$/.exec(url);
    const name = match?.[1] ?? '';
    if (!files.has(name)) return { ok: false, arrayBuffer: async () => new ArrayBuffer(0) };
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(16) };
  });
  vi.stubGlobal('window', {
    AudioContext: class extends FakeContext {
      constructor() {
        super();
        contexts.push(this);
      }
    },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  contexts.length = 0;
});

describe('AudioBus prototype set', () => {
  it('declares amb_z1..z3 and sfx clips alongside retained clips', () => {
    for (const name of [
      'amb_z1',
      'amb_z2',
      'amb_z3',
      'sfx_camera',
      'sfx_ui_move',
      'sfx_ui_confirm',
      'sfx_ui_deny',
      'sfx_hit',
      'sfx_heal',
      'sfx_truth',
      'sfx_death',
      'ui',
      'battle',
      'explore',
    ]) {
      expect(AUDIO_NAMES).toContain(name);
    }
    expect(AUDIO_ALIASES.hit).toBe('sfx_hit');
    expect(AUDIO_ALIASES.heal).toBe('sfx_heal');
  });

  it('loads available clips and tolerates files missing until W4', async () => {
    stubAudio(['amb_z1', 'sfx_camera', 'sfx_hit', 'explore']);
    const bus = new AudioBus();
    await bus.load('./');
    expect(bus.loaded()).toEqual(expect.arrayContaining(['amb_z1', 'sfx_camera', 'sfx_hit', 'explore']));
    expect(bus.loaded()).not.toContain('hit');
    expect(bus.has('amb_z1')).toBe(true);
    expect(bus.has('hit')).toBe(true);
    expect(bus.has('amb_z2')).toBe(false);
    expect(bus.missing()).toEqual(expect.arrayContaining(['amb_z2', 'sfx_death', 'heal']));
  });

  it('does not reject load when the network is unavailable', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('offline');
    });
    const bus = new AudioBus();
    await expect(bus.load('./')).resolves.toBeUndefined();
    expect(bus.loaded()).toEqual([]);
  });

  it('resolves legacy heal to sfx_heal when looping and respects mute', async () => {
    stubAudio(['sfx_heal', 'sfx_hit', 'explore']);
    const bus = new AudioBus();
    await bus.load('./');
    bus.unlock();
    expect(context()).toBeDefined();
    bus.loopPlay('heal');
    await vi.waitFor(() => expect(context()?.sources).toHaveLength(1));
    expect(context()?.sources[0]?.loop).toBe(true);
    expect(context()?.sources[0]?.started).toBe(1);

    bus.play('sfx_hit');
    await new Promise((resolve) => setTimeout(resolve, 0));
    bus.play('sfx_hit');
    await vi.waitFor(() => expect(context()?.sources).toHaveLength(2));
    expect(context()?.sources[1]?.started).toBe(1);

    bus.setMuted(true);
    expect(bus.muted).toBe(true);
    expect(context()?.sources[0]?.stopped).toBe(1);
    bus.play('sfx_hit');
    expect(context()?.sources).toHaveLength(2);
  });
});
