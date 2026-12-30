import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { t } from '../../src/core/i18n';
import type { I18nTree } from '../../src/core/schemas';
import { VOICE_CLIPS, VOICE_Z8_CLIPS, VOICE_Z8_LINES, voiceClipName } from '../../src/core/voiceConfig';

/**
 * Zone Z8 role voices (T2/#128): every registered clip must be bound to a real
 * `say` line of the Z8 content and have a committed placeholder wav. Canon is
 * not extended: ids and texts come from `events.json`/`ru.json` only.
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

describe('zone Z8 role voices (#128)', () => {
  it('binds every Z8 voice line to an existing say line and ru.json text', () => {
    expect(VOICE_Z8_LINES.length).toBeGreaterThan(0);
    for (const line of VOICE_Z8_LINES) {
      expect(pairKeys.has(`${line.speaker}|${line.key}`), `${line.speaker} ${line.key}`).toBe(true);
      expect(t(tree, line.key), line.key).not.toBe(line.key);
      expect(t(tree, line.key).length).toBeGreaterThan(0);
    }
  });

  it('covers the three speaking roles of the Z8 finale', () => {
    const kinds = new Set(VOICE_Z8_LINES.map((line) => line.speaker));
    expect(kinds).toEqual(new Set(['narrator', 'lera', 'monster:boss_seversky']));
  });

  it('ships a committed placeholder wav for every registered Z8 clip', () => {
    expect(VOICE_Z8_CLIPS).toEqual(VOICE_Z8_LINES.map((line) => voiceClipName(line.speaker, line.key)));
    for (const name of VOICE_Z8_CLIPS) {
      expect(VOICE_CLIPS).toContain(name);
      const file = path.join(publicRoot, 'audio', `${name}.wav`);
      expect(existsSync(file), name).toBe(true);
      const bytes = readFileSync(file);
      expect(bytes.subarray(0, 4).toString('ascii'), name).toBe('RIFF');
      expect(bytes.subarray(8, 12).toString('ascii'), name).toBe('WAVE');
    }
  });
});
