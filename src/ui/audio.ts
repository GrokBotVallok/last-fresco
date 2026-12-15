const NAMES = ['explore', 'battle', 'hit', 'heal', 'ui'] as const;
type Clip = (typeof NAMES)[number];

const MUTE_KEY = 'freska-mute';

/** Procedural wavs from public/audio. Playback starts on the first gesture. */
export class AudioBus {
  muted = false;
  private ctx: AudioContext | null = null;
  private raw = new Map<string, ArrayBuffer>();
  private buffers = new Map<string, AudioBuffer>();
  private loop: AudioBufferSourceNode | null = null;
  private loopName = '';
  private wanted: Clip | '' = '';
  private decoding = new Set<string>();

  constructor() {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(MUTE_KEY) === '1') this.muted = true;
  }

  async load(base: string): Promise<void> {
    await Promise.all(
      NAMES.map(async (name) => {
        const res = await fetch(`${base}audio/${name}.wav`);
        if (!res.ok) throw new Error(`audio:${name}`);
        this.raw.set(name, await res.arrayBuffer());
      }),
    );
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
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      /* private mode */
    }
    if (this.muted) this.stopLoop();
    else if (this.wanted) this.loopPlay(this.wanted);
    return this.muted;
  }

  play(name: Clip): void {
    if (this.muted) return;
    const buffer = this.buffer(name);
    if (!buffer || !this.ctx) return;
    const node = this.ctx.createBufferSource();
    node.buffer = buffer;
    node.connect(this.ctx.destination);
    node.start();
  }

  loopPlay(name: Clip): void {
    this.wanted = name;
    if (this.muted || !this.ctx) return;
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
    const cached = this.buffers.get(name);
    if (cached) return cached;
    const raw = this.raw.get(name);
    if (!raw || !this.ctx) return null;
    if (this.decoding.has(name)) return null;
    this.decoding.add(name);
    const copy = raw.slice(0);
    void this.ctx.decodeAudioData(copy).then((decoded) => {
      this.buffers.set(name, decoded);
      this.decoding.delete(name);
      if (this.wanted === name) this.loopPlay(name as Clip);
    });
    return null;
  }
}
