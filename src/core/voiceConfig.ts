/**
 * Voice-line contract for role dialogue (T1–T3, issue #139).
 *
 * Format (decision recorded on #139, 30.12.2026): **hybrid** — every dialogue
 * line keeps its caption text; when a matching clip file exists it is played
 * through `AudioBus`, otherwise the line stays a styled caption. Voice lines
 * play on the existing `ui` channel (03 §8.1: the `ui` channel uses the SFX
 * slider), so no new volume setting is added.
 *
 * Canon is not extended here: ids, roles and texts come from the existing
 * content (`events.json`/`ru.json`) only. Zone passes (#127–#129) add clips and
 * roles of their own zones (append to `VOICE_CLIPS` + `public/audio/voice_*.wav`)
 * without touching this contract or the wiring.
 */
import type { AudioChannel } from '../ui/settings';

/** Volume channel that plays voice lines: `ui` (03 §8.1; mapped to SFX). */
export const VOICE_CHANNEL: AudioChannel = 'ui';

/** Clip-name/file prefix of the voice schema. */
export const VOICE_CLIP_PREFIX = 'voice_';

/**
 * Voice clip name schema: `voice_<speaker>_<key>`, both parts sanitized to
 * `[a-z0-9_]` by `sanitizeVoiceToken` (see `voiceClipName`). Example:
 * `voice_narrator_ev_intro_vestibule_1`.
 */
export const VOICE_CLIP_SCHEMA = `${VOICE_CLIP_PREFIX}<speaker>_<key>`;

/** Canonical narrator speaker token (PLAN §2.6: narrator has no name/portrait). */
export const VOICE_NARRATOR = 'narrator';
/** `$active` speaker alias — resolved to the living leader hero id. */
export const VOICE_ACTIVE = '$active';
/** `monster:<id>` speaker prefix (see `Session.speakerName`). */
export const VOICE_MONSTER_PREFIX = 'monster:';
/** `npc:<key>` speaker prefix (see `Session.speakerName`). */
export const VOICE_NPC_PREFIX = 'npc:';

/** Role kind of a `say` speaker, used to pick the caption style (UIScene). */
export type VoiceSpeakerKind = 'narrator' | 'active' | 'hero' | 'npc' | 'monster';

/** Collapses anything but `[a-z0-9]` into single `_` and trims leading/trailing `_`. */
export function sanitizeVoiceToken(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/** Classifies a `say` speaker into a voice role kind (content-independent). */
export function voiceSpeakerKind(speaker: string): VoiceSpeakerKind {
  if (speaker === VOICE_NARRATOR) return 'narrator';
  if (speaker === VOICE_ACTIVE) return 'active';
  if (speaker.startsWith(VOICE_MONSTER_PREFIX)) return 'monster';
  if (speaker.startsWith(VOICE_NPC_PREFIX)) return 'npc';
  return 'hero';
}

/**
 * Sanitized `<speaker>` token for the clip name. `$active` resolves to the
 * living leader hero id when available (so each hero gets its own voice);
 * `monster:`/`npc:` keep their prefix in the token.
 */
export function voiceSpeakerToken(speaker: string, activeHeroId?: string): string {
  if (speaker === VOICE_NARRATOR) return VOICE_NARRATOR;
  if (speaker === VOICE_ACTIVE) return sanitizeVoiceToken(activeHeroId ?? VOICE_ACTIVE);
  return sanitizeVoiceToken(speaker);
}

/** Canonical clip name `voice_<speaker>_<key>` for a line's i18n key. */
export function voiceClipName(speaker: string, key: string, activeHeroId?: string): string {
  return `${VOICE_CLIP_PREFIX}${voiceSpeakerToken(speaker, activeHeroId)}_${sanitizeVoiceToken(key)}`;
}

/**
 * Demo voice clips shipped with the contract (#139): placeholder blips bound to
 * real lines of the existing content (`ev_intro_vestibule`) so the hybrid
 * text/audio path can be verified before the zone passes #127–#129.
 */
export const VOICE_DEMO_NARRATOR_KEY = 'ev.intro_vestibule.1';
export const VOICE_DEMO_NPC = `${VOICE_NPC_PREFIX}figure`;
export const VOICE_DEMO_NPC_KEY = 'ev.intro_vestibule.4';

/**
 * One voiced dialogue line: a `say` speaker token and its `ru.json` text key.
 * Both come from the existing content; the registry never invents canon (#139).
 */
export interface VoiceLineSpec {
  readonly speaker: string;
  readonly key: string;
}

/** Hero id that speaks in the Z8 hall (`ev.fresco_07.1`, T2/#128). */
export const VOICE_Z8_HERO = 'lera';
/** `monster:boss_seversky` speaker token of the Z8 finale boss (T2/#128). */
export const VOICE_Z8_BOSS = `${VOICE_MONSTER_PREFIX}boss_seversky`;

/**
 * Zone Z8 (finale) role lines, keyed to real `events.json`/`ru.json` lines
 * (T2/#128). The zone's speaking roles are the narrator, the hero `lera`
 * (fresco_07) and `monster:boss_seversky`; no ids or texts are added.
 */
export const VOICE_Z8_LINES: readonly VoiceLineSpec[] = [
  { speaker: VOICE_NARRATOR, key: 'ev.z8_gallery_first.1' },
  { speaker: VOICE_NARRATOR, key: 'ev.z8_hall_first.1' },
  { speaker: VOICE_NARRATOR, key: 'ev.secret_stairs.open' },
  { speaker: VOICE_NARRATOR, key: 'ev.projector.play' },
  { speaker: VOICE_NARRATOR, key: 'ev.lock_hall.unlock' },
  { speaker: VOICE_NARRATOR, key: 'ev.boss_seversky_victory.1' },
  { speaker: VOICE_NARRATOR, key: 'ev.final_choice.prompt' },
  { speaker: VOICE_Z8_HERO, key: 'ev.fresco_07.1' },
  { speaker: VOICE_Z8_BOSS, key: 'ev.boss_seversky_intro.2' },
  { speaker: VOICE_Z8_BOSS, key: 'ev.boss_seversky_intro.short' },
];

/** Clip names of the Z8 role lines, appended to the preloaded registry (#128). */
export const VOICE_Z8_CLIPS: readonly string[] = VOICE_Z8_LINES.map((line) =>
  voiceClipName(line.speaker, line.key),
);

/**
 * Zone pass #127 (Z6–Z7, tower/cellar): role speakers and i18n keys of dialogue
 * lines already present in the F5 content. Nothing new is invented — every key
 * below is a real `say.text` of `public/content/events.json`; only the optional
 * clip is bound to it (hybrid voice, #139).
 */
/** `gleb` speaks the thermal reading of the tower repaint. */
export const VOICE_Z6_HERO_GLEB = 'gleb';
/** `monster:<id>` speaker of the Z7 vault keeper. */
export const VOICE_Z7_MONSTER_KEEPER = `${VOICE_MONSTER_PREFIX}boss_keeper`;
export const VOICE_Z6_NARRATOR_STAIRS_KEY = 'ev.z6_stairs_first.1';
export const VOICE_Z6_NARRATOR_WORKSHOP_KEY = 'ev.z6_workshop_first.1';
export const VOICE_Z6_NARRATOR_FLASH_KEY = 'ev.repaint_flash.1';
export const VOICE_Z6_HERO_GLEB_KEY = 'ev.repaint_tower.thermal';
export const VOICE_Z7_NARRATOR_ENTRY_KEY = 'ev.z7_entry_first.1';
export const VOICE_Z7_NARRATOR_VAULT_KEY = 'ev.z7_vault_first.1';
export const VOICE_Z7_MONSTER_KEEPER_KEY = 'ev.boss_keeper_intro.2';
export const VOICE_Z7_NARRATOR_SEALED_KEY = 'ev.note_07.sealed';

/** Voice clips of the Z6–Z7 role lines (zone pass #127). */
export const VOICE_Z6_Z7_CLIPS: readonly string[] = [
  voiceClipName(VOICE_NARRATOR, VOICE_Z6_NARRATOR_STAIRS_KEY),
  voiceClipName(VOICE_NARRATOR, VOICE_Z6_NARRATOR_WORKSHOP_KEY),
  voiceClipName(VOICE_NARRATOR, VOICE_Z6_NARRATOR_FLASH_KEY),
  voiceClipName(VOICE_Z6_HERO_GLEB, VOICE_Z6_HERO_GLEB_KEY),
  voiceClipName(VOICE_NARRATOR, VOICE_Z7_NARRATOR_ENTRY_KEY),
  voiceClipName(VOICE_NARRATOR, VOICE_Z7_NARRATOR_VAULT_KEY),
  voiceClipName(VOICE_Z7_MONSTER_KEEPER, VOICE_Z7_MONSTER_KEEPER_KEY),
  voiceClipName(VOICE_NARRATOR, VOICE_Z7_NARRATOR_SEALED_KEY),
];

/**
 * Voice clips preloaded by `AudioBus.load` on top of `AUDIO_NAMES`. Zone passes
 * append their zone's clips here; a missing file is a safe no-op at runtime.
 * Demo clips stay first (#139); zone passes append theirs (#128 Z8, #127 Z6–Z7).
 */
export const VOICE_CLIPS: readonly string[] = [
  voiceClipName(VOICE_NARRATOR, VOICE_DEMO_NARRATOR_KEY),
  voiceClipName(VOICE_DEMO_NPC, VOICE_DEMO_NPC_KEY),
  ...VOICE_Z8_CLIPS,
  ...VOICE_Z6_Z7_CLIPS,
];
