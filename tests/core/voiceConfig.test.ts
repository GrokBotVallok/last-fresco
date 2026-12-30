import { describe, expect, it } from 'vitest';
import {
  VOICE_ACTIVE,
  VOICE_CHANNEL,
  VOICE_CLIP_PREFIX,
  VOICE_CLIP_SCHEMA,
  VOICE_CLIPS,
  VOICE_DEMO_NARRATOR_KEY,
  VOICE_DEMO_NPC,
  VOICE_DEMO_NPC_KEY,
  VOICE_MONSTER_PREFIX,
  VOICE_NARRATOR,
  VOICE_NPC_PREFIX,
  VOICE_Z8_BOSS,
  VOICE_Z8_CLIPS,
  VOICE_Z8_HERO,
  VOICE_Z8_LINES,
  sanitizeVoiceToken,
  voiceClipName,
  voiceSpeakerKind,
  voiceSpeakerToken,
} from '../../src/core/voiceConfig';
import { audioChannelOf } from '../../src/ui/audio';

describe('voice contract (#139)', () => {
  it('plays voice lines on the existing ui channel', () => {
    expect(VOICE_CHANNEL).toBe('ui');
    expect(audioChannelOf('voice_narrator_ev_intro_vestibule_1')).toBe('ui');
    expect(audioChannelOf(VOICE_CLIPS[0])).toBe('ui');
  });

  it('documents the voice_<speaker>_<key> schema', () => {
    expect(VOICE_CLIP_PREFIX).toBe('voice_');
    expect(VOICE_CLIP_SCHEMA).toBe('voice_<speaker>_<key>');
  });

  it('sanitizes tokens to [a-z0-9_] joining on underscores', () => {
    expect(sanitizeVoiceToken('ev.intro_vestibule.1')).toBe('ev_intro_vestibule_1');
    expect(sanitizeVoiceToken('npc:figure')).toBe('npc_figure');
    expect(sanitizeVoiceToken('$active')).toBe('active');
    expect(sanitizeVoiceToken('BOSS-Butler')).toBe('boss_butler');
    expect(sanitizeVoiceToken('__weird__')).toBe('weird');
    expect(sanitizeVoiceToken('...')).toBe('');
  });

  it('classifies speakers into voice role kinds', () => {
    expect(voiceSpeakerKind(VOICE_NARRATOR)).toBe('narrator');
    expect(voiceSpeakerKind(VOICE_ACTIVE)).toBe('active');
    expect(voiceSpeakerKind('gleb')).toBe('hero');
    expect(voiceSpeakerKind(VOICE_NPC_PREFIX + 'figure')).toBe('npc');
    expect(voiceSpeakerKind(VOICE_MONSTER_PREFIX + 'boss_butler')).toBe('monster');
  });

  it('builds speaker tokens, resolving $active to the leader id', () => {
    expect(voiceSpeakerToken(VOICE_NARRATOR)).toBe('narrator');
    expect(voiceSpeakerToken(VOICE_ACTIVE, 'sonya')).toBe('sonya');
    expect(voiceSpeakerToken(VOICE_ACTIVE)).toBe('active');
    expect(voiceSpeakerToken('gleb')).toBe('gleb');
    expect(voiceSpeakerToken(VOICE_NPC_PREFIX + 'figure')).toBe('npc_figure');
    expect(voiceSpeakerToken(VOICE_MONSTER_PREFIX + 'boss_butler')).toBe('monster_boss_butler');
  });

  it('builds canonical clip names voice_<speaker>_<key>', () => {
    expect(voiceClipName(VOICE_NARRATOR, VOICE_DEMO_NARRATOR_KEY)).toBe(
      'voice_narrator_ev_intro_vestibule_1',
    );
    expect(voiceClipName(VOICE_DEMO_NPC, VOICE_DEMO_NPC_KEY)).toBe(
      'voice_npc_figure_ev_intro_vestibule_4',
    );
    expect(voiceClipName(VOICE_ACTIVE, 'ev.key', 'sonya')).toBe('voice_sonya_ev_key');
  });

  it('registers unique demo clips that follow the schema', () => {
    const schema = new RegExp(`^${VOICE_CLIP_PREFIX}[a-z0-9]+_[a-z0-9_]+$`);
    expect(VOICE_CLIPS).toContain('voice_narrator_ev_intro_vestibule_1');
    expect(VOICE_CLIPS).toContain('voice_npc_figure_ev_intro_vestibule_4');
    expect(new Set(VOICE_CLIPS).size).toBe(VOICE_CLIPS.length);
    for (const name of VOICE_CLIPS) expect(name).toMatch(schema);
  });
});

describe('zone Z8 role voices (#128)', () => {
  it('builds clip names for the narrator, hero and monster roles of Z8', () => {
    expect(voiceClipName(VOICE_NARRATOR, 'ev.z8_gallery_first.1')).toBe(
      'voice_narrator_ev_z8_gallery_first_1',
    );
    expect(voiceClipName(VOICE_Z8_HERO, 'ev.fresco_07.1')).toBe('voice_lera_ev_fresco_07_1');
    expect(voiceClipName(VOICE_Z8_BOSS, 'ev.boss_seversky_intro.2')).toBe(
      'voice_monster_boss_seversky_ev_boss_seversky_intro_2',
    );
  });

  it('classifies the Z8 speaking roles', () => {
    expect(voiceSpeakerKind(VOICE_Z8_HERO)).toBe('hero');
    expect(voiceSpeakerKind(VOICE_Z8_BOSS)).toBe('monster');
    expect(VOICE_Z8_BOSS.startsWith(VOICE_MONSTER_PREFIX)).toBe(true);
  });

  it('registers every Z8 clip once, in the schema, and appends them after the demo set', () => {
    const schema = new RegExp(`^${VOICE_CLIP_PREFIX}[a-z0-9]+_[a-z0-9_]+$`);
    expect(VOICE_Z8_CLIPS.length).toBe(VOICE_Z8_LINES.length);
    expect(VOICE_Z8_CLIPS.length).toBeGreaterThan(0);
    expect(new Set(VOICE_Z8_CLIPS).size).toBe(VOICE_Z8_CLIPS.length);
    for (const name of VOICE_Z8_CLIPS) {
      expect(name).toMatch(schema);
      expect(VOICE_CLIPS).toContain(name);
    }
    // Demo clips stay first so consumers relying on their order are unaffected.
    expect(VOICE_CLIPS.slice(0, 2)).toEqual([
      'voice_narrator_ev_intro_vestibule_1',
      'voice_npc_figure_ev_intro_vestibule_4',
    ]);
    expect(VOICE_CLIPS.slice(2)).toEqual([...VOICE_Z8_CLIPS]);
  });

  it('keeps every Z8 line key non-empty and its clip inside the registry', () => {
    for (const line of VOICE_Z8_LINES) {
      expect(line.key.length).toBeGreaterThan(0);
      expect(VOICE_Z8_CLIPS).toContain(voiceClipName(line.speaker, line.key));
    }
  });
});
