import { applyBattleResult } from '../battle/applyBattle';
import { buildBattle } from '../battle/setup';
import type { BattleResult } from '../battle/types';
import { QTE_BEAM_ID, QTE_GLASS_ID } from './qteConfig';
import { signatureOf, type ContentDB } from './ContentLoader';
import { EventBus } from './EventBus';
import { t } from './i18n';
import { Rng } from './Rng';
import type { Dir, GameState, I18nTree, NoteKind } from './schemas';
import { activeGroup, survivors } from './state';
import { ambienceForRoom, type AudioBus } from '../ui/audio';
import {
  VOICE_ACTIVE,
  VOICE_MONSTER_PREFIX,
  VOICE_NARRATOR,
  VOICE_NPC_PREFIX,
  voiceClipName,
  voiceSpeakerKind,
  type VoiceSpeakerKind,
} from './voiceConfig';
import type { InputAdapter } from '../ui/InputAdapter';
import {
  applyAudioSettings,
  loadSettings,
  patchSettings,
  qteWindowMs,
  resetSettings as defaultSettings,
  saveSettings,
  type SettingsData,
} from '../ui/settings';
import {
  hintById,
  markHintSeen as persistHintSeen,
  pickHint,
  resetHints as clearHintFlags,
  syncObsoleteHints,
  type HintContext,
} from '../ui/tutorial';
import { DIRS, DIR_VEC } from './dir';
import { isCancel, isConfirmOrInteract } from '../ui/widgets';
import { SCREEN_SCENES, showEnding, showPrototypeEnd, showTitle, type ScreenMode } from '../scenes/flow';
import { materializeTestSave, resolveEnding } from '../systems/EndingSystem';
import { canListenCassette, canUseCassettePlayer, listenCassette } from '../systems/CassetteSystem';
import { applyFinalChoice, isFinalChoiceAvailable } from '../systems/FinalChoiceSystem';
import {
  createRhythmAttemptState,
  submitManualRhythm,
  submitRecordedRhythm,
  type RhythmAttemptState,
} from '../systems/RhythmPuzzleSystem';
import {
  RHYTHM_PUMP_ID,
  RHYTHM_PUMP_MAX_ATTEMPTS,
  RHYTHM_PUMP_PATTERN_MS,
  RHYTHM_PUMP_SOLVED_FLAG,
  RHYTHM_PUMP_TOLERANCE_MS,
} from './rhythmConfig';
import { setFlag } from '../systems/FlagSystem';
import { intervalsFromTaps } from '../ui/rhythmUi';
import { applyExpiredCollapses, syncCollapseTimers, tickTimers } from '../systems/TimerSystem';
import { TIMER_SESSION_TICK_MS, timersPausedInMode } from './timersConfig';
import { expandEncounter, virtualSteps } from '../systems/EncounterSystem';
import {
  eventById,
  runEvent,
  type EventIO,
  type LongActionOutcome,
  type LongActionSpec,
  type SayOptions,
} from '../systems/EventRunner';
import { createNewGame } from '../systems/GameFactory';
import { deathKey } from '../systems/DeathSystem';
import { dropItem, hasItem, pickupFloor, transferItem, useFieldItem } from '../systems/InventorySystem';
import { findInteract, planMove, transitionTo } from '../systems/MovementSystem';
import {
  killHero,
  leaderId,
  mergeGroups,
  onBecomeActive,
  splitGroup,
  switchGroup,
  transferHero as transferPartyHero,
  type BecomeActiveInfo,
  type GroupWipeInfo,
  type PartyHooks,
} from '../systems/PartySystem';
import {
  autosave as writeAutosave,
  loadAutosave,
  loadSlot as readSlot,
  SaveError,
  saveContextFor,
  saveErrorMessage,
  saveToSlot,
  type SaveContext,
} from '../systems/SaveSystem';

export type PlayMode =
  | 'title'
  | 'explore'
  | 'dialog'
  | 'doc'
  | 'qte'
  | 'longAction'
  | 'battle'
  | 'menu'
  | 'inventory'
  | 'groups'
  | 'journal'
  | 'map'
  | 'save'
  | 'pause'
  | 'settings'
  | 'prototypeEnd'
  | 'ending'
  | 'finalChoice'
  | 'rhythm';

/** Structural slice of the engine game object that Session needs; keeps core free of engine imports. */
export interface SceneManagerLike {
  isActive(key: string): boolean;
  isPaused(key: string): boolean;
  start(key: string): void;
  stop(key: string): void;
  pause(key: string): void;
  resume(key: string): void;
  bringToTop(key: string): void;
}

export interface GameLike {
  scene: SceneManagerLike;
  registry: { set(key: string, value: unknown): unknown };
}

export interface DocRequest {
  kind: NoteKind;
  id: string;
  revealed: boolean;
  /** True on the first read (before `read_<id>` is set by the event). */
  firstRead?: boolean;
}

export interface QteSpec {
  id: string;
  keys: string[];
  windowMs: number;
}

export interface DialogueLine {
  speaker: string;
  text: string;
  portraitId?: string;
  /** Voice role kind for the caption style (hybrid voice, #139). */
  voiceKind?: VoiceSpeakerKind;
  /** Canonical voice clip name `voice_<speaker>_<key>`; played when the file exists. */
  voiceClip?: string;
}

export interface LongActionRuntime {
  spec: LongActionSpec;
  startedAt: number;
  durationMs: number;
  remainingMs: number;
  interruptOnEncounter: boolean;
}

const SCREEN_MODES: readonly ScreenMode[] = [
  'menu',
  'inventory',
  'groups',
  'journal',
  'map',
  'save',
  'pause',
  'settings',
  'prototypeEnd',
];

function isScreenMode(mode: PlayMode): mode is ScreenMode {
  return (SCREEN_MODES as readonly string[]).includes(mode);
}

/**
 * The only place scenes meet the rules. Scenes render `state` and forward keys.
 * Autosave is a fourth blob beside the three manual slots, so a death cannot
 * overwrite a slot the player chose.
 */
export class Session {
  readonly bus = new EventBus();
  state: GameState;
  mode: PlayMode = 'explore';
  god = false;
  noEncounters = false;
  /** Presses through dialogs, QTEs and battles. Used by the screenshot playthrough. */
  autoplay = false;
  line: DialogueLine | null = null;
  toastText = '';
  toastUntil = 0;
  endingId = '';
  qteSpec: QteSpec | null = null;
  doc: DocRequest | null = null;
  battleConfig: ReturnType<typeof buildBattle> | null = null;
  battleKey: ((code: string) => void) | null = null;
  qteKey: ((code: string) => void) | null = null;
  docKey: ((code: string) => void) | null = null;
  menuKey: ((code: string) => void) | null = null;
  rhythmKey: ((code: string) => void) | null = null;
  finalChoiceKey: ((code: string) => void) | null = null;
  rhythmTaps: number[] = [];
  rhythmAttempt: RhythmAttemptState = createRhythmAttemptState();
  rhythmLastMatched: boolean | null = null;
  longAction: LongActionRuntime | null = null;
  settings: SettingsData;
  hint: { id: string; textKey: string; text: string; acked: boolean } | null = null;
  /** Timestamp of the current dialogue line, used for the text-speed reveal. */
  lineStartedAt = 0;

  private booted = false;
  private ended = false;
  private busyDepth = 0;
  private cooldown = 0;
  private sayResolve: (() => void) | null = null;
  private sayTimer: ReturnType<typeof setTimeout> | null = null;
  private saySkippable = true;
  private qteResolve: ((ok: boolean) => void) | null = null;
  private docResolve: (() => void) | null = null;
  private rhythmResolve: (() => void) | null = null;
  private docFromJournal = false;
  private battleResolve: ((result: BattleResult) => void) | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private pendingWipe: GroupWipeInfo | null = null;
  private pendingActive: BecomeActiveInfo | null = null;
  private screenResolve: (() => void) | null = null;
  private settingsReturn: 'explore' | 'pause' = 'explore';
  private pauseOrigin: 'explore' | 'battle' = 'explore';
  private pendingActiveRecheck = false;
  private longActionCancel: (() => void) | null = null;
  private busyToastAt = 0;
  private hintEvent: string | null = null;
  private lastHintAt: Record<string, number> = {};

  constructor(
    private game: GameLike,
    readonly content: ContentDB,
    readonly i18n: I18nTree,
    private audio: AudioBus,
    private input: InputAdapter,
  ) {
    this.state = createNewGame(content, 1);
    this.settings = loadSettings();
    applyAudioSettings(this.audio, this.settings);
    this.bus.on('explore:room', ({ roomId }) => this.syncAmbience(roomId));
    this.timer = setInterval(() => {
      if (this.ended || this.mode === 'title') return;
      const ticked = tickTimers(this.state, TIMER_SESSION_TICK_MS, { paused: timersPausedInMode(this.mode) });
      const collapsed = applyExpiredCollapses(ticked.state, ticked.expired);
      this.state = { ...collapsed, playTimeSec: collapsed.playTimeSec + 1 };
      if (!this.ended && this.state.groups.length === 0) this.goEnding();
    }, TIMER_SESSION_TICK_MS);
  }

  destroy(): void {
    this.clearSayTimer();
    this.longActionCancel?.();
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.bus.clear();
  }

  text(key: string, vars?: Record<string, string | number>): string {
    return t(this.i18n, key, vars);
  }

  newGame(seed: number): void {
    clearHintFlags();
    this.assume(createNewGame(this.content, seed >>> 0));
  }

  assume(state: GameState): void {
    this.clearSayTimer();
    this.saySkippable = true;
    this.state = syncCollapseTimers(state);
    this.booted = false;
    this.ended = false;
    this.mode = 'explore';
    this.line = null;
    this.god = false;
    this.noEncounters = false;
    this.pendingWipe = null;
    this.pendingActive = null;
    this.pendingActiveRecheck = false;
    this.pauseOrigin = 'explore';
    this.docFromJournal = false;
    this.hint = null;
    this.hintEvent = null;
    this.recomputeHint();
  }

  /** Updates settings in memory and in dedicated storage (never in saves). */
  updateSettings(patch: Partial<SettingsData>): void {
    this.settings = patchSettings(this.settings, patch);
    saveSettings(this.settings);
    applyAudioSettings(this.audio, this.settings);
    this.refresh();
  }

  /** Restores default settings; saves and tutorial flags stay untouched. */
  resetSettings(): void {
    this.settings = defaultSettings();
    applyAudioSettings(this.audio, this.settings);
    this.refresh();
  }

  /** Clears all `ui_tut_*` flags (new game / "show hints again"). */
  resetHints(): void {
    clearHintFlags();
    this.hint = null;
    this.hintEvent = null;
    this.lastHintAt = {};
    this.recomputeHint();
    this.refresh();
  }

  markHintSeen(id: string): void {
    persistHintSeen(id);
    if (this.hint?.id === id) this.hint = null;
  }

  /** Marks the currently displayed hint as shown (called by the rendering scene). */
  ackHint(id: string): void {
    if (!this.hint || this.hint.id !== id || this.hint.acked) return;
    this.hint.acked = true;
    const now = Date.now();
    this.lastHintAt[id] = now;
    const def = hintById(id);
    if (def?.oneShot) persistHintSeen(id);
  }

  /** Signals a discrete tutorial trigger and recomputes the active hint. */
  signalHint(event: string): void {
    this.hintEvent = event;
    this.recomputeHint();
    this.refresh();
  }

  /** Current tutorial hint (non-blocking advice strip), if any. */
  peekHint(): { id: string; textKey: string; text: string; acked: boolean } | null {
    return this.hint;
  }

  private recomputeHint(): void {
    if (this.hint && !this.hint.acked) {
      const def = hintById(this.hint.id);
      if (def && def.modes.includes(this.mode)) {
        // Keep a pending hint visible until the active scene actually renders it.
        this.hintEvent = null;
        return;
      }
    }
    this.hint = null;
    const ctx: HintContext = {
      state: this.state,
      content: this.content,
      settings: { showHints: this.settings.showHints },
      mode: this.mode,
      event: this.hintEvent ?? undefined,
      now: Date.now(),
      lastShownAt: this.lastHintAt,
    };
    this.hintEvent = null;
    syncObsoleteHints(ctx);
    const pick = pickHint(ctx);
    if (!pick) {
      this.hint = null;
      return;
    }
    this.hint = { id: pick.id, textKey: pick.textKey, text: this.text(pick.textKey), acked: false };
  }

  /** Emits the appropriate tutorial trigger for an interacted event (03 §5). */
  private signalInteractionHint(eventId: string): void {
    const flags = this.state.flags;
    if (eventId === 'ev_z1_corridor_door' && flags.read_note_01 !== true) {
      this.signalHint('door_need_note');
    } else if (
      eventId === 'ev_z2_parlor_door' &&
      flags.lock_parlor_open !== true &&
      !hasItem(this.state, 'key_parlor', 'bag') &&
      !hasItem(this.state, 'lockpicks', 'group') &&
      !hasItem(this.state, 'lockpicks_spare', 'bag')
    ) {
      this.signalHint('parlor_door_locked');
    } else if (eventId === 'ev_z2_beam') {
      this.signalHint('beam_interact');
    } else if (eventId === 'ev_fresco_02') {
      this.signalHint('fresco_02_interact');
    } else if (eventId === 'ev_box_equipment') {
      this.signalHint('box_opened');
    }
  }

  async bootRoom(): Promise<void> {
    if (this.booted || this.ended) return;
    this.booted = true;
    this.audio.unlock();
    this.syncAmbience(activeGroup(this.state)?.roomId ?? this.content.manifest.startRoom);
    await this.occupy(() => this.enterCurrent());
  }

  /** Switch the looping ambience to the active room's zone unless a battle/ending owns the loop. */
  private syncAmbience(roomId: string | undefined): void {
    if (this.ended || this.mode === 'battle' || this.mode === 'title' || this.mode === 'ending') return;
    this.audio.loopPlay(ambienceForRoom(roomId ?? activeGroup(this.state)?.roomId ?? this.content.manifest.startRoom));
  }

  holdMove(dt: number): void {
    if (this.mode !== 'explore' || this.busyDepth > 0 || this.ended) return;
    this.cooldown -= dt;
    const dir = this.input.currentDir();
    if (!dir) {
      this.cooldown = 0;
      return;
    }
    if (this.cooldown > 0) return;
    this.cooldown = 170;
    void this.tryMove(dir);
  }

  handleKey(code: string): void {
    this.audio.unlock();
    if (this.ended && this.mode !== 'ending') return;
    if (code === 'TouchConfirm') {
      this.touchConfirm();
      return;
    }
    if (this.mode === 'battle') {
      this.battleKey?.(code);
      return;
    }
    if (this.mode === 'qte') {
      this.qteKey?.(code);
      return;
    }
    if (this.mode === 'rhythm') {
      this.rhythmKey?.(code);
      return;
    }
    if (this.mode === 'finalChoice') {
      this.finalChoiceKey?.(code);
      return;
    }
    if (this.mode === 'doc') {
      this.docKey?.(code);
      return;
    }
    if (this.mode === 'longAction') {
      if (isCancel(code)) this.longActionCancel?.();
      else if (code === 'KeyG' || code === 'KeyI' || code === 'KeyJ' || code === 'KeyM' || code === 'Tab') {
        if (Date.now() >= this.busyToastAt) {
          this.busyToastAt = Date.now() + 2000;
          this.toast(this.text('ui.busy'));
        }
      }
      return;
    }
    if (this.mode === 'dialog') {
      if (isConfirmOrInteract(code)) this.advance();
      return;
    }
    if (isScreenMode(this.mode)) {
      this.menuKey?.(code);
      return;
    }
    if (this.mode !== 'explore' || this.busyDepth > 0) return;
    if (code === 'KeyI') void this.openScreen('inventory');
    else if (code === 'KeyG') this.openGroups();
    else if (code === 'KeyJ') void this.openScreen('journal');
    else if (code === 'KeyM') this.openMap();
    else if (code === 'Tab') this.cycleGroup();
    else if (isCancel(code)) this.openPause();
    else if (isConfirmOrInteract(code)) void this.interact();
  }

  /** Opens the map screen only after the wall plan has been found. */
  openMap(): void {
    if (this.state.flags.map_opened !== true) {
      this.audio.play('sfx_ui_deny');
      this.toast(this.text('ui.map_unavailable'));
      this.signalHint('map_denied');
      return;
    }
    void this.openScreen('map');
  }

  /** Opens the group screen only after the vestibule introduction. */
  openGroups(): void {
    if (this.state.flags.intro_vestibule_seen !== true) {
      this.audio.play('sfx_ui_deny');
      this.toast(this.text('ui.groups_unavailable'));
      return;
    }
    this.markHintSeen('ui_tut_group_switch');
    void this.openScreen('groups');
  }

  /** Opens pause from exploration (full menu). */
  openPause(): void {
    if (this.mode !== 'explore') return;
    this.pauseOrigin = 'explore';
    void this.openScreen('pause');
  }

  /** Opens the reduced battle pause menu and freezes the Battle scene until resumed. */
  openBattlePause(): void {
    if (this.mode !== 'battle') return;
    this.pauseOrigin = 'battle';
    if (this.game.scene.isActive('Battle')) this.game.scene.pause('Battle');
    this.startScreen('pause');
  }

  /** True while the pause/settings screen was opened from battle. */
  isBattlePause(): boolean {
    return this.pauseOrigin === 'battle' && (this.mode === 'pause' || this.mode === 'settings');
  }

  openSettings(returnTo: 'explore' | 'pause' = 'explore'): void {
    this.settingsReturn = returnTo;
    this.startScreen('settings');
  }

  closeSettings(): void {
    if (this.settingsReturn === 'pause') {
      this.settingsReturn = 'explore';
      this.startScreen('pause');
      return;
    }
    this.closeScreen();
  }

  /** Opens a modal screen scene and resolves when the screen closes. */
  openScreen(mode: ScreenMode): Promise<void> {
    this.startScreen(mode);
    if (mode === 'journal') {
      if (this.state.notesFound.length === 0) {
        this.hintEvent = 'journal_empty';
        this.recomputeHint();
        this.refresh();
      } else {
        this.markHintSeen('ui_tut_truth');
      }
    }
    if (mode === 'inventory') this.markHintSeen('ui_tut_inventory');
    return new Promise((resolve) => {
      this.screenResolve = resolve;
    });
  }

  closeScreen(): void {
    const key = this.currentScreenKey();
    const previousMode = this.mode;
    if (key && this.game.scene.isActive(key)) this.game.scene.stop(key);
    if (previousMode === 'save') this.markHintSeen('ui_tut_save');
    if (previousMode === 'groups') this.markHintSeen('ui_tut_group_switch');
    if (previousMode === 'inventory') this.markHintSeen('ui_tut_inventory');
    if (this.mode === 'pause' && this.pauseOrigin === 'battle') {
      this.mode = 'battle';
      if (this.game.scene.isPaused('Battle')) this.game.scene.resume('Battle');
      this.pauseOrigin = 'explore';
      this.settleScreen();
      this.recomputeHint();
      this.refresh();
      return;
    }
    const wasGroups = this.mode === 'groups';
    if (isScreenMode(this.mode)) this.mode = 'explore';
    this.pauseOrigin = 'explore';
    this.settleScreen();
    this.recomputeHint();
    this.refresh();
    if (wasGroups && this.pendingActiveRecheck) {
      this.pendingActiveRecheck = false;
      queueMicrotask(() => {
        if (!this.ended && this.mode === 'explore' && activeGroup(this.state)) void this.reenterActiveRoom();
      });
    }
  }

  private currentScreenKey(): string | null {
    return isScreenMode(this.mode) ? SCREEN_SCENES[this.mode] : null;
  }

  private settleScreen(): void {
    const resolve = this.screenResolve;
    this.screenResolve = null;
    resolve?.();
  }

  private startScreen(mode: ScreenMode): void {
    const target = SCREEN_SCENES[mode];
    const oldKey = this.currentScreenKey();
    if (oldKey && oldKey !== target && this.game.scene.isActive(oldKey)) this.game.scene.stop(oldKey);
    this.settleScreen();
    this.mode = mode;
    this.audio.play('sfx_ui_confirm');
    this.recomputeHint();
    this.refresh();
    if (this.game.scene.isActive(target)) this.game.scene.stop(target);
    this.game.scene.start(target);
    this.game.scene.bringToTop(target);
  }

  advance(): void {
    if (!this.sayResolve) return;
    // A non-skippable auto-closing scene ignores manual advance until its timer fires.
    if (!this.saySkippable && this.sayTimer !== null) return;
    this.finishSay();
  }

  private finishSay(): void {
    const resolve = this.sayResolve;
    if (!resolve) return;
    this.sayResolve = null;
    this.clearSayTimer();
    this.line = null;
    if (this.mode === 'dialog') this.mode = 'explore';
    resolve();
    this.recomputeHint();
    this.refresh();
  }

  private clearSayTimer(): void {
    if (this.sayTimer !== null) clearTimeout(this.sayTimer);
    this.sayTimer = null;
  }

  async tryMove(dir: Dir): Promise<void> {
    if (this.busyDepth > 0 || this.mode !== 'explore' || this.ended) return;
    await this.occupy(async () => {
      const rng = Rng.fromState(this.state.rngState);
      const plan = planMove(this.state, this.content, dir, rng, { encounters: !this.noEncounters });
      this.adopt(plan.state);
      if (plan.blocked || !plan.moved || this.ended) {
        if (plan.blocked && activeGroup(this.state)?.roomId === 'z1_porch') this.signalHint('interact_far');
        return;
      }
      this.markHintSeen('ui_tut_move');
      if (
        activeGroup(this.state)?.roomId === 'z1_cloakroom' &&
        this.state.flags.tutorial_shadow_done === true
      ) {
        this.signalHint('cooldown_step');
      }
      for (const id of plan.picked) this.toast(this.text('item.picked', { name: this.itemName(id) }));
      if (plan.full) this.toast(this.text('item.full'));
      if (plan.exit) {
        this.adopt(transitionTo(this.state, this.content, plan.exit.to, plan.exit.spawn));
        await this.enterCurrent();
        return;
      }
      if (plan.encounter) {
        const fought = await this.playBattle(this.state, this.encounterIdFor(plan.encounter));
        this.adopt(fought.state);
        if (this.ended || !activeGroup(this.state)) return;
      }
      if (plan.stepEvent && activeGroup(this.state)) await this.runEventId(plan.stepEvent);
    });
  }

  async interact(): Promise<void> {
    if (this.busyDepth > 0 || this.mode !== 'explore' || this.ended) return;
    await this.occupy(async () => {
      const found = findInteract(this.state, this.content);
      if (!found) {
        if (activeGroup(this.state)?.roomId === 'z1_porch') this.signalHint('interact_far');
        return;
      }
      this.markHintSeen('ui_tut_interact_far');
      if (found.floor) {
        const group = activeGroup(this.state);
        if (group) this.takeFloor(group.roomId, found.floor.x, found.floor.y);
        return;
      }
      if (found.locked) {
        this.toast(this.text('door.locked'));
        return;
      }
      if (found.exit) {
        this.adopt(transitionTo(this.state, this.content, found.exit.to, found.exit.spawn));
        await this.enterCurrent();
        return;
      }
      if (found.eventId) {
        this.signalInteractionHint(found.eventId);
        if (
          found.eventId === 'ev_pump_panel' &&
          this.state.flags[RHYTHM_PUMP_SOLVED_FLAG] !== true
        ) {
          await this.openRhythmPuzzle();
          return;
        }
        if (
          (found.eventId === 'ev_final_choice' ||
            found.eventId === 'ev_final_finish' ||
            found.eventId === 'ev_final_leave') &&
          isFinalChoiceAvailable(this.state) &&
          this.state.finalChoice === null
        ) {
          this.openFinalChoice();
          return;
        }
        await this.runEventId(found.eventId);
      }
    });
  }

  cycleGroup(): void {
    const alive = this.state.groups.filter((group) => group.members.some((id) => this.heroAlive(id)));
    if (alive.length < 2) {
      this.toast(this.text('ui.no_second_group'));
      return;
    }
    const ids = this.state.groups.map((group) => group.id);
    const index = ids.indexOf(this.state.activeGroupId);
    const next = ids[(index + 1) % ids.length];
    if (next) this.switchTo(next);
  }

  private heroAlive(id: string): boolean {
    return this.state.heroes.some((hero) => hero.id === id && hero.alive);
  }

  switchTo(groupId: string): void {
    const beforeGroup = activeGroup(this.state);
    const before = beforeGroup?.roomId;
    const result = switchGroup(this.state, groupId);
    if (!result.ok) {
      this.toast(this.text(result.error));
      return;
    }
    const activeInfo = onBecomeActive(result.state, beforeGroup?.id);
    this.adopt(activeInfo.state);
    this.markHintSeen('ui_tut_group_switch');
    const after = activeGroup(this.state)?.roomId;
    if (after && after !== before) this.bus.emit('explore:room', { roomId: after });
    if (this.mode === 'groups') {
      // 03 §4.6: the group screen stays open and active; recheck onEnter after closing it.
      this.pendingActiveRecheck = true;
      this.refresh();
      return;
    }
    this.mode = 'explore';
    if (activeInfo.roomId) void this.reenterActiveRoom();
  }

  split(ids: string[]): void {
    const group = activeGroup(this.state);
    if (!group) return;
    const result = splitGroup(this.state, group.id, ids, this.mode);
    if (!result.ok) {
      this.toast(this.text(result.error));
      return;
    }
    this.adopt(result.state);
    this.toast(this.text('party.active', { id: this.groupLabel(result.state.groups.at(-1)?.id ?? '') }));
  }

  mergeInto(absorbId: string): void {
    const result = mergeGroups(this.state, this.state.activeGroupId, absorbId, this.mode);
    if (!result.ok) {
      this.toast(this.text(result.error));
      return;
    }
    this.adopt(result.state);
  }

  transferHero(heroId: string, toGroupId: string): void {
    const fromGroupId = this.state.heroes.find((hero) => hero.id === heroId)?.groupId ?? '';
    const result = transferPartyHero(this.state, heroId, fromGroupId, toGroupId, this.mode);
    if (!result.ok) {
      this.toast(this.text(result.error));
      return;
    }
    this.markHintSeen('ui_tut_exchange');
    this.adopt(result.state);
  }

  useItem(heroId: string, itemId: string, targetId: string): void {
    const result = useFieldItem(this.state, this.content, heroId, itemId, targetId);
    this.adopt(result.state);
    if (result.error) {
      if (result.error === 'item.not_now') {
        const target = this.state.heroes.find((hero) => hero.id === targetId);
        if (target && target.hp >= target.maxHp) {
          this.toast(this.text('ui.full_hp'));
          return;
        }
      }
      this.toast(this.text(result.error));
      return;
    }
    if (itemId === 'medkit') this.markHintSeen('ui_tut_inventory');
    if (result.textKey) {
      this.audio.play('sfx_heal');
      this.toast(this.text(result.textKey, { ...result.vars, name: this.heroName(targetId) }));
    }
  }

  dropHeld(heroId: string, itemId: string): void {
    const result = dropItem(this.state, heroId, itemId);
    if (!result.ok) {
      this.toast(this.text(result.error));
      return;
    }
    this.adopt(result.state);
  }

  giveItem(fromId: string, toId: string, itemId: string): void {
    const result = transferItem(this.state, fromId, toId, itemId, (id) => signatureOf(this.content, id));
    if (!result.ok) {
      this.toast(this.text(result.error));
      return;
    }
    this.adopt(result.state);
  }

  takeFloor(roomId: string, x: number, y: number): void {
    const group = activeGroup(this.state);
    if (!group || group.roomId !== roomId) return;
    const result = pickupFloor(this.state, this.content, group.id, x, y);
    this.adopt(result.state);
    for (const id of result.picked) this.toast(this.text('item.picked', { name: this.itemName(id) }));
    if (result.left.length > 0) this.toast(this.text('item.full'));
  }

  saveTo(slot: 0 | 1 | 2): boolean {
    try {
      saveToSlot(localStorage, slot, this.state, this.label(), this.saveContext());
      this.markHintSeen('ui_tut_save');
      this.toast(this.text('ui.saved'));
      return true;
    } catch (error) {
      this.toast(error instanceof SaveError ? this.text('ui.storage_error') : this.text('ui.storage_error'));
      return false;
    }
  }

  loadInto(slot: 0 | 1 | 2 | 'auto'): boolean {
    let next: GameState | null;
    try {
      const context = this.saveContext();
      next = slot === 'auto' ? loadAutosave(localStorage, context) : readSlot(localStorage, slot, context);
    } catch (error) {
      this.toast(saveErrorMessage(error));
      return false;
    }
    if (!next) {
      this.toast(this.text('menu.empty'));
      return false;
    }
    this.state = syncCollapseTimers(next);
    this.booted = false;
    this.ended = false;
    this.mode = 'explore';
    this.line = null;
    this.docFromJournal = false;
    this.pendingActiveRecheck = false;
    this.pauseOrigin = 'explore';
    const roomId = activeGroup(next)?.roomId ?? this.content.manifest.startRoom;
    this.bus.emit('state:changed', undefined);
    this.bus.emit('explore:room', { roomId });
    this.recomputeHint();
    this.refresh();
    return true;
  }

  toTitle(): void {
    this.audio.stop();
    this.destroy();
    this.game.registry.set('session', null);
    if (typeof window !== 'undefined' && window.__FRESKA__) window.__FRESKA__.session = null;
    showTitle(this.game);
  }

  healAll(): void {
    this.adopt({
      ...this.state,
      heroes: this.state.heroes.map((hero) =>
        hero.alive ? { ...hero, hp: hero.maxHp, prayer: hero.maxPrayer } : hero,
      ),
    });
  }

  killLeader(): void {
    const id = leaderId(this.state);
    if (!id) return;
    this.adopt(killHero(this.state, id, { hooks: this.partyHooks() }));
  }

  async warp(roomId: string): Promise<void> {
    const spawns = this.content.spawns[roomId];
    const name = spawns ? Object.keys(spawns)[0] : undefined;
    if (!name || this.busyDepth > 0) return;
    await this.occupy(async () => {
      this.adopt(transitionTo(this.state, this.content, roomId, name));
      await this.enterCurrent();
    });
  }

  async debugBattle(monsterId?: string): Promise<void> {
    if (this.busyDepth > 0 || this.mode === 'battle' || this.ended) return;
    const content = this.content;
    const fallback =
      content.monsters.find((monster) => !monster.boss && monster.pattern !== 'butler')?.id ??
      content.monsters[0]?.id;
    const id = monsterId ?? fallback;
    if (!id) return;
    const encounterId = this.encounterIdForMonster(id);
    if (!encounterId) return;
    await this.occupy(async () => {
      const fought = await this.playBattle(this.state, encounterId);
      this.adopt(fought.state);
    });
  }

  loadTest(id: string): void {
    const spec = this.content.testSaves.find((entry) => entry.id === id);
    if (!spec) return;
    this.state = materializeTestSave(this.content, spec);
    this.bus.emit('state:changed', undefined);
    this.goEnding();
  }

  previewFresco(): Promise<void> {
    const fresco = this.content.notes.find((entry) => entry.kind === 'fresco');
    if (!fresco) return Promise.resolve();
    return this.showDoc({ kind: 'fresco', id: fresco.id, revealed: true });
  }

  openNote(id: string): Promise<void> {
    return this.showDoc({ kind: 'note', id, revealed: false });
  }

  /** Opens a document from the journal; closing it returns to the journal screen. */
  openJournalDoc(id: string): void {
    const note = this.content.notes.find((entry) => entry.id === id);
    const kind = note?.kind ?? 'note';
    if (this.game.scene.isActive(SCREEN_SCENES.journal)) this.game.scene.stop(SCREEN_SCENES.journal);
    this.docFromJournal = true;
    void this.showDoc({ kind, id, revealed: kind === 'fresco' });
  }

  /**
   * Journal cassette listen: flags and notesFound go through CassetteSystem.
   * Replay is safe; missing player shows a toast and leaves state unchanged.
   */
  listenJournalCassette(id: string): boolean {
    const note = this.content.notes.find((entry) => entry.id === id);
    if (!note || note.kind !== 'cassette') return false;
    if (!canListenCassette(this.state, note)) {
      this.toast(this.text(canUseCassettePlayer(this.state) ? 'journal.need_player' : 'journal.need_player'));
      this.audio.play('sfx_ui_deny');
      return false;
    }
    this.adopt(listenCassette(this.state, note));
    this.audio.play('sfx_cassette');
    this.recomputeHint();
    this.refresh();
    return true;
  }

  chooseFinalChoice(choice: string): boolean {
    const next = applyFinalChoice(this.state, choice);
    if (next === this.state && this.state.finalChoice !== choice) return false;
    this.adopt(next);
    if (this.game.scene.isActive('FinalChoice')) this.game.scene.stop('FinalChoice');
    this.finalChoiceKey = null;
    this.goEnding();
    return true;
  }

  openFinalChoice(): void {
    this.mode = 'finalChoice';
    this.recomputeHint();
    this.refresh();
    if (!this.game.scene.isActive('FinalChoice')) this.game.scene.start('FinalChoice');
    this.game.scene.bringToTop('FinalChoice');
  }

  tapRhythm(atMs = Date.now()): void {
    if (this.mode !== 'rhythm' || this.rhythmAttempt.solved) return;
    this.rhythmTaps = [...this.rhythmTaps, atMs];
    this.audio.play('sfx_ui_confirm');
    if (this.rhythmTaps.length >= RHYTHM_PUMP_PATTERN_MS.length + 1) {
      this.submitRhythmManual();
      return;
    }
    this.refresh();
  }

  playRecordedRhythm(): void {
    if (this.mode !== 'rhythm') return;
    if (!canUseCassettePlayer(this.state) && !this.state.storyBag.includes('dictaphone_spare')) {
      this.toast(this.text('journal.need_player'));
      return;
    }
    const spec = this.rhythmSpec();
    const result = submitRecordedRhythm(spec, this.rhythmAttempt, [...RHYTHM_PUMP_PATTERN_MS]);
    this.rhythmAttempt = result.state;
    this.rhythmLastMatched = result.matched;
    this.rhythmTaps = [];
    if (result.matched) this.finishRhythm(true);
    else this.refresh();
  }

  cancelRhythm(): void {
    this.closeRhythm(false);
  }

  private rhythmSpec() {
    return {
      id: RHYTHM_PUMP_ID,
      patternMs: RHYTHM_PUMP_PATTERN_MS,
      toleranceMs: RHYTHM_PUMP_TOLERANCE_MS,
      maxAttempts: RHYTHM_PUMP_MAX_ATTEMPTS,
    };
  }

  private submitRhythmManual(): void {
    const result = submitManualRhythm(this.rhythmSpec(), this.rhythmAttempt, intervalsFromTaps(this.rhythmTaps));
    this.rhythmAttempt = result.state;
    this.rhythmLastMatched = result.matched;
    this.rhythmTaps = [];
    if (result.matched) this.finishRhythm(true);
    else this.refresh();
  }

  private finishRhythm(solved: boolean): void {
    if (solved) this.adopt(setFlag(this.state, RHYTHM_PUMP_SOLVED_FLAG, true));
    this.closeRhythm(solved);
  }

  private closeRhythm(_solved: boolean): void {
    if (this.game.scene.isActive('Rhythm')) this.game.scene.stop('Rhythm');
    this.rhythmKey = null;
    this.rhythmTaps = [];
    this.mode = 'explore';
    this.recomputeHint();
    this.refresh();
    const resolve = this.rhythmResolve;
    this.rhythmResolve = null;
    resolve?.();
  }

  private openRhythmPuzzle(): Promise<void> {
    this.rhythmTaps = [];
    this.rhythmAttempt = createRhythmAttemptState();
    this.rhythmLastMatched = null;
    this.mode = 'rhythm';
    this.recomputeHint();
    this.refresh();
    if (this.game.scene.isActive('Rhythm')) this.game.scene.stop('Rhythm');
    this.game.scene.start('Rhythm');
    this.game.scene.bringToTop('Rhythm');
    if (this.autoplay) {
      this.playRecordedRhythm();
      if (this.state.flags[RHYTHM_PUMP_SOLVED_FLAG] !== true) {
        this.rhythmAttempt = { attemptsUsed: 0, solved: true };
        this.finishRhythm(true);
      }
    }
    return new Promise((resolve) => {
      this.rhythmResolve = resolve;
    });
  }

  resolveBattle(result: BattleResult): void {
    const resolve = this.battleResolve;
    if (!resolve) return;
    this.battleResolve = null;
    resolve(result);
  }

  /** A walk inside the current room. The last step may take a door if that tile is the target. */
  planRoute(tx: number, ty: number): Dir[] | null {
    const start = activeGroup(this.state);
    if (!start) return null;
    const queue: { x: number; y: number; path: Dir[] }[] = [{ x: start.x, y: start.y, path: [] }];
    const seen = new Set([`${start.x},${start.y}`]);
    while (queue.length > 0) {
      const cur = queue.shift();
      if (!cur) break;
      if (cur.x === tx && cur.y === ty) return cur.path;
      for (const dir of DIRS) {
        const scratch = {
          ...this.state,
          groups: this.state.groups.map((group) =>
            group.id === start.id ? { ...group, x: cur.x, y: cur.y, dir } : group,
          ),
        };
        const plan = planMove(scratch, this.content, dir, Rng.fromState(scratch.rngState), { encounters: false });
        if (!plan.moved || plan.blocked) continue;
        const nx = cur.x + DIR_VEC[dir].x;
        const ny = cur.y + DIR_VEC[dir].y;
        if (plan.exit && !(nx === tx && ny === ty)) continue;
        const key = `${nx},${ny}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const path = [...cur.path, dir];
        if (nx === tx && ny === ty) return path;
        if (!plan.exit) queue.push({ x: nx, y: ny, path });
      }
    }
    return null;
  }

  face(dir: Dir): void {
    const group = activeGroup(this.state);
    if (!group) return;
    this.state = {
      ...this.state,
      groups: this.state.groups.map((entry) => (entry.id === group.id ? { ...entry, dir } : entry)),
    };
    this.bus.emit('state:changed', undefined);
    this.refresh();
  }

  completeQte(ok: boolean): void {
    const resolve = this.qteResolve;
    if (!resolve) return;
    this.qteResolve = null;
    if (this.game.scene.isActive('QTE')) this.game.scene.stop('QTE');
    this.qteSpec = null;
    if (this.mode === 'qte') this.mode = 'explore';
    if (!ok) this.hintEvent = 'qte_failed';
    resolve(ok);
    this.recomputeHint();
    this.refresh();
  }

  completeDoc(): void {
    const resolve = this.docResolve;
    if (!resolve) return;
    this.docResolve = null;
    if (this.game.scene.isActive('Document')) this.game.scene.stop('Document');
    this.doc = null;
    const back = this.docFromJournal;
    this.docFromJournal = false;
    if (this.mode === 'doc') this.mode = 'explore';
    this.markHintSeen('ui_tut_doc_read');
    resolve();
    this.recomputeHint();
    this.refresh();
    if (back && !this.ended && activeGroup(this.state)) {
      queueMicrotask(() => {
        if (!this.ended && this.mode === 'explore') void this.openScreen('journal');
      });
    }
  }

  heroName(id: string): string {
    const hero = this.content.heroes.find((entry) => entry.id === id);
    return hero ? t(this.i18n, hero.nameKey) : id;
  }

  itemName(id: string): string {
    const item = this.content.items.find((entry) => entry.id === id);
    return item ? t(this.i18n, item.nameKey) : id;
  }

  roomName(roomId: string | undefined): string {
    const room = this.content.rooms.find((entry) => entry.id === roomId);
    return room ? t(this.i18n, room.nameKey) : '';
  }

  /**
   * Human label for a group id: canonical `group_a`/`group_b` become `A`/`B`,
   * legacy sequential ids `g1`/`g2` become `1`/`2`; anything else is shown as is.
   */
  groupLabel(id: string): string {
    const named = /^group_([a-z])$/.exec(id);
    if (named?.[1]) return named[1].toUpperCase();
    const numbered = /^g(\d+)$/.exec(id);
    if (numbered?.[1]) return numbered[1];
    return id;
  }

  label(): string {
    return this.text('save.label', {
      room: this.roomName(activeGroup(this.state)?.roomId),
      n: survivors(this.state),
      min: Math.floor(this.state.playTimeSec / 60),
    });
  }

  private saveContext(): SaveContext {
    return saveContextFor(this.content);
  }

  toast(text: string): void {
    this.toastText = text;
    this.toastUntil = Date.now() + 2400;
    this.refresh();
  }

  /** Clears an expired toast and notifies visible screens (modal screens also redraw). */
  expireToast(): void {
    if (!this.toastText || Date.now() <= this.toastUntil) return;
    this.toastText = '';
    this.refresh();
  }

  private touchConfirm(): void {
    if (this.mode === 'dialog') {
      this.advance();
      return;
    }
    if (this.mode === 'qte') {
      this.qteKey?.(this.qteSpec?.keys[0] ?? 'Space');
      return;
    }
    if (this.mode === 'doc') {
      this.docKey?.('Enter');
      return;
    }
    if (this.mode === 'battle') {
      this.battleKey?.('Enter');
      return;
    }
    if (this.mode === 'explore') {
      void this.interact();
      return;
    }
    this.menuKey?.('Enter');
  }

  private async occupy(fn: () => Promise<void>): Promise<void> {
    this.busyDepth += 1;
    try {
      await fn();
    } finally {
      this.busyDepth -= 1;
    }
  }

  private async enterCurrent(depth = 0): Promise<void> {
    const group = activeGroup(this.state);
    if (!group) return;
    this.bus.emit('explore:room', { roomId: group.roomId });
    const room = this.content.rooms.find((entry) => entry.id === group.roomId);
    if (room?.onEnter) await this.runEventId(room.onEnter, depth);
  }

  private async runEventId(id: string, depth = 0): Promise<void> {
    const group = activeGroup(this.state);
    if (!group || this.ended) return;
    const beforeGroupId = group.id;
    const beforeRoom = group.roomId;
    const next = await runEvent(
      this.state,
      eventById(this.content, id),
      {
        groupId: group.id,
        content: this.content,
        rng: Rng.fromState(this.state.rngState),
        god: this.god,
        signatureOf: (heroId) => signatureOf(this.content, heroId),
        hooks: this.partyHooks(),
      },
      this.io(),
    );
    this.adopt(next);
    if (this.ended || this.mode === 'prototypeEnd' || this.mode === 'ending' || depth >= 16) return;
    const after = activeGroup(this.state);
    // `teleport` starts the target room's onEnter event after the current event ends.
    if (after && after.id === beforeGroupId && after.roomId !== beforeRoom) {
      await this.enterCurrent(depth + 1);
    }
  }

  private io(): EventIO {
    return {
      say: (speaker, textKey, opts) => this.say(speaker, textKey, opts),
      qte: (spec) => this.qte(spec),
      openNote: (id) => this.showDoc({ kind: 'note', id, revealed: false }),
      openFresco: (id, revealed) => this.showDoc({ kind: 'fresco', id, revealed }),
      startBattle: (state, encounterId) => this.playBattle(state, encounterId),
      autosave: async (state) => {
        this.adopt(state);
        this.writeAuto(this.text('save.autosave'));
      },
      ending: async (state) => {
        this.adopt(state);
        this.goEnding();
      },
      prototypeEnd: (state) => {
        this.adopt(state);
        if (this.state.heroes.some((hero) => hero.alive)) this.writeAuto(this.text('save.autosave'));
        this.mode = 'prototypeEnd';
        this.refresh();
        showPrototypeEnd(this.game);
      },
      openMap: () => this.openScreen('map'),
      openSave: () => this.openScreen('save'),
      playCassette: () => {
        this.audio.play('sfx_cassette');
      },
      fx: (spec) => {
        if (spec.kind === 'flash') this.audio.play('sfx_camera');
        this.bus.emit('fx', spec);
      },
      longAction: (spec) => this.runLongAction(spec),
      sync: (state) => this.adopt(state),
    };
  }

  private runLongAction(spec: LongActionSpec): Promise<LongActionOutcome> {
    const durationMs = Math.max(0, spec.durationMs);
    const startedAt = Date.now();
    this.mode = 'longAction';
    this.longAction = {
      spec,
      startedAt,
      durationMs,
      remainingMs: durationMs,
      interruptOnEncounter: spec.interruptOnEncounter === true,
    };
    this.audio.play('sfx_ui_confirm');
    this.recomputeHint();
    this.refresh();
    this.bus.emit('longAction:start', { id: spec.id, durationMs, labelKey: spec.labelKey });
    if (this.autoplay) {
      this.longAction = null;
      this.mode = 'explore';
      this.markHintSeen('ui_tut_longaction');
      this.recomputeHint();
      this.refresh();
      return Promise.resolve('done');
    }
    return new Promise<LongActionOutcome>((resolve) => {
      let last = startedAt;
      let accumulator = 0;
      let finished = false;
      let timer: ReturnType<typeof setInterval> | null = null;
      const finish = (outcome: LongActionOutcome) => {
        if (finished) return;
        finished = true;
        if (timer !== null) clearInterval(timer);
        this.longAction = null;
        this.longActionCancel = null;
        if (this.mode === 'longAction') this.mode = 'explore';
        this.markHintSeen('ui_tut_longaction');
        this.bus.emit('longAction:end', { id: spec.id });
        this.recomputeHint();
        this.refresh();
        resolve(outcome);
      };
      this.longActionCancel = () => finish('cancelled');
      timer = setInterval(() => {
        if (finished) return;
        const now = Date.now();
        const elapsed = Math.max(0, now - last);
        last = now;
        const spent = Math.max(0, now - startedAt);
        if (this.longAction) this.longAction.remainingMs = Math.max(0, durationMs - spent);
        if (spec.interruptOnEncounter === true) {
          const group = activeGroup(this.state);
          const room = group ? this.content.rooms.find((entry) => entry.id === group.roomId) : undefined;
          const rng = Rng.fromState(this.state.rngState);
          const rolled = virtualSteps(
            this.state,
            room?.encounter,
            this.content.encounters,
            rng,
            room?.id,
            elapsed,
            accumulator,
          );
          accumulator = rolled.accumulatorMs;
          this.adopt(rolled.state);
          if (rolled.monsters) {
            const monsters = rolled.monsters;
            finish('interrupted');
            setTimeout(() => {
              void this.occupy(async () => {
                const fought = await this.playBattle(this.state, this.encounterIdFor(monsters));
                this.adopt(fought.state);
              });
            }, 0);
            return;
          }
        }
        if (spent >= durationMs) {
          finish('done');
          return;
        }
        this.refresh();
      }, 100);
    });
  }

  private say(speaker: string, textKey: string, opts?: SayOptions): Promise<void> {
    const activeHeroId = leaderId(this.state) ?? undefined;
    const voiceClip = voiceClipName(speaker, textKey, activeHeroId);
    this.audio.play('sfx_ui_move');
    // Hybrid voice (#139): play the clip when present; a missing file is a no-op.
    this.audio.playVoice?.(voiceClip);
    this.line = {
      speaker: this.speakerName(speaker),
      text: this.text(textKey),
      portraitId: this.speakerHeroId(speaker),
      voiceKind: voiceSpeakerKind(speaker),
      voiceClip,
    };
    this.lineStartedAt = Date.now();
    this.mode = 'dialog';
    this.refresh();
    this.clearSayTimer();
    this.saySkippable = opts?.skippable !== false;
    return new Promise((resolve) => {
      this.sayResolve = resolve;
      if (opts?.autoMs !== undefined && opts.autoMs > 0) {
        this.sayTimer = setTimeout(() => {
          this.sayTimer = null;
          this.advance();
        }, opts.autoMs);
      }
      if (this.autoplay) setTimeout(() => this.finishSay(), 30);
    });
  }

  private speakerHeroId(speaker: string): string | undefined {
    if (speaker === VOICE_ACTIVE) return leaderId(this.state) ?? undefined;
    if (this.content.heroes.some((entry) => entry.id === speaker)) return speaker;
    return undefined;
  }

  private speakerName(speaker: string): string {
    if (speaker === VOICE_NARRATOR) return '';
    if (speaker === VOICE_ACTIVE) {
      const id = leaderId(this.state);
      return id ? this.heroName(id) : '';
    }
    if (speaker.startsWith(VOICE_MONSTER_PREFIX)) {
      const id = speaker.slice(VOICE_MONSTER_PREFIX.length);
      const monster = this.content.monsters.find((entry) => entry.id === id);
      return monster ? this.text(monster.nameKey) : id;
    }
    if (speaker.startsWith(VOICE_NPC_PREFIX)) {
      const key = speaker.slice(VOICE_NPC_PREFIX.length);
      for (const candidate of [`npc.${key}.name`, `npc.${key}`, key]) {
        const translated = this.text(candidate);
        if (translated !== candidate) return translated;
      }
      return key;
    }
    return this.heroName(speaker);
  }

  private qte(spec: QteSpec): Promise<boolean> {
    // 03 §4.11/§8.1: the +50% accessibility setting stretches the reaction window only.
    this.qteSpec = { ...spec, windowMs: qteWindowMs(spec.windowMs, this.settings) };
    this.mode = 'qte';
    if (spec.id === QTE_GLASS_ID) this.audio.play('sfx_glass');
    else if (spec.id === QTE_BEAM_ID) this.audio.play('sfx_beam');
    else this.audio.play('sfx_ui_confirm');
    this.recomputeHint();
    this.refresh();
    if (this.game.scene.isActive('QTE')) this.game.scene.stop('QTE');
    this.game.scene.start('QTE');
    this.game.scene.bringToTop('QTE');
    return new Promise((resolve) => {
      this.qteResolve = resolve;
      if (this.autoplay) setTimeout(() => this.completeQte(true), 120);
    });
  }

  private showDoc(doc: DocRequest): Promise<void> {
    const firstRead = doc.firstRead ?? this.state.flags[`read_${doc.id}`] !== true;
    this.doc = { ...doc, firstRead };
    this.mode = 'doc';
    this.recomputeHint();
    this.refresh();
    if (this.game.scene.isActive('Document')) this.game.scene.stop('Document');
    this.game.scene.start('Document');
    this.game.scene.bringToTop('Document');
    return new Promise((resolve) => {
      this.docResolve = resolve;
      if (this.autoplay) setTimeout(() => this.completeDoc(), 80);
    });
  }

  /** Maps the expanded monster list from the encounter roll to an encounter id. */
  private encounterIdFor(monsters: string[]): string {
    const signature = monsters.join('+');
    const found = this.content.encounters.find((entry) => expandEncounter(entry).join('+') === signature);
    if (!found) throw new Error(`encounter:${signature}`);
    return found.id;
  }

  /** Finds an encounter that contains the requested monster (debug battle). */
  private encounterIdForMonster(monsterId: string): string | null {
    const found = this.content.encounters.find((entry) => expandEncounter(entry).includes(monsterId));
    if (found) return found.id;
    return this.content.encounters[0]?.id ?? null;
  }

  private async playBattle(
    state: GameState,
    encounterId: string,
  ): Promise<{ outcome: BattleResult['outcome']; state: GameState }> {
    const config = buildBattle(state, this.content, encounterId);
    config.god = this.god;
    this.battleConfig = config;
    this.mode = 'battle';
    this.audio.loopPlay('battle');
    if (config.enemies.some((enemy) => enemy.fog === true)) this.audio.play('sfx_fog');
    if (config.enemies.some((enemy) => enemy.summon !== undefined)) this.audio.play('sfx_summon');
    this.hintEvent = encounterId === 'enc_butler' ? 'boss_intro' : 'battle_command';
    this.recomputeHint();
    this.refresh();
    if (this.game.scene.isActive('Explore')) this.game.scene.pause('Explore');
    const result = await new Promise<BattleResult>((resolve) => {
      this.battleResolve = resolve;
      if (this.game.scene.isActive('Battle')) this.game.scene.stop('Battle');
      this.game.scene.start('Battle');
      this.game.scene.bringToTop('Battle');
    });
    if (this.game.scene.isActive('Battle')) this.game.scene.stop('Battle');
    if (this.game.scene.isPaused('Explore')) this.game.scene.resume('Explore');
    if (this.mode === 'battle') this.mode = 'explore';
    this.syncAmbience(activeGroup(this.state)?.roomId ?? this.content.manifest.startRoom);
    if (encounterId === 'enc_tutorial_shadow' && result.outcome === 'victory') {
      this.hintEvent = 'tutorial_battle_won';
    }
    this.recomputeHint();
    this.refresh();
    const outcome = result.outcome;
    if (outcome === 'groupWipe' && state.groups.length > 1) this.toast(this.text('battle.wipe'));
    return {
      outcome,
      state: applyBattleResult(state, result, this.content, {
        hooks: this.partyHooks(),
        roomId: activeGroup(state)?.roomId,
      }),
    };
  }

  private partyHooks(): PartyHooks {
    return {
      onGroupWipe: (info) => {
        this.pendingWipe = info;
      },
      onBecomeActive: (info) => {
        this.pendingActive = info;
      },
    };
  }

  private async reenterActiveRoom(): Promise<void> {
    if (this.ended) return;
    const group = activeGroup(this.state);
    if (!group) return;
    const room = this.content.rooms.find((entry) => entry.id === group.roomId);
    if (!room?.onEnter) return;
    await this.occupy(async () => {
      await this.runEventId(room.onEnter as string);
    });
  }

  private adopt(next: GameState): void {
    const before = new Set(this.state.heroes.filter((hero) => hero.alive).map((hero) => hero.id));
    const beforeRoom = activeGroup(this.state)?.roomId;
    const beforeTruth = this.state.counters.truth_count ?? 0;
    const beforeSealed = this.state.flags.front_door_sealed === true;
    const beforeDeaths = new Set((this.state.deaths ?? []).map(deathKey));
    this.state = syncCollapseTimers(next);
    const newDeaths = (next.deaths ?? []).filter((record) => !beforeDeaths.has(deathKey(record)));
    const died = next.heroes.some((hero) => before.has(hero.id) && !hero.alive);
    const gainedTruth = (next.counters.truth_count ?? 0) > beforeTruth;
    const wipe = this.pendingWipe;
    this.pendingWipe = null;
    if (died) {
      try {
        writeAutosave(localStorage, this.state, this.label(), this.saveContext());
      } catch {
        /* ignore quota */
      }
    }
    if (died) this.audio.play('sfx_death');
    else if (gainedTruth) this.audio.play('sfx_truth');
    if (wipe) this.toast(this.text('party.wiped', { id: this.groupLabel(wipe.groupId) }));
    else if (died) this.toast(this.text('save.death'));
    else if (gainedTruth) this.toast(this.text('ui.truth_toast'));
    const activated = this.pendingActive;
    this.pendingActive = null;
    const afterRoom = activeGroup(this.state)?.roomId;
    if (afterRoom && afterRoom !== beforeRoom) this.bus.emit('explore:room', { roomId: afterRoom });
    this.bus.emit('state:changed', undefined);
    for (const record of newDeaths) this.bus.emit('death', record);
    if (!beforeSealed && this.state.flags.front_door_sealed === true) this.hintEvent = 'house_entered';
    this.recomputeHint();
    this.refresh();
    if (!this.ended && this.state.groups.length === 0) this.goEnding();
    if (activated && !this.ended) {
      queueMicrotask(() => {
        if (!this.ended) void this.reenterActiveRoom();
      });
    }
  }

  private goEnding(): void {
    if (this.ended) return;
    if (isFinalChoiceAvailable(this.state) && this.state.finalChoice === null) {
      this.openFinalChoice();
      return;
    }
    this.ended = true;
    this.mode = 'ending';
    this.endingId = resolveEnding(this.content.endings, this.state).id;
    this.audio.stop();
    this.recomputeHint();
    this.refresh();
    this.bus.emit('ending', { id: this.endingId });
    showEnding(this.game);
  }

  private writeAuto(toastKey: string): void {
    try {
      writeAutosave(localStorage, this.state, this.label(), this.saveContext());
      this.toast(toastKey);
    } catch {
      /* ignore quota */
    }
  }

  private refresh(): void {
    this.bus.emit('ui:refresh', undefined);
    if (typeof document !== 'undefined') document.body.dataset.mode = this.mode;
  }
}
