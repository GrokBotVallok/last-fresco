import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { t } from '../../src/core/i18n';
import type { I18nTree } from '../../src/core/schemas';
import {
  VOICE_CLIPS,
  VOICE_Z1_CLIPS,
  VOICE_Z1_LINES,
  VOICE_Z1_Z5_CLIPS,
  VOICE_Z2_CLIPS,
  VOICE_Z2_LINES,
  VOICE_Z3_CLIPS,
  VOICE_Z3_LINES,
  VOICE_Z4_CLIPS,
  VOICE_Z4_LINES,
  VOICE_Z5_CLIPS,
  VOICE_Z5_LINES,
  voiceClipName,
} from '../../src/core/voiceConfig';

/**
 * Zone Z1–Z5 role voices (T3/#129): every registered clip must be bound to a
 * real `say` line of the existing content and have a committed placeholder wav.
 * Canon is not extended: ids and texts come from `events.json`/`ru.json` only.
 */
const publicRoot = path.resolve('public');
const tree = JSON.parse(readFileSync(path.join(publicRoot, 'i18n/ru.json'), 'utf8')) as I18nTree;
const events = JSON.parse(readFileSync(path.join(publicRoot, 'content/events.json'), 'utf8')) as unknown;

/** Collects every `{ speaker, text }` pair of a `say` command in the content. */
function sayPairs(value: unknown, out: Array<{ speaker: string; text: string }> = []): Array<{
  speaker: string;
  text: string;
}> {
  if (Array.isArray(value)) {
    for (const entry of value) sayPairs(entry, out);
  } else if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const say = record.say as { speaker?: unknown; text?: unknown } | undefined;
    if (say && typeof say.speaker === 'string' && typeof say.text === 'string') {
      out.push({ speaker: say.speaker, text: say.text });
    }
    for (const entry of Object.values(record)) sayPairs(entry, out);
  }
  return out;
}

const pairs = sayPairs(events);
const pairKeys = new Set(pairs.map((pair) => `${pair.speaker}|${pair.text}`));

const ZONES = [
  ['Z1', VOICE_Z1_LINES, VOICE_Z1_CLIPS],
  ['Z2', VOICE_Z2_LINES, VOICE_Z2_CLIPS],
  ['Z3', VOICE_Z3_LINES, VOICE_Z3_CLIPS],
  ['Z4', VOICE_Z4_LINES, VOICE_Z4_CLIPS],
  ['Z5', VOICE_Z5_LINES, VOICE_Z5_CLIPS],
] as const;

describe('zone Z1–Z5 role voices (#129)', () => {
  it('binds every zone voice line to an existing say line and ru.json text', () => {
    expect(VOICE_Z1_Z5_CLIPS.length).toBeGreaterThan(0);
    for (const [zone, lines] of ZONES) {
      for (const line of lines) {
        expect(pairKeys.has(`${line.speaker}|${line.key}`), `${zone} ${line.speaker} ${line.key}`).toBe(true);
        expect(t(tree, line.key), `${zone} ${line.key}`).not.toBe(line.key);
        expect(t(tree, line.key).length, `${zone} ${line.key}`).toBeGreaterThan(0);
      }
    }
  });

  it('ships a committed placeholder wav for every registered Z1–Z5 clip', () => {
    for (const [zone, lines, clips] of ZONES) {
      expect(clips, zone).toEqual(lines.map((line) => voiceClipName(line.speaker, line.key)));
      for (const name of clips) {
        expect(VOICE_CLIPS, `${zone} ${name}`).toContain(name);
        const file = path.join(publicRoot, 'audio', `${name}.wav`);
        expect(existsSync(file), name).toBe(true);
        const bytes = readFileSync(file);
        expect(bytes.subarray(0, 4).toString('ascii'), name).toBe('RIFF');
        expect(bytes.subarray(8, 12).toString('ascii'), name).toBe('WAVE');
      }
    }
  });

  it('never voices the runtime-resolved $active alias with a static clip', () => {
    for (const [zone, lines] of ZONES) {
      for (const line of lines) expect(line.speaker, `${zone} ${line.key}`).not.toBe('$active');
    }
  });
});
