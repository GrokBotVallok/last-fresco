import Phaser from 'phaser';
import { BattleEngine } from '../battle/BattleEngine';
import type { BattleItem, Command, EngineStatus } from '../battle/types';
import { revealedWeaknesses, type WeaknessKind } from '../battle/weakness';
import { battleHudModel } from '../ui/battleHud';
import { DEATH_ANIMATION } from '../core/deathConfig';
import { audioOf, sessionOf } from '../ui/registry';
import { heroPortraitFrame } from '../ui/portraits';
import { effectiveShake, fxPlan } from '../ui/settings';
import { hintById } from '../ui/tutorial';
import {
  BATTLE_ALPHA,
  BATTLE_COLORS,
  BATTLE_FONTS,
  BATTLE_LAYOUT as L,
  BATTLE_RULES,
  BATTLE_TIMING,
  BOSS_DISPLAY_SIZE,
  ENEMY_DISPLAY_SIZE,
} from '../ui/battleLayout';
import { DANGER, GOLD, GOOD, INK, MUTED, SCREEN_H, SCREEN_W, TEAL } from '../ui/theme';
import { HoverCursor, hoverMarker, paintHoverChrome } from '../ui/hover';
import { DrawList, bar, isConfirmOrInteract, menuDir, panel } from '../ui/widgets';

const COMMANDS = ['ui.attack', 'ui.item', 'ui.pray', 'ui.flee'] as const;

/** `ru.json` labels for the thermal_lamp weakness highlight (02 §1.3). */
const WEAKNESS_LABEL_KEYS: Record<WeaknessKind, string> = {
  kit: 'battle.weakness.kit',
  flash: 'battle.weakness.flash',
  pray: 'battle.weakness.pray',
};

export class BattleScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private engine!: BattleEngine;
  private waiting = false;
  private done = false;
  private autoToken = 0;
  private phase: 'command' | 'target' | 'item' | 'ally' = 'command';
  private targetMode: 'attack' | 'pray' | 'item' = 'attack';
  private targetItemId = '';
  private cmd = 0;
  private target = 0;
  private item = 0;
  private ally = 0;
  private acted = false;
  private signaledAfterFirst = false;
  private signaledBossRound2 = false;
  private signaledBossSeams = false;
  /** Fallen hero portrait animation frame (0..DEATH_ANIMATION.frames-1). */
  private fallenFrames = new Map<string, number>();
  /** Heroes observed alive in this battle; distinguishes a battle death from a pre-dead card. */
  private seenLiving = new Set<string>();
  /** Last hero who was choosing a command; keeps the thermal_lamp highlight during animations. */
  private activeHeroId = '';
  private hover = new HoverCursor();

  constructor() {
    super('Battle');
  }

  create(): void {
    // Phaser keeps the scene instance, so fields set during the previous battle survive.
    this.autoToken += 1;
    this.done = false;
    this.waiting = false;
    this.phase = 'command';
    this.targetMode = 'attack';
    this.targetItemId = '';
    this.cmd = 0;
    this.target = 0;
    this.item = 0;
    this.ally = 0;
    this.acted = false;
    this.signaledAfterFirst = false;
    this.signaledBossRound2 = false;
    this.signaledBossSeams = false;
    this.fallenFrames.clear();
    this.seenLiving.clear();
    this.activeHeroId = '';
    this.hover.reset();
    this.cameras.main.setBackgroundColor(BATTLE_COLORS.backdropCss);
    const session = sessionOf(this);
    const config = session.battleConfig;
    if (!config) {
      this.scene.stop();
      return;
    }
    this.engine = new BattleEngine(config);
    session.battleKey = (code) => this.onKey(code);
    this.events.once('shutdown', () => {
      this.autoToken += 1;
      session.battleKey = null;
      this.fallenFrames.clear();
      this.seenLiving.clear();
      this.hover.reset();
      this.draw.clear();
    });
    this.present();
  }

  private onKey(code: string): void {
    if (!this.scene.isActive()) return;
    if (this.done) {
      if (isConfirmOrInteract(code) || code === 'Escape') sessionOf(this).resolveBattle(this.engine.result());
      return;
    }
    if (this.waiting) return;
    const status = this.engine.status();
    if (status.kind !== 'input') return;
    if (code === 'Escape' || code === 'KeyX') {
      if (this.phase !== 'command') {
        this.phase = 'command';
        this.present();
      } else {
        sessionOf(this).openBattlePause();
      }
      return;
    }
    const dir = menuDir(code);
    if (this.phase === 'command') this.commandKey(status.heroId, dir, code);
    else if (this.phase === 'target') this.targetKey(dir, code);
    else if (this.phase === 'item') this.itemKey(status.heroId, dir, code);
    else this.allyKey(status.heroId, dir, code);
  }

  /** The Flee command is hidden completely when the encounter forbids fleeing or a boss is present. */
  private commands(): readonly string[] {
    const config = sessionOf(this).battleConfig;
    const fleeHidden = config?.noFlee === true || config?.enemies.some((enemy) => enemy.boss === true) === true;
    return fleeHidden ? COMMANDS.filter((key) => key !== 'ui.flee') : COMMANDS;
  }

  private beginEnemyTarget(mode: 'attack' | 'pray' | 'item', itemId = ''): void {
    const living = this.livingEnemyIndexes();
    if (living.length <= 1) {
      const targetIndex = living[0] ?? 0;
      if (mode === 'attack') this.submit({ type: 'attack', targetIndex });
      else if (mode === 'pray') this.submit({ type: 'pray', targetIndex });
      else this.submit({ type: 'item', itemId, targetIndex });
      return;
    }
    this.targetMode = mode;
    this.targetItemId = itemId;
    this.target = living[0] ?? 0;
    this.phase = 'target';
  }

  private commandKey(heroId: string, dir: ReturnType<typeof menuDir>, code: string): void {
    const commands = this.commands();
    if (dir === 'up') this.cmd = (this.cmd + commands.length - 1) % commands.length;
    else if (dir === 'down') this.cmd = (this.cmd + 1) % commands.length;
    else if (isConfirmOrInteract(code)) {
      const hero = this.engine.combatant(heroId);
      const command = commands[Math.min(this.cmd, commands.length - 1)];
      if (command === 'ui.attack') {
        this.beginEnemyTarget('attack');
      } else if (command === 'ui.item') {
        if (hero.items.length === 0) return;
        this.item = 0;
        this.phase = 'item';
      } else if (command === 'ui.pray') {
        this.beginEnemyTarget('pray');
      } else if (command === 'ui.flee') {
        sessionOf(this).signalHint('flee_selected');
        this.submit({ type: 'flee' });
      }
    }
    this.present();
  }

  private targetKey(dir: ReturnType<typeof menuDir>, code: string): void {
    const living = this.livingEnemyIndexes();
    const at = Math.max(0, living.indexOf(this.target));
    if (dir === 'left' || dir === 'up') this.target = living[(at - 1 + living.length) % living.length] ?? 0;
    else if (dir === 'right' || dir === 'down') this.target = living[(at + 1) % living.length] ?? 0;
    else if (isConfirmOrInteract(code)) {
      if (this.targetMode === 'attack') this.submit({ type: 'attack', targetIndex: this.target });
      else if (this.targetMode === 'pray') this.submit({ type: 'pray', targetIndex: this.target });
      else this.submit({ type: 'item', itemId: this.targetItemId, targetIndex: this.target });
    } else return;
    this.present();
  }

  private itemKey(heroId: string, dir: ReturnType<typeof menuDir>, code: string): void {
    const items = this.engine.combatant(heroId).items;
    if (items.length === 0) {
      this.phase = 'command';
      this.present();
      return;
    }
    if (dir === 'up') this.item = (this.item + items.length - 1) % items.length;
    else if (dir === 'down') this.item = (this.item + 1) % items.length;
    else if (isConfirmOrInteract(code)) {
      const chosen = items[this.item];
      if (!chosen) return;
      if (chosen.kind === 'none') {
        audioOf(this).play('sfx_ui_deny');
        this.present();
        return;
      }
      if (chosen.kind === 'heal') {
        this.ally = 0;
        this.phase = 'ally';
      } else if (chosen.kind === 'flash' || chosen.kind === 'lockDown') {
        this.beginEnemyTarget('item', chosen.id);
      } else {
        const living = this.livingEnemyIndexes();
        this.submit({ type: 'item', itemId: chosen.id, targetIndex: living[0] ?? 0 });
      }
    } else return;
    this.present();
  }

  private allyKey(heroId: string, dir: ReturnType<typeof menuDir>, code: string): void {
    const heroes = this.engine.status().kind === 'input' ? this.livingHeroes() : [];
    if (dir === 'up') this.ally = (this.ally + heroes.length - 1) % Math.max(1, heroes.length);
    else if (dir === 'down') this.ally = (this.ally + 1) % Math.max(1, heroes.length);
    else if (isConfirmOrInteract(code)) {
      const items = this.engine.combatant(heroId).items;
      const chosen = items[this.item];
      const target = heroes[this.ally];
      if (chosen && target) this.submit({ type: 'item', itemId: chosen.id, targetIndex: this.engine.heroIndex(target) });
    } else return;
    this.present();
  }

  private livingEnemyIndexes(): number[] {
    return this.engine
      .enemyList()
      .map((enemy, index) => (enemy.alive ? index : -1))
      .filter((index) => index >= 0);
  }

  private livingHeroes(): string[] {
    const config = sessionOf(this).battleConfig;
    if (!config) return [];
    return config.heroes.filter((hero) => this.engine.combatant(hero.id).alive).map((hero) => hero.id);
  }

  private submit(command: Command): void {
    this.engine.submit(command);
    this.acted = true;
    this.phase = 'command';
    this.cmd = 0;
    const session = sessionOf(this);
    session.markHintSeen('ui_tut_battle_basic');
    session.markHintSeen('ui_tut_boss_intro');
  }

  private present(): void {
    const status = this.engine.status();
    const session = sessionOf(this);
    const config = session.battleConfig;
    const isBoss = config?.enemies.some((enemy) => enemy.boss === true) === true;
    if (isBoss && status.kind === 'input' && this.engine.round >= 2 && !this.signaledBossRound2) {
      this.signaledBossRound2 = true;
      session.signalHint('boss_round2');
    }
    const hudNow = battleHudModel(this.engine, { roomId: config?.roomId });
    if (hudNow.fogActive) session.signalHint('battle_fog');
    if (hudNow.layersBlocked) session.signalHint('battle_layers');
    if (isBoss && !this.signaledBossSeams) {
      const seamsOpen = config?.enemies.some((enemy) => {
        const combatant = this.engine.combatant(enemy.id);
        return combatant.boss && combatant.seamsUntilRound > 0;
      });
      if (seamsOpen) {
        this.signaledBossSeams = true;
        session.signalHint('boss_seams_open');
      }
    }
    if (
      status.kind === 'input' &&
      this.acted &&
      !this.signaledAfterFirst &&
      (config?.tutorial === true || config?.encounterId === 'enc_tutorial_shadow')
    ) {
      this.signaledAfterFirst = true;
      session.signalHint('battle_after_first');
    }
    this.render(status);
    if (status.kind === 'anim' && !this.waiting) {
      this.waiting = true;
      const sfx = status.anim.sfx === 'hit' ? 'sfx_hit' : status.anim.sfx === 'heal' ? 'sfx_heal' : 'sfx_ui_confirm';
      audioOf(this).play(sfx);
      if (status.anim.sfx === 'hit') {
        if (effectiveShake(session.settings) && typeof this.cameras.main.shake === 'function') {
          this.cameras.main.shake(BATTLE_TIMING.shakeMs, BATTLE_TIMING.shakeIntensity);
        }
        const plan = fxPlan('flash', BATTLE_TIMING.flashMs, session.settings);
        if (typeof this.add.rectangle === 'function') {
          const flash = this.add.rectangle(SCREEN_W / 2, SCREEN_H / 2, SCREEN_W, SCREEN_H, plan.color, plan.alpha);
          flash.setDepth(BATTLE_TIMING.flashDepth);
          this.time.delayedCall(plan.durationMs, () => flash.destroy());
        }
      }
      const generation = this.autoToken;
      const ack = () => {
        if (generation !== this.autoToken) return;
        this.waiting = false;
        if (!this.scene.isActive()) return;
        this.engine.ack();
        this.present();
      };
      if (session.autoplay) window.setTimeout(ack, BATTLE_TIMING.autoAckMs);
      else this.time.delayedCall(BATTLE_TIMING.animAckMs, ack);
      return;
    }
    if (!session.autoplay) return;
    if (status.kind === 'over') {
      window.setTimeout(() => {
        if (this.scene.isActive() && this.engine.status().kind === 'over') session.resolveBattle(this.engine.result());
      }, BATTLE_TIMING.overResolveMs);
      return;
    }
    if (status.kind !== 'input') return;
    const token = ++this.autoToken;
    window.setTimeout(() => {
      if (token !== this.autoToken || !this.scene.isActive() || this.waiting) return;
      this.autoAct();
    }, BATTLE_TIMING.autoActMs);
  }

  private autoAct(): void {
    const status = this.engine.status();
    if (status.kind !== 'input') return;
    const hero = this.engine.combatant(status.heroId);
    const kit = hero.items.find((item) => item.kind === 'heal');
    const foes = this.livingEnemyIndexes();
    let command: Command = { type: 'attack', targetIndex: foes[0] ?? 0 };
    if (kit && hero.hp <= hero.maxHp * BATTLE_RULES.autoHealRatio) {
      command = { type: 'item', itemId: kit.id, targetIndex: this.engine.heroIndex(hero.id) };
    } else if (hero.prayer > 0 && hero.hp <= hero.maxHp * BATTLE_RULES.autoPrayRatio) {
      command = { type: 'pray', targetIndex: foes[0] ?? 0 };
    }
    this.submit(command);
    this.present();
  }

  private nameOf(id: string): string {
    const session = sessionOf(this);
    try {
      return session.text(this.engine.combatant(id).nameKey);
    } catch {
      return id;
    }
  }

  private targetEnemyIndex(): number {
    const living = this.livingEnemyIndexes();
    if (this.phase === 'target' && living.includes(this.target)) return this.target;
    return living[0] ?? 0;
  }

  private statusLabels(actorId: string): string[] {
    const labels: string[] = [];
    const actor = this.engine.combatant(actorId);
    const session = sessionOf(this);
    if (actor.stunned) labels.push(session.text('battle.status.stunned'));
    if (actor.lockDown) labels.push(session.text('battle.status.lockDown', { n: actor.lockDown.amount, round: actor.lockDown.untilRound }));
    if (actor.dazed) labels.push(session.text('battle.status.dazed'));
    if (actor.boss && actor.seamsUntilRound > 0) labels.push(session.text('battle.status.seams_open'));
    return labels;
  }

  /**
   * Passive thermal_lamp highlight (02 §1.3, §5.4): labels for the weaknesses the
   * acting hero can exploit against the target. Empty without the lamp passive.
   */
  private weaknessLabels(heroId: string, enemyId: string): string[] {
    if (!heroId) return [];
    const hero = this.engine.combatant(heroId);
    const target = this.engine.combatant(enemyId);
    const session = sessionOf(this);
    return revealedWeaknesses(hero.items, target).map((weakness) =>
      session.text(WEAKNESS_LABEL_KEYS[weakness.kind]),
    );
  }

  private render(status: EngineStatus): void {
    this.draw.clear();
    const session = sessionOf(this);
    const config = session.battleConfig;
    if (!config) return;
    const g = this.draw.gfx();
    g.fillStyle(BATTLE_COLORS.backdrop, BATTLE_ALPHA.opaque);
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);

    // Turn order strip (heroes before enemies on equal SPD).
    const hud = battleHudModel(this.engine, {
      roomId: config.roomId,
      actorId: status.kind === 'input' ? status.heroId : this.activeHeroId,
    });
    const order = [
      ...config.heroes.map((hero) => ({ id: hero.id, hero: true, spd: this.engine.combatant(hero.id).spd })),
      ...hud.enemies.map((enemy) => ({ id: enemy.id, hero: false, spd: this.engine.combatant(enemy.id).spd })),
    ].sort((a, b) => (b.spd - a.spd) || (Number(b.hero) - Number(a.hero)));
    const strip = L.turnStrip;
    panel(g, strip.x, strip.y, strip.width, strip.height, BATTLE_COLORS.strip, BATTLE_ALPHA.strip);
    const activeId = status.kind === 'input' ? status.heroId : this.activeHeroId;
    if (status.kind === 'input') this.activeHeroId = status.heroId;
    order.forEach((entry, index) => {
      const live = this.engine.combatant(entry.id);
      const current = entry.id === activeId;
      this.draw.text(strip.textX + index * strip.stepX, strip.textY, this.nameOf(entry.id), {
        size: BATTLE_FONTS.small,
        color: !live.alive ? MUTED : current ? GOLD : INK,
        width: strip.textWidth,
      });
    });

    // Target plate.
    const plate = L.targetPlate;
    const enemyIndex = this.targetEnemyIndex();
    const enemy = hud.enemies[enemyIndex];
    panel(g, plate.x, plate.y, plate.width, plate.height, BATTLE_COLORS.plate, BATTLE_ALPHA.plate);
    if (hud.fogActive) {
      const fogAlpha = session.settings.reduceFlashes ? BATTLE_ALPHA.fogWashReduced : BATTLE_ALPHA.fogWash;
      g.fillStyle(BATTLE_COLORS.fogWash, fogAlpha);
      g.fillRect(0, plate.y, SCREEN_W, L.enemy.groundY - plate.y);
    }
    const hudBits = [
      hud.fogLabelKey ? session.text(hud.fogLabelKey) : '',
      hud.phaseLabelKey && hud.phase !== null ? session.text(hud.phaseLabelKey, { n: hud.phase }) : '',
      hud.layersLabelKey ? session.text(hud.layersLabelKey) : '',
      hud.flashSpareHintKey && hud.flashSpareChancePercent !== null
        ? session.text(hud.flashSpareHintKey, { n: hud.flashSpareChancePercent })
        : '',
      hud.dictaphoneStudioHintKey ? session.text(hud.dictaphoneStudioHintKey) : '',
    ].filter((entry) => entry.length > 0);
    if (hudBits.length > 0) {
      this.draw.text(L.fullHud.x, L.fullHud.y, hudBits.join(' · '), {
        size: L.fullHud.size,
        color: hud.layersBlocked ? DANGER : GOLD,
        width: L.fullHud.width,
      });
    }
    if (enemy) {
      const live = this.engine.combatant(enemy.id);
      const label = this.draw.text(plate.textX, plate.textY, `${this.nameOf(enemy.id)}  ${live.hp}/${live.maxHp}`, {
        size: BATTLE_FONTS.small,
        color: live.alive ? INK : MUTED,
      });
      const statusList = this.statusLabels(enemy.id);
      const statusCount = statusList.length;
      const weaknessList = this.weaknessLabels(activeId, enemy.id);
      if (weaknessList.length > 0) {
        statusList.push(`${session.text('battle.weakness.revealed')} ${weaknessList.join(' · ')}`);
      }
      const statuses = statusList.join(' · ');
      if (statuses) {
        this.draw.text(label.x + label.width + plate.statusGap, plate.textY, statuses, {
          size: BATTLE_FONTS.small,
          color: weaknessList.length > 0 && statusCount === 0 ? TEAL : GOLD,
          width: plate.statusWidth,
        });
      }
    }

    // Enemies.
    const enemyLayout = L.enemy;
    hud.enemies.forEach((entry, index) => {
      const live = this.engine.combatant(entry.id);
      const x = enemyLayout.centerX + (index - (hud.enemies.length - 1) / 2) * enemyLayout.spacing;
      const size = live.boss ? BOSS_DISPLAY_SIZE : ENEMY_DISPLAY_SIZE;
      if (this.phase === 'target' && index === this.target) {
        g.lineStyle(enemyLayout.targetFrameLine, BATTLE_COLORS.target, BATTLE_ALPHA.targetLine);
        const pad = enemyLayout.targetFramePad;
        g.strokeRect(
          x - size / 2 - pad,
          enemyLayout.groundY - size - pad,
          size + pad * 2,
          size + pad * 2,
        );
      }
      if (this.textures.exists(entry.defId)) {
        const sprite = this.draw.image(x, enemyLayout.groundY, entry.defId);
        sprite.setOrigin(0.5, 1);
        sprite.setDisplaySize(size, size);
        if (!live.alive) sprite.setAlpha(BATTLE_ALPHA.deadEnemy);
      }
      const enemyName = entry.summoned
        ? `${this.nameOf(entry.id)} · ${session.text('battle.status.summoned')}`
        : this.nameOf(entry.id);
      this.draw
        .text(x, enemyLayout.nameY, enemyName, {
          size: BATTLE_FONTS.small,
          color: live.alive ? INK : MUTED,
        })
        .setOrigin(0.5, 0);
      bar(
        g,
        x - enemyLayout.hpBarOffsetX,
        enemyLayout.hpBarY,
        enemyLayout.hpBarWidth,
        enemyLayout.hpBarHeight,
        live.maxHp === 0 ? 0 : live.hp / live.maxHp,
        BATTLE_COLORS.enemyHp,
      );
    });

    // Battle log.
    const log = L.log;
    panel(g, log.x, log.y, log.width, log.height, BATTLE_COLORS.log, BATTLE_ALPHA.log);
    this.recent().forEach((line, index) => {
      this.draw.text(log.textX, log.textY + index * log.lineStep, line, {
        size: BATTLE_FONTS.log,
        color: INK,
        width: log.textWidth,
      });
    });
    const hint = session.peekHint();
    if (hint && hintById(hint.id)?.modes.includes('battle')) {
      this.draw.text(log.textX, log.hintY, hint.text, {
        size: BATTLE_FONTS.small,
        color: GOLD,
        width: log.textWidth,
      });
      session.ackHint(hint.id);
    }
    if (status.kind === 'input') {
      this.draw.text(log.x, log.yourY, session.text('battle.your', { name: this.nameOf(status.heroId) }), {
        size: BATTLE_FONTS.small,
        color: GOLD,
      });
    }

    // Hero cards.
    const card = L.heroCard;
    config.heroes.forEach((hero, index) => {
      const live = this.engine.combatant(hero.id);
      const y = card.startY + index * card.stepY;
      const current = status.kind === 'input' && status.heroId === hero.id;
      const def = session.content.heroes.find((entry) => entry.id === hero.id);
      const portraitX = card.portraitX;
      const portraitY = y + card.portraitYOffset;
      const portrait = this.draw.image(
        portraitX,
        portraitY,
        'portraits',
        heroPortraitFrame(def?.spriteRow ?? 0, live.hp, live.maxHp, true),
      );
      portrait.setOrigin(0, 0);
      portrait.setDisplaySize(card.portraitSize, card.portraitSize);
      const fallenFrame = this.fallenFrameFor(hero.id, live.alive);
      if (fallenFrame !== null) {
        const progress = (fallenFrame + 1) / DEATH_ANIMATION.frames;
        const overlay = this.draw.gfx();
        overlay.fillStyle(BATTLE_COLORS.fallenOverlay, DEATH_ANIMATION.fallenOverlayAlpha * progress);
        overlay.fillRect(portraitX, portraitY, card.portraitSize, card.portraitSize);
        overlay.lineStyle(card.crack.lineWidth, BATTLE_COLORS.crack, progress);
        for (const segment of card.crack.segments) {
          overlay.lineBetween(
            portraitX + segment.x1 * card.portraitSize,
            portraitY + segment.y1 * card.portraitSize,
            portraitX + segment.x2 * card.portraitSize,
            portraitY + segment.y2 * card.portraitSize,
          );
        }
      }
      this.draw.text(card.nameX, y, this.nameOf(hero.id), {
        size: BATTLE_FONTS.small,
        color: current ? GOLD : live.alive ? INK : MUTED,
        width: card.nameWidth,
      });
      bar(
        g,
        card.hpBarX,
        y + card.hpBarOffsetY,
        card.hpBarWidth,
        card.hpBarHeight,
        live.maxHp === 0 ? 0 : live.hp / live.maxHp,
        live.alive ? BATTLE_COLORS.heroHp : BATTLE_COLORS.heroHpDead,
      );
      this.draw.text(card.hpTextX, y, `${live.hp}/${live.maxHp}`, {
        size: BATTLE_FONTS.small,
        color: live.hp > 0 ? GOOD : DANGER,
      });
      const heroStatuses = this.statusLabels(hero.id).join(' · ');
      if (heroStatuses) {
        this.draw.text(card.statusX, y, heroStatuses, {
          size: BATTLE_FONTS.small,
          color: GOLD,
          width: card.statusWidth,
        });
      }
    });

    if (status.kind === 'over') {
      this.done = true;
      const key =
        status.outcome === 'victory' ? 'battle.win' : status.outcome === 'fled' ? 'battle.escape' : 'battle.wipe';
      const over = L.over;
      panel(g, over.x, over.y, over.width, over.height, BATTLE_COLORS.over, BATTLE_ALPHA.over);
      this.draw.text(over.titleX, over.titleY, session.text(key), {
        size: BATTLE_FONTS.overTitle,
        color: GOLD,
        width: over.titleWidth,
      });
      this.draw.text(over.confirmX, over.confirmY, session.text('ui.confirm'), {
        size: BATTLE_FONTS.small,
        color: MUTED,
      });
      return;
    }
    if (status.kind !== 'input') return;

    // Command / item / ally panel.
    const menu = L.menu;
    panel(g, menu.x, menu.y, menu.width, menu.height, BATTLE_COLORS.menu, BATTLE_ALPHA.menu);
    if (this.phase === 'item' || this.phase === 'ally') {
      const items = this.engine.combatant(status.heroId).items;
      const list = this.phase === 'ally' ? this.livingHeroes() : items.map((entry) => entry.id);
      const selected = this.phase === 'ally' ? this.ally : this.item;
      const visible = menu.visibleItems;
      const start = Math.max(0, Math.min(selected - visible + 1, list.length - visible));
      const effectiveIds = new Set<string>();
      const menuEnemy = hud.enemies[this.targetEnemyIndex()];
      if (this.phase === 'item' && menuEnemy) {
        const target = this.engine.combatant(menuEnemy.id);
        for (const weakness of revealedWeaknesses(items, target)) {
          for (const id of weakness.itemIds) effectiveIds.add(id);
        }
      }
      list.slice(start, start + visible).forEach((id, offset) => {
        const index = start + offset;
        const isSelected = index === selected;
        const passive = this.phase === 'item' && this.isPassive(items[index]);
        const effective = this.phase === 'item' && effectiveIds.has(id);
        const label = this.phase === 'ally' ? this.nameOf(id) : session.itemName(id);
        const suffix = effective
          ? session.text('battle.weakness.effective')
          : passive
            ? session.text('ui.passive')
            : '';
        const y = menu.listStartY + offset * menu.listStepY;
        const hovered = this.hover.index === 100 + index;
        paintHoverChrome(g, menu.listZoneX, y, menu.listZoneWidth, menu.listZoneHeight, hovered);
        this.draw.text(menu.listTextX, y, `${hoverMarker(hovered, session.settings.contrastFocus)}${suffix ? `${label} · ${suffix}` : label}`, {
          size: BATTLE_FONTS.small,
          color: isSelected ? GOLD : effective ? TEAL : passive ? MUTED : INK,
          width: menu.listTextWidth,
        });
        this.draw.zone(
          menu.listZoneX,
          y,
          menu.listZoneWidth,
          menu.listZoneHeight,
          () => {
            if (this.phase === 'item') this.item = index;
            else this.ally = index;
            this.onKey('Enter');
          },
          this.hover.bind(100 + index, () => this.present()),
        );
      });
      return;
    }
    this.commands().forEach((key, index) => {
      const y = menu.commandStartY + index * menu.commandStepY;
      const selected = this.phase === 'command' && index === this.cmd;
      const hovered = this.hover.index === index;
      paintHoverChrome(g, menu.commandZoneX, y, menu.commandZoneWidth, menu.commandZoneHeight, hovered);
      this.draw.text(menu.listTextX, y, `${hoverMarker(hovered, session.settings.contrastFocus)}${session.text(key)}`, {
        size: BATTLE_FONTS.command,
        color: selected ? GOLD : INK,
      });
      if (selected && session.settings.contrastFocus) {
        g.lineStyle(menu.focusLine, BATTLE_COLORS.contrastFocus, BATTLE_ALPHA.contrastFocus);
        g.strokeRect(menu.focusX, y + menu.focusYOffset, menu.focusWidth, menu.focusHeight);
      }
      this.draw.zone(
        menu.commandZoneX,
        y,
        menu.commandZoneWidth,
        menu.commandZoneHeight,
        () => {
          this.phase = 'command';
          this.cmd = index;
          this.onKey('Enter');
        },
        this.hover.bind(index, () => this.present()),
      );
    });
  }

  /**
   * Fallen portrait frame: a hero who dies mid-battle plays the 6-frame death
   * tint/crack animation (90 ms per frame); a hero already fallen at entry shows
   * the final gray portrait with a crack immediately.
   */
  private fallenFrameFor(heroId: string, alive: boolean): number | null {
    if (alive) {
      this.seenLiving.add(heroId);
      return null;
    }
    const existing = this.fallenFrames.get(heroId);
    if (existing !== undefined) return existing;
    const last = DEATH_ANIMATION.frames - 1;
    const initial = this.seenLiving.has(heroId) ? 0 : last;
    this.fallenFrames.set(heroId, initial);
    if (initial < last) this.scheduleFallenFrame(heroId, initial);
    return initial;
  }

  private scheduleFallenFrame(heroId: string, frame: number): void {
    const generation = this.autoToken;
    this.time.delayedCall(DEATH_ANIMATION.frameMs, () => {
      if (generation !== this.autoToken || !this.scene.isActive()) return;
      const current = this.fallenFrames.get(heroId);
      if (current === undefined || current !== frame) return;
      const last = DEATH_ANIMATION.frames - 1;
      const next = Math.min(frame + 1, last);
      this.fallenFrames.set(heroId, next);
      this.render(this.engine.status());
      if (next < last) this.scheduleFallenFrame(heroId, next);
    });
  }

  private isPassive(item: BattleItem | undefined): boolean {
    return item?.kind === 'none' || item?.passive !== undefined;
  }

  private recent(): string[] {
    const session = sessionOf(this);
    const lines = this.engine.logTail(BATTLE_RULES.logTail).map((entry) =>
      session.text(entry.key, {
        actor: this.nameOf(entry.actorId),
        target: entry.targetId ? this.nameOf(entry.targetId) : '',
        n: entry.amount ?? 0,
      }),
    );
    return lines;
  }
}
