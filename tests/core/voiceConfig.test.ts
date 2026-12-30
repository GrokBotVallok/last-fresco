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
  VOICE_Z8_BOSS,
  VOICE_Z8_CLIPS,
  VOICE_Z8_HERO,
  VOICE_Z8_LINES,
  VOICE_Z6_HERO_GLEB,
  VOICE_Z6_HERO_GLEB_KEY,
  VOICE_Z6_NARRATOR_FLASH_KEY,
  VOICE_Z6_NARRATOR_STAIRS_KEY,
  VOICE_Z6_NARRATOR_WORKSHOP_KEY,
  VOICE_Z6_Z7_CLIPS,
  VOICE_Z7_MONSTER_KEEPER,
  VOICE_Z7_MONSTER_KEEPER_KEY,
  VOICE_Z7_NARRATOR_ENTRY_KEY,
  VOICE_Z7_NARRATOR_SEALED_KEY,
  VOICE_Z7_NARRATOR_VAULT_KEY,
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
    expect(VOICE_CLIPS.slice(2)).toEqual([
      ...VOICE_Z8_CLIPS,
      ...VOICE_Z6_Z7_CLIPS,
      ...VOICE_Z1_Z5_CLIPS,
    ]);
    expect(VOICE_CLIPS.length).toBe(
      2 + VOICE_Z8_CLIPS.length + VOICE_Z6_Z7_CLIPS.length + VOICE_Z1_Z5_CLIPS.length,
    );
  });

  it('keeps every Z8 line key non-empty and its clip inside the registry', () => {
    for (const line of VOICE_Z8_LINES) {
      expect(line.key.length).toBeGreaterThan(0);
      expect(VOICE_Z8_CLIPS).toContain(voiceClipName(line.speaker, line.key));
    }
  });
});

describe('voice zone pass Z6–Z7 (#127)', () => {
  it('binds the existing tower/cellar role lines to schema-following clips', () => {
    expect(voiceClipName(VOICE_NARRATOR, VOICE_Z6_NARRATOR_STAIRS_KEY)).toBe(
      'voice_narrator_ev_z6_stairs_first_1',
    );
    expect(voiceClipName(VOICE_NARRATOR, VOICE_Z6_NARRATOR_WORKSHOP_KEY)).toBe(
      'voice_narrator_ev_z6_workshop_first_1',
    );
    expect(voiceClipName(VOICE_NARRATOR, VOICE_Z6_NARRATOR_FLASH_KEY)).toBe(
      'voice_narrator_ev_repaint_flash_1',
    );
    expect(voiceClipName(VOICE_Z6_HERO_GLEB, VOICE_Z6_HERO_GLEB_KEY)).toBe(
      'voice_gleb_ev_repaint_tower_thermal',
    );
    expect(voiceClipName(VOICE_NARRATOR, VOICE_Z7_NARRATOR_ENTRY_KEY)).toBe(
      'voice_narrator_ev_z7_entry_first_1',
    );
    expect(voiceClipName(VOICE_NARRATOR, VOICE_Z7_NARRATOR_VAULT_KEY)).toBe(
      'voice_narrator_ev_z7_vault_first_1',
    );
    expect(voiceClipName(VOICE_Z7_MONSTER_KEEPER, VOICE_Z7_MONSTER_KEEPER_KEY)).toBe(
      'voice_monster_boss_keeper_ev_boss_keeper_intro_2',
    );
    expect(voiceClipName(VOICE_NARRATOR, VOICE_Z7_NARRATOR_SEALED_KEY)).toBe(
      'voice_narrator_ev_note_07_sealed',
    );
  });

  it('appends the zone clips to VOICE_CLIPS without duplicates or stray tokens', () => {
    expect(VOICE_Z6_Z7_CLIPS.length).toBe(8);
    expect(VOICE_CLIPS.length).toBe(
      2 + VOICE_Z8_CLIPS.length + VOICE_Z6_Z7_CLIPS.length + VOICE_Z1_Z5_CLIPS.length,
    );
    expect(new Set(VOICE_CLIPS).size).toBe(VOICE_CLIPS.length);
    const schema = new RegExp(`^${VOICE_CLIP_PREFIX}[a-z0-9]+_[a-z0-9_]+$`);
    for (const name of VOICE_Z6_Z7_CLIPS) {
      expect(VOICE_CLIPS).toContain(name);
      expect(name).toMatch(schema);
    }
    expect(audioChannelOf(VOICE_Z6_Z7_CLIPS[0])).toBe('ui');
  });

  it('classifies the Z6–Z7 hero and monster roles', () => {
    expect(voiceSpeakerKind(VOICE_Z6_HERO_GLEB)).toBe('hero');
    expect(voiceSpeakerToken(VOICE_Z6_HERO_GLEB)).toBe('gleb');
    expect(voiceSpeakerKind(VOICE_Z7_MONSTER_KEEPER)).toBe('monster');
    expect(voiceSpeakerToken(VOICE_Z7_MONSTER_KEEPER)).toBe('monster_boss_keeper');
  });
});

const ZONE_LINE_GROUPS = [
  ['Z1', VOICE_Z1_LINES, VOICE_Z1_CLIPS],
  ['Z2', VOICE_Z2_LINES, VOICE_Z2_CLIPS],
  ['Z3', VOICE_Z3_LINES, VOICE_Z3_CLIPS],
  ['Z4', VOICE_Z4_LINES, VOICE_Z4_CLIPS],
  ['Z5', VOICE_Z5_LINES, VOICE_Z5_CLIPS],
] as const;

describe('zone Z1–Z5 role voices (#129)', () => {
  it('registers unique clips for every zone line and appends them after Z8', () => {
    const schema = new RegExp(`^${VOICE_CLIP_PREFIX}[a-z0-9]+_[a-z0-9_]+$`);
    for (const [zone, lines, clips] of ZONE_LINE_GROUPS) {
      expect(lines.length, zone).toBeGreaterThan(0);
      expect(clips.length, zone).toBe(lines.length);
      for (const line of lines) {
        expect(line.key.length, zone).toBeGreaterThan(0);
        expect(clips, zone).toContain(voiceClipName(line.speaker, line.key));
      }
      for (const name of clips) {
        expect(name, zone).toMatch(schema);
        expect(VOICE_CLIPS, zone).toContain(name);
      }
    }
    expect(VOICE_Z1_Z5_CLIPS).toEqual(ZONE_LINE_GROUPS.flatMap(([, , clips]) => [...clips]));
    expect(new Set(VOICE_CLIPS).size).toBe(VOICE_CLIPS.length);
  });

  it('covers the speaking roles of each zone without extending the canon', () => {
    const speakersOf = (lines: readonly { speaker: string }[]) => new Set(lines.map((line) => line.speaker));
    expect(speakersOf(VOICE_Z1_LINES)).toEqual(new Set(['narrator', 'gleb', 'lera', 'sonya', 'mark']));
    expect(speakersOf(VOICE_Z2_LINES)).toEqual(new Set(['narrator', 'timur', 'gleb', 'lera', 'mark']));
    expect(speakersOf(VOICE_Z3_LINES)).toEqual(
      new Set(['narrator', 'lera', 'timur', 'gleb', 'sonya', `${VOICE_MONSTER_PREFIX}boss_butler`]),
    );
    expect(speakersOf(VOICE_Z4_LINES)).toEqual(new Set(['narrator', 'gleb', 'mark', 'lera', 'timur']));
    expect(speakersOf(VOICE_Z5_LINES)).toEqual(
      new Set(['narrator', 'lera', 'gleb', `${VOICE_MONSTER_PREFIX}boss_damp`]),
    );
    for (const [, lines] of ZONE_LINE_GROUPS) {
      for (const line of lines) expect(voiceSpeakerKind(line.speaker)).not.toBe('active');
    }
  });
});
