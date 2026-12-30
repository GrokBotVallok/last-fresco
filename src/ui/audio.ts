import { VOICE_CHANNEL, VOICE_CLIPS, VOICE_CLIP_PREFIX } from '../core/voiceConfig';
import { DEFAULT_SETTINGS, effectiveGain, type AudioChannel, type SettingsData } from './settings';
import { subtitleKeyFor } from './subtitleConfig';

/** Canonical audio set: prototype Z1–Z3 plus full-version Z4–Z8 (PLAN-NEXT §4). */
export const AUDIO_NAMES = [
  'amb_z1',
  'amb_z2',
  'amb_z3',
  'amb_z4',
  'amb_z5',
  'amb_z6',
  'amb_z7',
  'amb_z8',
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
  'sfx_glass',
  'sfx_beam',
  'sfx_fog',
  'sfx_summon',
  'sfx_cassette',
  'ui',
  'battle',
  'explore',
] as const;

export type AudioClip = (typeof AUDIO_NAMES)[number];
/** Kept as an alias so scenes/tests written for the old module keep compiling. */
export type Clip = AudioClip;

/** Receives a subtitled clip and its i18n key (T6, `docs/SUBTITLES.md` §1). */
export type SubtitleListener = (clip: string, key: string) => void;

/** Zone ambience clip per mansion zone (PLAN §3.5, PLAN-NEXT §4). */
export const AMBIENCE_BY_ZONE: Readonly<Record<string, AudioClip>> = {
  Z1: 'amb_z1',
  Z2: 'amb_z2',
  Z3: 'amb_z3',
  Z4: 'amb_z4',
  Z5: 'amb_z5',
  Z6: 'amb_z6',
  Z7: 'amb_z7',
  Z8: 'amb_z8',
};

/** Room ids are `zN_*`; the zone prefix selects the matching ambience loop. */
const ROOM_ZONE_PREFIX = /^(z[1-8])_/i;

/** Ambient loop for a room id; unknown rooms fall back to the Z1 porch ambience. */
export function ambienceForRoom(roomId: string | undefined): AudioClip {
  const match = roomId ? ROOM_ZONE_PREFIX.exec(roomId) : undefined;
  const zone = match?.[1]?.toUpperCase();
  return (zone ? AMBIENCE_BY_ZONE[zone] : undefined) ?? 'amb_z1';
}

const MUTE_KEY = 'freska-mute';

/** Which volume slider controls a clip (03 §8.1: UI sounds belong to SFX). */
export function audioChannelOf(name: string): AudioChannel {
  if (name.startsWith('amb_')) return 'ambient';
  if (name.startsWith(VOICE_CLIP_PREFIX)) return VOICE_CHANNEL;
  if (name.startsWith('sfx_')) return name === 'sfx_ui_move' || name === 'sfx_ui_confirm' || name === 'sfx_ui_deny' ? 'ui' : 'sfx';
  return 'music';
}

/** Procedural wavs from public/audio. Playback starts on the first gesture. */
export class AudioBus {
  muted = false;
  private ctx: AudioContext | null = null;
  private raw = new Map<string, ArrayBuffer>();
  private buffers = new Map<string, AudioBuffer>();
  private failed = new Set<string>();
  private loop: AudioBufferSourceNode | null = null;
  private loopName = '';
  private wanted = '';
  private decoding = new Set<string>();
  /** Voice clips requested while still decoding: played once the buffer is ready (#139). */
  private pendingVoice = new Set<string>();
  /** Subscribers to the subtitle channel (T6); scenes render the caption. */
  private subtitleListeners = new Set<SubtitleListener>();
  private volumes: Pick<SettingsData, 'masterVolume' | 'musicVolume' | 'sfxVolume' | 'ambientVolume'> = {
    masterVolume: DEFAULT_SETTINGS.masterVolume,
    musicVolume: DEFAULT_SETTINGS.musicVolume,
    sfxVolume: DEFAULT_SETTINGS.sfxVolume,
    ambientVolume: DEFAULT_SETTINGS.ambientVolume,
  };

  constructor() {
    try {
      if (typeof localStorage !== 'undefined' && localStorage.getItem(MUTE_KEY) === '1') this.muted = true;
    } catch {
      /* storage unavailable (private mode, test runner) */
    }
  }

  /**
   * Load every canonical clip. A missing or unreadable clip is recorded in
   * `missing()` and never fails boot.
   */
  async load(base: string): Promise<void> {
    const names = [...new Set<string>([...AUDIO_NAMES, ...VOICE_CLIPS])];
    await Promise.all(
      names.map(async (name) => {
        try {
          const res = await fetch(`${base}audio/${name}.wav`);
          if (!res.ok) {
            this.failed.add(name);
            return;
          }
          this.raw.set(name, await res.arrayBuffer());
          this.failed.delete(name);
        } catch {
          this.failed.add(name);
        }
      }),
    );
  }

  /** True when a clip is loaded and can be played after unlock. */
  has(name: string): boolean {
    return this.raw.has(name) || this.buffers.has(name);
  }

  /**
   * Subscribe to subtitled clips (T6, `docs/SUBTITLES.md`). Returns an
   * unsubscribe function so a scene can drop the listener on shutdown.
   */
  onSubtitle(listener: SubtitleListener): () => void {
    this.subtitleListeners.add(listener);
    return () => {
      this.subtitleListeners.delete(listener);
    };
  }

  /**
   * Announces a subtitled clip. Subtitles are the visual channel, so the
   * announcement ignores mute and gain (a muted or 0% player still sees them);
   * a clip that is absent or failed to decode has no sound to caption and is
   * skipped (#129 failed-gate).
   */
  private announce(name: string): void {
    if (this.subtitleListeners.size === 0) return;
    if (this.failed.has(name) || !this.has(name)) return;
    const key = subtitleKeyFor(name);
    if (!key) return;
    for (const listener of this.subtitleListeners) listener(name, key);
  }

  /** Names whose file was actually loaded (useful for diagnostics/tests). */
  loaded(): string[] {
    return [...this.raw.keys()];
  }

  /** Names requested during `load` whose files are absent or unreadable. */
  missing(): string[] {
    return [...this.failed];
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    if (!this.ctx) this.ctx = new Ctx();
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    if (this.wanted) this.loopPlay(this.wanted);
  }

  toggle(): boolean {
    return this.setMuted(!this.muted);
  }

  setMuted(muted: boolean): boolean {
    this.muted = muted;
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      /* private mode */
    }
    if (this.muted) this.stopLoop();
    else if (this.wanted) this.loopPlay(this.wanted);
    return this.muted;
  }

  /** Applies the volume sliders from settings (03 §8.1). */
  applySettings(settings: Pick<SettingsData, 'masterVolume' | 'musicVolume' | 'sfxVolume' | 'ambientVolume'>): void {
    this.volumes = {
      masterVolume: settings.masterVolume,
      musicVolume: settings.musicVolume,
      sfxVolume: settings.sfxVolume,
      ambientVolume: settings.ambientVolume,
    };
    const wanted = this.wanted;
    this.stopLoop();
    if (wanted && !this.muted) this.loopPlay(wanted);
  }

  /** Effective gain for a clip with the current volume sliders and mute flag. */
  gainFor(name: string): number {
    return this.muted ? 0 : effectiveGain(this.volumes, audioChannelOf(name));
  }

  private connect(node: AudioBufferSourceNode, name: string): void {
    if (!this.ctx) return;
    const gain = this.gainFor(name);
    const withGain = this.ctx as AudioContext & { createGain?: () => GainNode };
    if (typeof withGain.createGain === 'function') {
      const nodeGain = withGain.createGain();
      nodeGain.gain.value = gain;
      node.connect(nodeGain);
      nodeGain.connect(this.ctx.destination);
      return;
    }
    node.connect(this.ctx.destination);
  }

  play(name: Clip | string): void {
    this.announce(name);
    if (this.muted || this.gainFor(name) <= 0) return;
    const buffer = this.buffer(name);
    if (!buffer || !this.ctx) return;
    const node = this.ctx.createBufferSource();
    node.buffer = buffer;
    this.connect(node, name);
    node.start();
  }

  /**
   * Plays a preloaded voice line (#139, hybrid voice). Returns whether the clip
   * is available; a missing file, mute or zero gain is a silent no-op so a
   * dialogue line never breaks. The first request decodes the clip and starts
   * it as soon as the buffer is ready.
   */
  playVoice(name: string): boolean {
    if (this.failed.has(name) || !this.has(name) || this.muted || this.gainFor(name) <= 0) return false;
    if (this.buffers.has(name)) {
      this.play(name);
      return true;
    }
    this.pendingVoice.add(name);
    this.buffer(name);
    return true;
  }

  loopPlay(name: Clip | string): void {
    this.wanted = name;
    if (this.muted || !this.ctx) return;
    if (this.gainFor(name) <= 0) return;
    if (!this.has(name)) return;
    if (this.loopName === name && this.loop) return;
    const buffer = this.buffer(name);
    if (!buffer) return;
    this.stopLoop();
    const node = this.ctx.createBufferSource();
    node.buffer = buffer;
    node.loop = true;
    this.connect(node, name);
    node.start();
    this.loop = node;
    this.loopName = name;
  }

  stop(): void {
    this.wanted = '';
    this.stopLoop();
  }

  private stopLoop(): void {
    try {
      this.loop?.stop();
    } catch {
      /* already stopped */
    }
    this.loop = null;
    this.loopName = '';
  }

  private buffer(name: string): AudioBuffer | null {
    if (!this.has(name) || this.failed.has(name)) return null;
    const cached = this.buffers.get(name);
    if (cached) return cached;
    const raw = this.raw.get(name);
    if (!raw || !this.ctx) return null;
    if (this.decoding.has(name)) return null;
    this.decoding.add(name);
    const copy = raw.slice(0);
    void this.ctx
      .decodeAudioData(copy)
      .then((decoded) => {
        this.buffers.set(name, decoded);
        this.decoding.delete(name);
        if (this.wanted === name) this.loopPlay(this.wanted);
        if (this.pendingVoice.delete(name)) this.play(name);
      })
      .catch(() => {
        this.decoding.delete(name);
        this.pendingVoice.delete(name);
        this.failed.add(name);
      });
    return null;
  }
}
