/** Canonical Z1–Z3 audio set (PLAN §3.5). */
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

/** Files from the old slice still present in public/audio until #24 lands. */
export const LEGACY_AUDIO_NAMES = ['hit', 'heal'] as const;

const LOAD_NAMES = [...AUDIO_NAMES, ...LEGACY_AUDIO_NAMES] as const;

export type AudioClip = (typeof AUDIO_NAMES)[number] | (typeof LEGACY_AUDIO_NAMES)[number];
/** Kept as an alias so scenes/tests written for the old module keep compiling. */
export type Clip = AudioClip;

/**
 * Legacy names map onto the prototype clip set. Resolution is bidirectional,
 * so an old scene asking for `heal` still gets `sfx_heal` (and vice versa).
 */
export const AUDIO_ALIASES: Readonly<Record<string, string>> = {
  hit: 'sfx_hit',
  heal: 'sfx_heal',
};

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
   * Load every known clip, ignoring files that are not present yet. W4 may
   * ship only the new `amb_*`/`sfx_*` set while old scenes still ask for
   * `hit`/`heal`; a missing optional clip must never fail boot.
   */
  async load(base: string): Promise<void> {
    await Promise.all(
      LOAD_NAMES.map(async (name) => {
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

  /** True when a clip (or its alias) is loaded and can be played after unlock. */
  has(name: string): boolean {
    return this.resolve(name) !== null;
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
    const key = this.resolve(name);
    if (!key) return;
    if (this.loopName === key && this.loop) return;
    const buffer = this.buffer(name);
    if (!buffer) return;
    this.stopLoop();
    const node = this.ctx.createBufferSource();
    node.buffer = buffer;
    node.loop = true;
    node.connect(this.ctx.destination);
    node.start();
    this.loop = node;
    this.loopName = key;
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

  /** Resolve the requested name to a loaded buffer key (with legacy aliases). */
  private resolve(name: string): string | null {
    if (this.raw.has(name) || this.buffers.has(name)) return name;
    const alias = AUDIO_ALIASES[name];
    if (alias && (this.raw.has(alias) || this.buffers.has(alias))) return alias;
    const legacy = Object.entries(AUDIO_ALIASES).find(([, canonical]) => canonical === name)?.[0];
    if (legacy && (this.raw.has(legacy) || this.buffers.has(legacy))) return legacy;
    return null;
  }

  private buffer(name: string): AudioBuffer | null {
    const key = this.resolve(name);
    if (!key) return null;
    const cached = this.buffers.get(key);
    if (cached) return cached;
    const raw = this.raw.get(key);
    if (!raw || !this.ctx) return null;
    if (this.decoding.has(key)) return null;
    this.decoding.add(key);
    const copy = raw.slice(0);
    void this.ctx
      .decodeAudioData(copy)
      .then((decoded) => {
        this.buffers.set(key, decoded);
        this.decoding.delete(key);
        if (this.wanted && this.resolve(this.wanted) === key) this.loopPlay(this.wanted);
      })
      .catch(() => {
        this.decoding.delete(key);
        this.failed.add(key);
      });
    return null;
  }
}
