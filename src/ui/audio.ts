import { ROOM_ZONES } from '../systems/PrototypeSpec';

/** Canonical Z1–Z3 audio set (PLAN §3.5 / PrototypeSpec.ASSETS). */
export const AUDIO_NAMES = [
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
] as const;

export type AudioClip = (typeof AUDIO_NAMES)[number];
/** Kept as an alias so scenes/tests written for the old module keep compiling. */
export type Clip = AudioClip;

/** Zone ambience clip per prototype zone (PLAN §3.5). */
export const AMBIENCE_BY_ZONE: Readonly<Record<string, AudioClip>> = {
  Z1: 'amb_z1',
  Z2: 'amb_z2',
  Z3: 'amb_z3',
  Z4: 'amb_z3',
};

/** Ambient loop for a room id; unknown rooms fall back to the Z1 porch ambience. */
export function ambienceForRoom(roomId: string | undefined): AudioClip {
  const zone = roomId ? ROOM_ZONES[roomId] : undefined;
  return (zone ? AMBIENCE_BY_ZONE[zone] : undefined) ?? 'amb_z1';
}

const MUTE_KEY = 'freska-mute';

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
    await Promise.all(
      AUDIO_NAMES.map(async (name) => {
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

  play(name: Clip | string): void {
    if (this.muted) return;
    const buffer = this.buffer(name);
    if (!buffer || !this.ctx) return;
    const node = this.ctx.createBufferSource();
    node.buffer = buffer;
    node.connect(this.ctx.destination);
    node.start();
  }

  loopPlay(name: Clip | string): void {
    this.wanted = name;
    if (this.muted || !this.ctx) return;
    if (!this.has(name)) return;
    if (this.loopName === name && this.loop) return;
    const buffer = this.buffer(name);
    if (!buffer) return;
    this.stopLoop();
    const node = this.ctx.createBufferSource();
    node.buffer = buffer;
    node.loop = true;
    node.connect(this.ctx.destination);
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
    if (!this.has(name)) return null;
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
      })
      .catch(() => {
        this.decoding.delete(name);
        this.failed.add(name);
      });
    return null;
  }
}
