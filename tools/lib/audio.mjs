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
