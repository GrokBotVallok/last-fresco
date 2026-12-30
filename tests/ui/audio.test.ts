import { afterEach, describe, expect, it, vi } from 'vitest';
import { AMBIENCE_BY_ZONE, AUDIO_NAMES, AudioBus, ambienceForRoom } from '../../src/ui/audio';
import { VOICE_CLIPS, VOICE_Z6_Z7_CLIPS } from '../../src/core/voiceConfig';
import { HUD_Y } from '../../src/core/constants';
import {
  SUBTITLE_LAYOUT,
  SUBTITLE_TEXT_WIDTH,
  SUBTITLE_TIMING,
  subtitleAlpha,
  subtitleDeduped,
  subtitleKeyFor,
} from '../../src/ui/subtitleConfig';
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

describe('AudioBus subtitles (T6)', () => {
  it('announces whitelisted clips and ignores the rest', async () => {
    stubAudio(['sfx_camera', 'sfx_cassette', 'sfx_ui_move']);
    const bus = new AudioBus();
    await bus.load('./');
    const heard: Array<[string, string]> = [];
    const off = bus.onSubtitle((clip, key) => heard.push([clip, key]));

    bus.play('sfx_ui_move');
    bus.play('sfx_camera');
    bus.play('sfx_cassette');
    expect(heard).toEqual([
      ['sfx_camera', 'sub.caption.camera'],
      ['sfx_cassette', 'sub.caption.cassette'],
    ]);

    off();
    bus.play('sfx_camera');
    expect(heard).toHaveLength(2);
  });

  it('keeps subtitles as the visual channel: mute and 0% volume still announce', async () => {
    stubAudio(['sfx_camera']);
    const bus = new AudioBus();
    await bus.load('./');
    const heard: string[] = [];
    bus.onSubtitle((_clip, key) => heard.push(key));

    bus.setMuted(true);
    bus.play('sfx_camera');
    bus.setMuted(false);
    bus.applySettings({ masterVolume: 0, musicVolume: 70, sfxVolume: 80, ambientVolume: 70 });
    bus.play('sfx_camera');
    expect(heard).toEqual(['sub.caption.camera', 'sub.caption.camera']);
  });

  it('skips a clip whose file is absent or failed (#129 gate)', async () => {
    stubAudio(['sfx_camera']);
    const bus = new AudioBus();
    await bus.load('./');
    const heard: string[] = [];
    bus.onSubtitle((_clip, key) => heard.push(key));

    bus.play('sfx_cassette');
    expect(bus.has('sfx_cassette')).toBe(false);
    expect(heard).toEqual([]);
  });
});

describe('subtitle config (T6)', () => {
  it('maps only the whitelisted clips to i18n keys', () => {
    expect(subtitleKeyFor('sfx_camera')).toBe('sub.caption.camera');
    expect(subtitleKeyFor('sfx_cassette')).toBe('sub.caption.cassette');
    expect(subtitleKeyFor('sfx_qte_start')).toBe('qte.caption.start');
    expect(subtitleKeyFor('sfx_qte_tick')).toBe('qte.caption.tick');
    expect(subtitleKeyFor('sfx_qte_success')).toBe('qte.caption.success');
    expect(subtitleKeyFor('sfx_qte_fail')).toBe('qte.caption.fail');
    for (const clip of ['amb_z1', 'sfx_ui_move', 'sfx_hit', 'sfx_fog', 'sfx_death', 'sfx_glass']) {
      expect(subtitleKeyFor(clip)).toBeNull();
    }
  });

  it('places the plate above the HUD per SUBTITLES.md §2.1', () => {
    expect(SUBTITLE_LAYOUT.height).toBe(56);
    expect(SUBTITLE_LAYOUT.bottomGap).toBe(16);
    expect(SUBTITLE_LAYOUT.y).toBe(824);
    expect(SUBTITLE_LAYOUT.y + SUBTITLE_LAYOUT.height).toBeLessThanOrEqual(HUD_Y);
    expect(SUBTITLE_LAYOUT.maxWidth).toBe(960);
    expect(SUBTITLE_LAYOUT.size).toBe(32);
    expect(SUBTITLE_LAYOUT.accentW).toBe(4);
    expect(SUBTITLE_TEXT_WIDTH).toBeLessThan(SUBTITLE_LAYOUT.maxWidth);
    expect(SUBTITLE_TIMING.holdMs).toBe(2400);
    expect(SUBTITLE_TIMING.fadeMs).toBe(120);
    expect(SUBTITLE_TIMING.dedupeMs).toBe(600);
  });

  it('fades in and out inside the hold window and is instant with reduceAnimations', () => {
    expect(subtitleAlpha(0, false)).toBe(0);
    expect(subtitleAlpha(SUBTITLE_TIMING.fadeMs, false)).toBe(1);
    expect(subtitleAlpha(SUBTITLE_TIMING.holdMs / 2, false)).toBe(1);
    expect(subtitleAlpha(SUBTITLE_TIMING.holdMs, false)).toBe(0);
    expect(subtitleAlpha(0, true)).toBe(1);
    expect(subtitleAlpha(SUBTITLE_TIMING.holdMs - 1, true)).toBe(1);
  });

  it('ignores a repeated key only inside the dedupe window', () => {
    expect(subtitleDeduped('sub.caption.camera', 'sub.caption.camera', 100)).toBe(true);
    expect(subtitleDeduped('sub.caption.camera', 'sub.caption.camera', SUBTITLE_TIMING.dedupeMs)).toBe(false);
    expect(subtitleDeduped('sub.caption.cassette', 'sub.caption.camera', 10)).toBe(false);
  });
});
