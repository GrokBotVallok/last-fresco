/**
 * Sound-subtitle constants and helpers (T6 / #132, `docs/SUBTITLES.md`).
 *
 * Every value is the 480×270 base layout from the spec multiplied by
 * `SCREEN_SCALE` (×4); the base numbers are the only literals
 * (`PLAN.md` §1.1 п.8, §1.3). Only meaningful sounds that have no on-screen text
 * duplicate are subtitled, and `SUBTITLE_MAP` is the single source of truth for
 * that whitelist.
 */
import { HUD_Y, SCREEN_SCALE } from '../core/constants';
import {
  QTE_CAPTION_FAIL,
  QTE_CAPTION_START,
  QTE_CAPTION_SUCCESS,
  QTE_CAPTION_TICK,
} from '../core/qteSfx';
import type { AudioClip } from './audio';

const s = (base: number): number => base * SCREEN_SCALE;

/** Non-interactive subtitle plate geometry above the HUD (SUBTITLES.md §2.1). */
export const SUBTITLE_LAYOUT = {
  /** Plate height (base 14 → 56). */
  height: s(14),
  /** Gap between the plate and `HUD_Y` (base 4 → 16). */
  bottomGap: s(4),
  /** Plate top edge: `HUD_Y − bottomGap − height` = 824 (SUBTITLES.md §2.1). */
  y: HUD_Y - s(4) - s(14),
  /** Maximum plate width (base 240 → 960); the plate is centred on this width. */
  maxWidth: s(240),
  /** Inner text inset from the accent line (base 4 → 16). */
  padX: s(4),
  /** Gold accent line width on the left edge (base 1 → 4). */
  accentW: s(1),
  /** Text size (base 8 → 32, PT Sans 400). */
  size: s(8),
  /** Plate fill opacity. */
  alpha: 0.92,
} as const;

/** One-line text column inside the plate (no wrap; the whitelisted strings fit). */
export const SUBTITLE_TEXT_WIDTH =
  SUBTITLE_LAYOUT.maxWidth - SUBTITLE_LAYOUT.accentW - SUBTITLE_LAYOUT.padX * 2;

/** Show / fade / dedupe timings (SUBTITLES.md §2.1). */
export const SUBTITLE_TIMING = {
  /** Total time a subtitle stays on screen (≈ 30–40 characters at 15–18 chars/s). */
  holdMs: 2400,
  /** Fade in/out duration; `reduceAnimations` drops the fade but keeps `holdMs`. */
  fadeMs: 120,
  /** A repeated key inside this window is ignored. */
  dedupeMs: 600,
} as const;

/**
 * Whitelisted clips → i18n key (SUBTITLES.md §1). QTE cues keep their existing
 * `qte.caption.*` keys and are drawn inside the QTE panel; `sfx_camera` and
 * `sfx_cassette` use the `sub.caption.*` keys and are drawn by the explore widget.
 */
export const SUBTITLE_MAP: Readonly<Partial<Record<AudioClip, string>>> = Object.freeze({
  sfx_qte_start: QTE_CAPTION_START,
  sfx_qte_tick: QTE_CAPTION_TICK,
  sfx_qte_success: QTE_CAPTION_SUCCESS,
  sfx_qte_fail: QTE_CAPTION_FAIL,
  sfx_camera: 'sub.caption.camera',
  sfx_cassette: 'sub.caption.cassette',
});

/** i18n key for a subtitled clip, or `null` when the clip is not subtitled. */
export function subtitleKeyFor(clip: string): string | null {
  return SUBTITLE_MAP[clip as AudioClip] ?? null;
}

/**
 * Plate opacity at `elapsedMs` after the subtitle appeared: fade in, hold, fade
 * out inside `holdMs`. `reduceAnimations` shows it instantly (no fade).
 */
export function subtitleAlpha(elapsedMs: number, reduceAnimations: boolean): number {
  const fade = reduceAnimations ? 0 : SUBTITLE_TIMING.fadeMs;
  if (fade <= 0) return 1;
  const fadeIn = Math.min(1, Math.max(0, elapsedMs / fade));
  const fadeOut = Math.min(1, Math.max(0, (SUBTITLE_TIMING.holdMs - elapsedMs) / fade));
  return Math.max(0, Math.min(fadeIn, fadeOut));
}

/** Whether a subtitle key must be ignored: the same key again within `dedupeMs`. */
export function subtitleDeduped(key: string, lastKey: string, sinceLastMs: number): boolean {
  return key === lastKey && sinceLastMs >= 0 && sinceLastMs < SUBTITLE_TIMING.dedupeMs;
}
