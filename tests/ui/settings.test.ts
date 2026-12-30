import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SETTINGS,
  SETTINGS_KEY,
  WARNING_SESSION_KEY,
  consumeWarning,
  effectiveGain,
  effectiveShake,
  formatSettingRow,
  fxPlan,
  loadSettings,
  nextTextSpeed,
  patchSettings,
  qteWindowMs,
  resetSettings,
  revealText,
  saveSettings,
  shouldShowWarning,
  textSpeedCps,
  transitionMs,
  type SettingsData,
  type StorageLike,
} from '../../src/ui/settings';
import { Session, type GameLike } from '../../src/core/Session';
import { InputAdapter } from '../../src/ui/InputAdapter';
import type { AudioBus } from '../../src/ui/audio';
import { resetHints, markHintSeen, isHintSeen } from '../../src/ui/tutorial';
import { content } from '../helpers';

function memoryStorage(seed: Record<string, string> = {}): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>(Object.entries(seed));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

describe('settings model (03 §8.1)', () => {
  it('uses the documented defaults', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({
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
  });

  it('loads defaults when storage is empty or corrupted and round-trips saved settings', () => {
    const storage = memoryStorage();
    expect(loadSettings(storage)).toEqual(DEFAULT_SETTINGS);
    storage.setItem(SETTINGS_KEY, '{broken');
    expect(loadSettings(storage)).toEqual(DEFAULT_SETTINGS);
    const custom = patchSettings(DEFAULT_SETTINGS, {
      masterVolume: 40,
      textSpeed: 'fast',
      qteWindowPlus: true,
      reduceAnimations: true,
      showHints: false,
    });
    saveSettings(custom, storage);
    expect(loadSettings(storage)).toEqual(custom);
  });

  it('clamps out-of-range values from untrusted storage', () => {
    const storage = memoryStorage({
      [SETTINGS_KEY]: JSON.stringify({ masterVolume: 999, musicVolume: -5, textSpeed: 'warp', language: 'en' }),
    });
    const loaded = loadSettings(storage);
    expect(loaded.masterVolume).toBe(100);
    expect(loaded.musicVolume).toBe(0);
    expect(loaded.textSpeed).toBe('normal');
    expect(loaded.language).toBe('ru');
  });

  it('stores settings outside game.save.v2.* and reset keeps saves and tutorial flags', () => {
    const storage = memoryStorage({
      'game.save.v2.slot1': '{"keep":true}',
      'game.save.v2.auto': '{"keep":"auto"}',
      'ui_tut_move': '1',
    });
    markHintSeen('ui_tut_interact_far', storage);
    saveSettings(patchSettings(DEFAULT_SETTINGS, { masterVolume: 10 }), storage);
    expect(storage.data.get(SETTINGS_KEY)).toBeDefined();
    expect([...storage.data.keys()].some((key) => key.startsWith('game.save.v2.') && key !== 'game.save.v2.slot1' && key !== 'game.save.v2.auto')).toBe(false);

    resetSettings(storage);
    expect(loadSettings(storage)).toEqual(DEFAULT_SETTINGS);
    expect(storage.data.get('game.save.v2.slot1')).toBe('{"keep":true}');
    expect(storage.data.get('game.save.v2.auto')).toBe('{"keep":"auto"}');
    expect(isHintSeen('ui_tut_move', storage)).toBe(true);
    expect(isHintSeen('ui_tut_interact_far', storage)).toBe(true);

    resetHints(storage);
    expect(isHintSeen('ui_tut_move', storage)).toBe(false);
    expect(isHintSeen('ui_tut_interact_far', storage)).toBe(false);
    expect(storage.data.get('game.save.v2.slot1')).toBe('{"keep":true}');
    expect(storage.data.get(SETTINGS_KEY)).toBeDefined();
  });

  it('maps text speed settings to characters per second and reveals dialogue text', () => {
    expect(textSpeedCps({ textSpeed: 'slow' })).toBe(25);
    expect(textSpeedCps({ textSpeed: 'normal' })).toBe(40);
    expect(textSpeedCps({ textSpeed: 'fast' })).toBe(80);
    expect(textSpeedCps({ textSpeed: 'instant' })).toBe(0);
    expect(nextTextSpeed('normal', 1)).toBe('fast');
    expect(nextTextSpeed('slow', -1)).toBe('instant');

    expect(revealText('Привет, мир', 0, 40)).toBe('');
    expect(revealText('Привет, мир', 100, 40)).toBe('Прив');
    expect(revealText('Привет, мир', 200, 40)).toBe('Привет, ');
    expect(revealText('Привет, мир', 1_000, 40)).toBe('Привет, мир');
    expect(revealText('Привет, мир', 0, 0)).toBe('Привет, мир');
  });

  it('does not double the colon in settings row labels', () => {
    expect(formatSettingRow('Громкость: общая', '80%')).toBe('Громкость: общая — 80%');
    expect(formatSettingRow('Скорость текста', 'Обычно')).toBe('Скорость текста: Обычно');
    expect(formatSettingRow('Увеличенное окно QTE', '+50%')).toBe('Увеличенное окно QTE: +50%');
  });

  it('keeps sound subtitles on by default and honours an explicit off (T6)', () => {
    const storage = memoryStorage();
    expect(DEFAULT_SETTINGS.showSubtitles).toBe(true);
    expect(loadSettings(storage).showSubtitles).toBe(true);
    storage.setItem(SETTINGS_KEY, JSON.stringify({ showSubtitles: false }));
    expect(loadSettings(storage).showSubtitles).toBe(false);
    resetSettings(storage);
    expect(loadSettings(storage).showSubtitles).toBe(true);
  });

  it('stretches QTE windows by 50% only when enabled (2250/1800)', () => {
    expect(qteWindowMs(1500, { qteWindowPlus: false })).toBe(1500);
    expect(qteWindowMs(1200, { qteWindowPlus: false })).toBe(1200);
    expect(qteWindowMs(1500, { qteWindowPlus: true })).toBe(2250);
    expect(qteWindowMs(1200, { qteWindowPlus: true })).toBe(1800);
  });

  it('forces screen shake off under reduce-animations and shortens fades only', () => {
    expect(effectiveShake({ screenShake: true, reduceAnimations: false })).toBe(true);
    expect(effectiveShake({ screenShake: false, reduceAnimations: false })).toBe(false);
    expect(effectiveShake({ screenShake: true, reduceAnimations: true })).toBe(false);
    expect(transitionMs(250, { reduceAnimations: false })).toBe(250);
    expect(transitionMs(250, { reduceAnimations: true })).toBeLessThan(250);
  });

  it('turns flashes into a single muted frame under reduce-flashes', () => {
    const normal = fxPlan('flash', 60, { reduceFlashes: false, reduceAnimations: false });
    const reduced = fxPlan('flash', 60, { reduceFlashes: true, reduceAnimations: false });
    expect(normal.color).toBe(0xffffff);
    expect(normal.alpha).toBeGreaterThan(reduced.alpha);
    expect(reduced.color).not.toBe(0xffffff);
    expect(reduced.durationMs).toBeLessThanOrEqual(60);
    const fade = fxPlan('fade', 400, { reduceFlashes: false, reduceAnimations: true });
    expect(fade.durationMs).toBeLessThan(400);
  });

  it('scales audio gain by master and channel, with UI using SFX', () => {
    const settings: SettingsData = { ...DEFAULT_SETTINGS };
    expect(effectiveGain(settings, 'music')).toBeCloseTo(0.8 * 0.7);
    expect(effectiveGain(settings, 'sfx')).toBeCloseTo(0.8 * 0.8);
    expect(effectiveGain(settings, 'ui')).toBeCloseTo(effectiveGain(settings, 'sfx'));
    expect(effectiveGain(settings, 'ambient')).toBeCloseTo(0.8 * 0.7);
    expect(effectiveGain({ ...settings, masterVolume: 0 }, 'sfx')).toBe(0);
  });

  it('applies +50% QTE windows through Session without touching GameState', async () => {
    const db = await content();
    const applied: SettingsData[] = [];
    const audio = {
      muted: false,
      unlock: () => undefined,
      loopPlay: () => undefined,
      play: () => undefined,
      stop: () => undefined,
      applySettings: (value: SettingsData) => applied.push(value),
    } as unknown as AudioBus;
    const game = {
      scene: {
        isActive: () => false,
        isPaused: () => false,
        start: () => undefined,
        stop: () => undefined,
        pause: () => undefined,
        resume: () => undefined,
        bringToTop: () => undefined,
      },
      registry: { set: () => undefined },
    } as unknown as GameLike;
    const session = new Session(game, db, db.i18n, audio, new InputAdapter());
    try {
      const stateBefore = JSON.stringify({
        heroes: session.state.heroes,
        groups: session.state.groups,
        flags: session.state.flags,
        counters: session.state.counters,
        storyBag: session.state.storyBag,
      });
      session.updateSettings({ qteWindowPlus: true });
      expect(session.settings.qteWindowPlus).toBe(true);
      expect(applied.at(-1)?.qteWindowPlus).toBe(true);

      const privateQte = (session as unknown as { qte: (spec: { id: string; keys: string[]; windowMs: number }) => Promise<boolean> }).qte;
      const pending = privateQte.call(session, { id: 'qte_plaster', keys: ['Space', 'Enter'], windowMs: 1500 });
      expect(session.qteSpec?.windowMs).toBe(2250);
      expect(session.peekHint()?.id).toBe('ui_tut_qte');
      session.completeQte(true);
      await expect(pending).resolves.toBe(true);

      session.updateSettings({ qteWindowPlus: false });
      const second = privateQte.call(session, { id: 'qte_chandelier', keys: ['Space', 'Enter'], windowMs: 1200 });
      expect(session.qteSpec?.windowMs).toBe(1200);
      session.completeQte(true);
      await expect(second).resolves.toBe(true);

      session.resetSettings();
      expect(session.settings).toEqual(DEFAULT_SETTINGS);
      expect(
        JSON.stringify({
          heroes: session.state.heroes,
          groups: session.state.groups,
          flags: session.state.flags,
          counters: session.state.counters,
          storyBag: session.state.storyBag,
        }),
      ).toBe(stateBefore);
    } finally {
      session.destroy();
    }
  });

  it('persists Session settings separately from saves and keeps tutorial flags on reset', async () => {
    const db = await content();
    const storage = memoryStorage({
      'game.save.v2.slot1': '{"keep":true}',
      ui_tut_move: '1',
    });
    vi.stubGlobal('localStorage', storage);
    const audio = { muted: false, unlock: () => undefined, loopPlay: () => undefined, play: () => undefined, stop: () => undefined } as unknown as AudioBus;
    const game = {
      scene: {
        isActive: () => false,
        isPaused: () => false,
        start: () => undefined,
        stop: () => undefined,
        pause: () => undefined,
        resume: () => undefined,
        bringToTop: () => undefined,
      },
      registry: { set: () => undefined },
    } as unknown as GameLike;
    const session = new Session(game, db, db.i18n, audio, new InputAdapter());
    try {
      session.updateSettings({ textSpeed: 'fast', reduceFlashes: true });
      const stored = JSON.parse(storage.getItem(SETTINGS_KEY) ?? '{}') as Partial<SettingsData>;
      expect(stored.textSpeed).toBe('fast');
      expect(stored.reduceFlashes).toBe(true);
      session.resetSettings();
      expect(storage.getItem('game.save.v2.slot1')).toBe('{"keep":true}');
      expect(storage.getItem('ui_tut_move')).toBe('1');
      expect(loadSettings(storage)).toEqual(DEFAULT_SETTINGS);
    } finally {
      session.destroy();
      vi.unstubAllGlobals();
    }
  });

  it('shows the 18+ warning at launch and remembers the session when disabled', () => {
    const session = memoryStorage();
    expect(shouldShowWarning({ showWarning: true }, session)).toBe(true);
    expect(consumeWarning({ showWarning: true }, session)).toBe(true);
    // Enabled: each page launch shows it again even within a tab session.
    expect(shouldShowWarning({ showWarning: true }, session)).toBe(true);

    const offSession = memoryStorage();
    expect(consumeWarning({ showWarning: false }, offSession)).toBe(true);
    expect(offSession.data.get(WARNING_SESSION_KEY)).toBe('1');
    expect(shouldShowWarning({ showWarning: false }, offSession)).toBe(false);
    expect(consumeWarning({ showWarning: false }, offSession)).toBe(false);
  });
});
