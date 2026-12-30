/**
 * Player-facing settings (03 §8.1, PLAN §5.5/§5.9).
 *
 * Stored under a dedicated `localStorage` key, completely outside `GameState`
 * and outside `game.save.v2.*`: settings are never serialized into saves and
 * "reset settings" never touches saves or tutorial UI flags.
 */

export const SETTINGS_KEY = 'freska.settings.v1';
/** `sessionStorage` marker: the 18+ warning was already shown in this tab. */
export const WARNING_SESSION_KEY = 'freska.warning.shown.v1';

export type TextSpeed = 'slow' | 'normal' | 'fast' | 'instant';
export type AudioChannel = 'music' | 'sfx' | 'ui' | 'ambient';

export interface SettingsData {
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  ambientVolume: number;
  textSpeed: TextSpeed;
  showHints: boolean;
  qteWindowPlus: boolean;
  reduceFlashes: boolean;
  reduceAnimations: boolean;
  screenShake: boolean;
  contrastFocus: boolean;
  /** Sound subtitles: the explore widget and the QTE captions (T6, SUBTITLES.md §4). */
  showSubtitles: boolean;
  showWarning: boolean;
  language: 'ru';
}

export const TEXT_SPEEDS: readonly TextSpeed[] = ['slow', 'normal', 'fast', 'instant'];

export const DEFAULT_SETTINGS: Readonly<SettingsData> = Object.freeze({
  masterVolume: 80,
  musicVolume: 70,
  sfxVolume: 80,
  ambientVolume: 70,
  textSpeed: 'normal',
  showHints: true,
  qteWindowPlus: false,
  reduceFlashes: false,
  reduceAnimations: false,
  screenShake: true,
  contrastFocus: true,
  showSubtitles: true,
  showWarning: true,
  language: 'ru',
});

/** Minimal storage slice shared by `localStorage` and test doubles. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Resolves `localStorage` without throwing in Node/tests/private mode. */
export function defaultStorage(): StorageLike | null {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    /* storage unavailable */
  }
  return null;
}

function sessionStorageSafe(): StorageLike | null {
  try {
    if (typeof sessionStorage !== 'undefined') return sessionStorage;
  } catch {
    /* storage unavailable */
  }
  return null;
}

function clampVolume(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/** Coerces untrusted parsed JSON into a complete, valid settings object. */
export function normalizeSettings(raw: unknown): SettingsData {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const speed = TEXT_SPEEDS.includes(input.textSpeed as TextSpeed)
    ? (input.textSpeed as TextSpeed)
    : DEFAULT_SETTINGS.textSpeed;
  return {
    masterVolume: clampVolume(input.masterVolume, DEFAULT_SETTINGS.masterVolume),
    musicVolume: clampVolume(input.musicVolume, DEFAULT_SETTINGS.musicVolume),
    sfxVolume: clampVolume(input.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
    ambientVolume: clampVolume(input.ambientVolume, DEFAULT_SETTINGS.ambientVolume),
    textSpeed: speed,
    showHints: bool(input.showHints, DEFAULT_SETTINGS.showHints),
    qteWindowPlus: bool(input.qteWindowPlus, DEFAULT_SETTINGS.qteWindowPlus),
    reduceFlashes: bool(input.reduceFlashes, DEFAULT_SETTINGS.reduceFlashes),
    reduceAnimations: bool(input.reduceAnimations, DEFAULT_SETTINGS.reduceAnimations),
    screenShake: bool(input.screenShake, DEFAULT_SETTINGS.screenShake),
    contrastFocus: bool(input.contrastFocus, DEFAULT_SETTINGS.contrastFocus),
    showSubtitles: bool(input.showSubtitles, DEFAULT_SETTINGS.showSubtitles),
    showWarning: bool(input.showWarning, DEFAULT_SETTINGS.showWarning),
    language: 'ru',
  };
}

export function loadSettings(storage?: StorageLike | null): SettingsData {
  const store = storage === undefined ? defaultStorage() : storage;
  if (!store) return { ...DEFAULT_SETTINGS };
  try {
    const raw = store.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return normalizeSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: SettingsData, storage?: StorageLike | null): SettingsData {
  const normalized = normalizeSettings(settings);
  const store = storage === undefined ? defaultStorage() : storage;
  try {
    store?.setItem(SETTINGS_KEY, JSON.stringify(normalized));
  } catch {
    /* private mode / quota: settings stay in memory for this session */
  }
  return normalized;
}

/** Restores defaults; deliberately does not touch saves or `ui_tut_*` flags. */
export function resetSettings(storage?: StorageLike | null): SettingsData {
  return saveSettings({ ...DEFAULT_SETTINGS }, storage);
}

export function patchSettings(current: SettingsData, patch: Partial<SettingsData>): SettingsData {
  return normalizeSettings({ ...current, ...patch });
}

/** Screen shake is forced off while "reduce animations" is enabled (03 §8.1). */
export function effectiveShake(settings: Pick<SettingsData, 'screenShake' | 'reduceAnimations'>): boolean {
  return settings.screenShake && !settings.reduceAnimations;
}

/** Combined gain (0..1) for an audio channel; `ui` uses the SFX slider. */
export function effectiveGain(
  settings: Pick<SettingsData, 'masterVolume' | 'musicVolume' | 'sfxVolume' | 'ambientVolume'>,
  channel: AudioChannel,
): number {
  const master = Math.max(0, Math.min(100, settings.masterVolume)) / 100;
  const channelValue =
    channel === 'music'
      ? settings.musicVolume
      : channel === 'ambient'
        ? settings.ambientVolume
        : settings.sfxVolume;
  const ratio = Math.max(0, Math.min(100, channelValue)) / 100;
  return master * ratio;
}

/** Formats a settings row without doubling an existing colon in the label. */
export function formatSettingRow(label: string, value: string): string {
  return label.includes(':') ? `${label} — ${value}` : `${label}: ${value}`;
}

/** Reveals dialogue text progressively according to the text speed setting (0 = instant). */
export function revealText(text: string, elapsedMs: number, cps: number): string {
  if (cps <= 0) return text;
  const chars = Math.max(0, Math.floor((Math.max(0, elapsedMs) / 1000) * cps));
  return chars >= text.length ? text : text.slice(0, chars);
}

/** Print speed in characters per second (0 = instant). */
export function textSpeedCps(settings: Pick<SettingsData, 'textSpeed'>): number {
  switch (settings.textSpeed) {
    case 'slow':
      return 25;
    case 'fast':
      return 80;
    case 'instant':
      return 0;
    default:
      return 40;
  }
}

export function nextTextSpeed(current: TextSpeed, delta: 1 | -1): TextSpeed {
  const index = TEXT_SPEEDS.indexOf(current);
  const next = (index + delta + TEXT_SPEEDS.length) % TEXT_SPEEDS.length;
  return TEXT_SPEEDS[next] ?? 'normal';
}

/** QTE window with the optional +50% accessibility mode (2250 / 1800 ms). */
export function qteWindowMs(baseMs: number, settings: Pick<SettingsData, 'qteWindowPlus'>): number {
  return settings.qteWindowPlus ? Math.round(baseMs * 1.5) : baseMs;
}

export interface FxPlan {
  durationMs: number;
  alpha: number;
  color: number;
}

/**
 * Translates a game `fx` request into drawing parameters (03 §2.5/§8.1).
 * "Reduce flashes" gives one muted frame instead of a full white screen;
 * "reduce animations" shortens fades but never changes game timings.
 */
export function fxPlan(
  kind: 'flash' | 'fade',
  durationMs: number | undefined,
  settings: Pick<SettingsData, 'reduceFlashes' | 'reduceAnimations'>,
): FxPlan {
  if (kind === 'flash') {
    if (settings.reduceFlashes) return { durationMs: 50, alpha: 0.25, color: 0x9aa394 };
    return { durationMs: Math.max(60, durationMs ?? 60), alpha: 0.8, color: 0xffffff };
  }
  const base = Math.max(60, durationMs ?? 250);
  return {
    durationMs: settings.reduceAnimations ? Math.min(base, 80) : base,
    alpha: 0.65,
    color: 0x0e1116,
  };
}

/** Room transition fade duration; shortened by "reduce animations". */
export function transitionMs(baseMs: number, settings: Pick<SettingsData, 'reduceAnimations'>): number {
  return settings.reduceAnimations ? Math.min(baseMs, 80) : baseMs;
}

/** Focus marker/extra ring used by menus when "contrast focus" is enabled. */
export function focusMarker(settings: Pick<SettingsData, 'contrastFocus'>): string {
  return settings.contrastFocus ? '› ' : '  ';
}

/**
 * Whether the 18+ warning should be shown for this page launch (03 §4.1).
 * With the startup toggle on it is shown on every page load. With the toggle
 * off it still appears once per browser tab session, so the player sees it on
 * the first launch after disabling and not on later reloads in that tab.
 */
export function shouldShowWarning(
  settings: Pick<SettingsData, 'showWarning'>,
  session: StorageLike | null = sessionStorageSafe(),
): boolean {
  if (settings.showWarning) return true;
  try {
    return session?.getItem(WARNING_SESSION_KEY) !== '1';
  } catch {
    return true;
  }
}

/** Boot-time decision that also records that the warning was shown this session. */
export function consumeWarning(
  settings: Pick<SettingsData, 'showWarning'>,
  session: StorageLike | null = sessionStorageSafe(),
): boolean {
  const show = shouldShowWarning(settings, session);
  try {
    session?.setItem(WARNING_SESSION_KEY, '1');
  } catch {
    /* private mode */
  }
  return show;
}

export interface AudioSettingsTarget {
  applySettings?(settings: SettingsData): void;
}

/** Pushes audio-related settings to the bus when it supports them. */
export function applyAudioSettings(audio: AudioSettingsTarget | null | undefined, settings: SettingsData): void {
  audio?.applySettings?.(settings);
}
