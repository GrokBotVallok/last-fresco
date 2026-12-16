export function wav(samples, rate = 22050) {
  const dataSize = samples.length * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE((s * 32767) | 0, 44 + i * 2);
  }
  return buf;
}

export function tone(seconds, voices, rate = 22050) {
  const n = Math.floor(seconds * rate);
  const out = new Float32Array(n);
  for (const voice of voices) {
    for (let i = 0; i < n; i += 1) {
      const t = i / rate;
      const local = t % voice.every;
      if (local < voice.from || local > voice.to) continue;
      const env = Math.sin((Math.PI * (local - voice.from)) / (voice.to - voice.from));
      out[i] += Math.sin(2 * Math.PI * voice.freq * t) * voice.gain * env;
    }
  }
  for (let i = 0; i < n; i += 1) out[i] = Math.tanh(out[i]);
  return out;
}

export function burst(seconds, freq, rate = 22050) {
  const n = Math.floor(seconds * rate);
  const out = new Float32Array(n);
  let acc = 1;
  for (let i = 0; i < n; i += 1) {
    acc = (Math.imul(acc, 1664525) + 1013904223) >>> 0;
    const noise = (acc / 4294967296) * 2 - 1;
    const env = 1 - i / n;
    out[i] = Math.sin(2 * Math.PI * freq * (i / rate)) * env * 0.4 + noise * env * 0.15;
  }
  return out;
}

/** Deterministic soft noise bed (rain, wind, room tone); zero at loop edges. */
export function noise(seconds, gain = 0.1, seed = 1, rate = 22050) {
  const n = Math.floor(seconds * rate);
  const out = new Float32Array(n);
  let acc = (seed >>> 0) || 1;
  let low = 0;
  const fade = Math.min(Math.floor(0.02 * rate), Math.floor(n / 2));
  for (let i = 0; i < n; i += 1) {
    acc = (Math.imul(acc, 1664525) + 1013904223) >>> 0;
    const raw = (acc / 4294967296) * 2 - 1;
    low += (raw - low) * 0.18;
    const env = fade > 0 ? Math.min(1, i / fade, (n - 1 - i) / fade) : 1;
    out[i] = low * gain * env;
  }
  return out;
}

/** Gliding tone with a quick attack and smooth decay (flash, death, stingers). */
export function sweep(seconds, fromFreq, toFreq, gain = 0.25, rate = 22050) {
  const n = Math.floor(seconds * rate);
  const out = new Float32Array(n);
  const attack = Math.max(1, Math.floor(0.01 * rate));
  let phase = 0;
  for (let i = 0; i < n; i += 1) {
    const ratio = n <= 1 ? 0 : i / (n - 1);
    const freq = fromFreq * Math.pow(toFreq / fromFreq, ratio);
    phase += (2 * Math.PI * freq) / rate;
    const env = Math.min(1, i / attack) * (1 - ratio * 0.75);
    out[i] = Math.sin(phase) * gain * env;
  }
  return out;
}

/** Sum layers, keeping the longest one and soft-clipping the result. */
export function mix(tracks) {
  let n = 0;
  for (const track of tracks) if (track.length > n) n = track.length;
  const out = new Float32Array(n);
  for (const track of tracks) {
    for (let i = 0; i < track.length; i += 1) out[i] += track[i];
  }
  for (let i = 0; i < n; i += 1) out[i] = Math.tanh(out[i]);
  return out;
}
