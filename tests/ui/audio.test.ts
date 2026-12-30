import { afterEach, describe, expect, it, vi } from 'vitest';
import { AMBIENCE_BY_ZONE, AUDIO_NAMES, AudioBus, ambienceForRoom } from '../../src/ui/audio';
import { VOICE_CLIPS, VOICE_Z6_Z7_CLIPS } from '../../src/core/voiceConfig';
import { ASSETS } from '../../src/systems/PrototypeSpec';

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
  it('declares the canonical prototype set and matches PrototypeSpec.ASSETS', () => {
    for (const name of [
      'amb_z1',
      'amb_z2',
      'amb_z3',
      'sfx_camera',
      'sfx_ui_move',
      'sfx_ui_confirm',
      'sfx_ui_deny',
      'sfx_qte_start',
      'sfx_qte_tick',
      'sfx_qte_success',
      'sfx_qte_fail',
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
    const assetAudio = ASSETS.filter((asset) => asset.startsWith('audio/')).map((asset) =>
      asset.replace(/^audio\//, '').replace(/\.wav$/, ''),
    );
    for (const name of assetAudio) expect(AUDIO_NAMES).toContain(name);
    expect(AUDIO_NAMES).not.toContain('hit');
    expect(AUDIO_NAMES).not.toContain('heal');
  });

  it('declares the full-version Z4–Z8 ambience and mechanic SFX', () => {
    for (const name of [
      'amb_z4',
      'amb_z5',
      'amb_z6',
      'amb_z7',
      'amb_z8',
      'sfx_glass',
      'sfx_beam',
      'sfx_fog',
      'sfx_summon',
      'sfx_cassette',
    ]) {
      expect(AUDIO_NAMES).toContain(name);
    }
  });

  it('maps prototype zones to ambience clips', () => {
    expect(AMBIENCE_BY_ZONE).toMatchObject({
      Z1: 'amb_z1',
      Z2: 'amb_z2',
      Z3: 'amb_z3',
    });
    expect(ambienceForRoom('z1_porch')).toBe('amb_z1');
    expect(ambienceForRoom('z2_kitchen')).toBe('amb_z2');
    expect(ambienceForRoom('z3_parlor')).toBe('amb_z3');
    expect(ambienceForRoom('unknown_room')).toBe('amb_z1');
    expect(ambienceForRoom(undefined)).toBe('amb_z1');
  });

  it('maps full-version zones Z4–Z8 to amb_z4..amb_z8', () => {
    expect(AMBIENCE_BY_ZONE).toMatchObject({
      Z4: 'amb_z4',
      Z5: 'amb_z5',
      Z6: 'amb_z6',
      Z7: 'amb_z7',
      Z8: 'amb_z8',
    });
    expect(ambienceForRoom('z4_studio')).toBe('amb_z4');
    expect(ambienceForRoom('z5_pumproom')).toBe('amb_z5');
    expect(ambienceForRoom('z6_top')).toBe('amb_z6');
    expect(ambienceForRoom('z7_vault')).toBe('amb_z7');
    expect(ambienceForRoom('z8_hall')).toBe('amb_z8');
  });

  it('loads every canonical clip and reports missing files without failing', async () => {
    stubAudio(['amb_z1', 'sfx_camera', 'sfx_hit', 'explore']);
    const bus = new AudioBus();
    await bus.load('./');
    expect(bus.loaded()).toEqual(expect.arrayContaining(['amb_z1', 'sfx_camera', 'sfx_hit', 'explore']));
    expect(bus.loaded()).not.toContain('hit');
    expect(bus.has('amb_z1')).toBe(true);
    expect(bus.has('hit')).toBe(false);
    expect(bus.has('heal')).toBe(false);
    expect(bus.has('amb_z2')).toBe(false);
    expect(bus.missing()).toEqual(expect.arrayContaining(['amb_z2', 'sfx_death']));
    expect(bus.missing()).not.toContain('hit');
    expect(bus.missing()).not.toContain('heal');
  });

  it('does not reject load when the network is unavailable', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('offline');
    });
    const bus = new AudioBus();
    await expect(bus.load('./')).resolves.toBeUndefined();
    expect(bus.loaded()).toEqual([]);
  });

  it('loops a canonical clip and respects mute', async () => {
    stubAudio(['sfx_heal', 'sfx_hit', 'amb_z2']);
    const bus = new AudioBus();
    await bus.load('./');
    bus.unlock();
    expect(context()).toBeDefined();
    bus.loopPlay('sfx_heal');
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

describe('AudioBus voice lines (#139)', () => {
  const [narratorClip, npcClip] = VOICE_CLIPS;

  it('preloads registered voice clips alongside the canonical set', async () => {
    stubAudio([narratorClip]);
    const bus = new AudioBus();
    await bus.load('./');
    expect(bus.has(narratorClip)).toBe(true);
    expect(bus.has(npcClip)).toBe(false);
    expect(bus.missing()).toContain(npcClip);
  });

  it('plays an available clip, is a no-op when the file is absent and respects mute', async () => {
    stubAudio([narratorClip]);
    const bus = new AudioBus();
    await bus.load('./');
    bus.unlock();

    // Absent file: safe fallback, nothing is played and nothing throws.
    expect(bus.playVoice('voice_narrator_missing_key')).toBe(false);
    expect(context()?.sources).toHaveLength(0);

    // Present file: decodes on first request, then starts playback.
    expect(bus.playVoice(narratorClip)).toBe(true);
    await vi.waitFor(() => expect(context()?.sources).toHaveLength(1));
    expect(context()?.sources[0]?.started).toBe(1);

    // Mute silences voice lines too.
    bus.setMuted(true);
    expect(bus.playVoice(narratorClip)).toBe(false);
    bus.setMuted(false);

    // Buffer is cached now: a second request plays immediately.
    expect(bus.playVoice(narratorClip)).toBe(true);
    expect(context()?.sources).toHaveLength(2);
  });

  it('stops retrying a voice clip whose decode failed', async () => {
    stubAudio([narratorClip]);
    const bus = new AudioBus();
    await bus.load('./');
    bus.unlock();
    const decode = vi.fn(() => Promise.reject(new Error('bad wav')));
    const active = context() as unknown as { decodeAudioData: typeof decode };
    active.decodeAudioData = decode;

    expect(bus.playVoice(narratorClip)).toBe(true);
    await vi.waitFor(() => expect(decode).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(bus.playVoice(narratorClip)).toBe(false);
    expect(decode).toHaveBeenCalledTimes(1);
    expect(context()?.sources).toHaveLength(0);
  });
});

describe('AudioBus Z6–Z7 voice lines (#127)', () => {
  it('preloads the zone clips and keeps absent ones a safe no-op', async () => {
    const [first, second, ...rest] = VOICE_Z6_Z7_CLIPS;
    if (!first || !second) throw new Error('zone clips missing');
    stubAudio([first]);
    const bus = new AudioBus();
    await bus.load('./');
    bus.unlock();
    expect(bus.has(first)).toBe(true);
    expect(bus.missing()).toEqual(expect.arrayContaining([second, ...rest]));

    // Absent file: silent, no source started, no throw.
    expect(bus.playVoice(second)).toBe(false);
    expect(context()?.sources).toHaveLength(0);

    // Present file: decodes on first request, then starts playback.
    expect(bus.playVoice(first)).toBe(true);
    await vi.waitFor(() => expect(context()?.sources).toHaveLength(1));
    expect(context()?.sources[0]?.started).toBe(1);
  });
});
