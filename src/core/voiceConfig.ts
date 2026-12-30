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
export const VOICE_DEMO_NPC = 'npc:figure';
export const VOICE_DEMO_NPC_KEY = 'ev.intro_vestibule.4';

/**
 * Voice clips preloaded by `AudioBus.load` on top of `AUDIO_NAMES`. Zone passes
 * append their zone's clips here; a missing file is a safe no-op at runtime.
 */
export const VOICE_CLIPS: readonly string[] = [
  voiceClipName(VOICE_NARRATOR, VOICE_DEMO_NARRATOR_KEY),
  voiceClipName(VOICE_DEMO_NPC, VOICE_DEMO_NPC_KEY),
];
