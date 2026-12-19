import Phaser from 'phaser';
import { BattleEngine } from '../battle/BattleEngine';
import type { BattleItem, Command, EngineStatus } from '../battle/types';
import { audioOf, sessionOf } from '../ui/registry';
import { effectiveShake, fxPlan } from '../ui/settings';
import { hintById } from '../ui/tutorial';
import { DANGER, GOLD, GOOD, INK, MUTED, SCREEN_H, SCREEN_W } from '../ui/theme';
import { DrawList, bar, isConfirm, menuDir, panel } from '../ui/widgets';

const COMMANDS = ['ui.attack', 'ui.item', 'ui.pray', 'ui.flee'] as const;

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
    this.cameras.main.setBackgroundColor('#0e1116');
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
      this.draw.clear();
    });
    this.present();
  }

  private onKey(code: string): void {
    if (!this.scene.isActive()) return;
    if (this.done) {
      if (isConfirm(code) || code === 'KeyE' || code === 'Escape') sessionOf(this).resolveBattle(this.engine.result());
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
    else if (isConfirm(code) || code === 'KeyE') {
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
    else if (isConfirm(code) || code === 'KeyE') {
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
    else if (isConfirm(code) || code === 'KeyE') {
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
    else if (isConfirm(code) || code === 'KeyE') {
      const items = this.engine.combatant(heroId).items;
      const chosen = items[this.item];
      const target = heroes[this.ally];
      if (chosen && target) this.submit({ type: 'item', itemId: chosen.id, targetIndex: this.engine.heroIndex(target) });
    } else return;
    this.present();
  }

  private livingEnemyIndexes(): number[] {
    const config = sessionOf(this).battleConfig;
    if (!config) return [0];
    return config.enemies
      .map((enemy, index) => (this.engine.combatant(enemy.id).alive ? index : -1))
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
          this.cameras.main.shake(80, 0.006);
        }
        const plan = fxPlan('flash', 60, session.settings);
        if (typeof this.add.rectangle === 'function') {
          const flash = this.add.rectangle(SCREEN_W / 2, SCREEN_H / 2, SCREEN_W, SCREEN_H, plan.color, plan.alpha);
          flash.setDepth(800);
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
      if (session.autoplay) window.setTimeout(ack, 30);
      else this.time.delayedCall(460, ack);
      return;
    }
    if (!session.autoplay) return;
    if (status.kind === 'over') {
      window.setTimeout(() => {
        if (this.scene.isActive() && this.engine.status().kind === 'over') session.resolveBattle(this.engine.result());
      }, 40);
      return;
    }
    if (status.kind !== 'input') return;
    const token = ++this.autoToken;
    window.setTimeout(() => {
      if (token !== this.autoToken || !this.scene.isActive() || this.waiting) return;
      this.autoAct();
    }, 20);
  }

  private autoAct(): void {
    const status = this.engine.status();
    if (status.kind !== 'input') return;
    const hero = this.engine.combatant(status.heroId);
    const kit = hero.items.find((item) => item.kind === 'heal');
    const foes = this.livingEnemyIndexes();
    let command: Command = { type: 'attack', targetIndex: foes[0] ?? 0 };
    if (kit && hero.hp <= hero.maxHp * 0.62) {
      command = { type: 'item', itemId: kit.id, targetIndex: this.engine.heroIndex(hero.id) };
    } else if (hero.prayer > 0 && hero.hp <= hero.maxHp * 0.85) {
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

  private render(status: EngineStatus): void {
    this.draw.clear();
    const session = sessionOf(this);
    const config = session.battleConfig;
    if (!config) return;
    const g = this.draw.gfx();
    g.fillStyle(0x0e1116, 1);
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);

    // Turn order strip (heroes before enemies on equal SPD).
    const order = [
      ...config.heroes.map((hero) => ({ id: hero.id, hero: true, spd: this.engine.combatant(hero.id).spd })),
      ...config.enemies.map((enemy) => ({ id: enemy.id, hero: false, spd: this.engine.combatant(enemy.id).spd })),
    ].sort((a, b) => (b.spd - a.spd) || (Number(b.hero) - Number(a.hero)));
    panel(g, 0, 0, SCREEN_W, 20, 0x1c232b, 0.9);
    const activeId = status.kind === 'input' ? status.heroId : '';
    order.forEach((entry, index) => {
      const live = this.engine.combatant(entry.id);
      const current = entry.id === activeId;
      this.draw.text(6 + index * 54, 5, this.nameOf(entry.id), {
        size: 8,
        color: !live.alive ? MUTED : current ? GOLD : INK,
        width: 52,
      });
    });

    // Target plate.
    const enemyIndex = this.targetEnemyIndex();
    const enemy = config.enemies[enemyIndex];
    panel(g, 0, 20, SCREEN_W, 20, 0x1c232b, 0.85);
    if (enemy) {
      const live = this.engine.combatant(enemy.id);
      const label = this.draw.text(8, 25, `${this.nameOf(enemy.id)}  ${live.hp}/${live.maxHp}`, {
        size: 8,
        color: live.alive ? INK : MUTED,
      });
      const statuses = this.statusLabels(enemy.id).join(' · ');
      if (statuses) {
        this.draw.text(label.x + label.width + 10, 25, statuses, { size: 8, color: GOLD, width: 240 });
      }
    }

    // Enemies.
    config.enemies.forEach((entry, index) => {
      const live = this.engine.combatant(entry.id);
      const x = SCREEN_W / 2 + (index - (config.enemies.length - 1) / 2) * 80;
      const size = live.boss ? 80 : 64;
      if (this.phase === 'target' && index === this.target) {
        g.lineStyle(1, 0xd9b36a, 1);
        g.strokeRect(x - size / 2 - 2, 122 - size - 2, size + 4, size + 4);
      }
      if (this.textures.exists(entry.defId)) {
        const sprite = this.draw.image(x, 122, entry.defId);
        sprite.setOrigin(0.5, 1);
        sprite.setDisplaySize(size, size);
        if (!live.alive) sprite.setAlpha(0.25);
      }
      this.draw.text(x, 126, this.nameOf(entry.id), { size: 8, color: live.alive ? INK : MUTED }).setOrigin(0.5, 0);
      bar(g, x - 22, 138, 44, 4, live.maxHp === 0 ? 0 : live.hp / live.maxHp, 0xd9433a);
    });

    // Battle log.
    panel(g, 8, 146, 286, 42, 0x0e1116, 0.94);
    this.recent().forEach((line, index) => {
      this.draw.text(14, 151 + index * 14, line, { size: 9, color: INK, width: 274 });
    });
    const hint = session.peekHint();
    if (hint && hintById(hint.id)?.modes.includes('battle')) {
      this.draw.text(14, 174, hint.text, { size: 8, color: GOLD, width: 274 });
      session.ackHint(hint.id);
    }
    if (status.kind === 'input') {
      this.draw.text(8, 192, session.text('battle.your', { name: this.nameOf(status.heroId) }), {
        size: 8,
        color: GOLD,
      });
    }

    // Hero cards.
    config.heroes.forEach((hero, index) => {
      const live = this.engine.combatant(hero.id);
      const y = 204 + index * 17;
      const current = status.kind === 'input' && status.heroId === hero.id;
      this.draw.text(8, y, this.nameOf(hero.id), { size: 8, color: current ? GOLD : live.alive ? INK : MUTED, width: 72 });
      bar(g, 84, y + 3, 60, 4, live.maxHp === 0 ? 0 : live.hp / live.maxHp, live.alive ? 0x9aa394 : 0x5a4038);
      this.draw.text(150, y, `${live.hp}/${live.maxHp}`, { size: 8, color: live.hp > 0 ? GOOD : DANGER });
      const heroStatuses = this.statusLabels(hero.id).join(' · ');
      if (heroStatuses) this.draw.text(200, y, heroStatuses, { size: 8, color: GOLD, width: 92 });
    });

    if (status.kind === 'over') {
      this.done = true;
      const key =
        status.outcome === 'victory' ? 'battle.win' : status.outcome === 'fled' ? 'battle.escape' : 'battle.wipe';
      panel(g, 140, 160, SCREEN_W - 280, 74, 0x1c232b, 0.98);
      this.draw.text(156, 172, session.text(key), { size: 12, color: GOLD, width: SCREEN_W - 312 });
      this.draw.text(156, 206, session.text('ui.confirm'), { size: 8, color: MUTED });
      return;
    }
    if (status.kind !== 'input') return;

    // Command / item / ally panel.
    panel(g, 300, 146, 172, 116, 0x1c232b, 0.96);
    if (this.phase === 'item' || this.phase === 'ally') {
      const items = this.engine.combatant(status.heroId).items;
      const list = this.phase === 'ally' ? this.livingHeroes() : items.map((entry) => entry.id);
      const selected = this.phase === 'ally' ? this.ally : this.item;
      const visible = 7;
      const start = Math.max(0, Math.min(selected - visible + 1, list.length - visible));
      list.slice(start, start + visible).forEach((id, offset) => {
        const index = start + offset;
        const isSelected = index === selected;
        const passive = this.phase === 'item' && this.isPassive(items[index]);
        const label = this.phase === 'ally' ? this.nameOf(id) : session.itemName(id);
        const y = 150 + offset * 14;
        this.draw.text(312, y, passive ? `${label} · ${session.text('ui.passive')}` : label, {
          size: 8,
          color: isSelected ? GOLD : passive ? MUTED : INK,
          width: 154,
        });
        this.draw.zone(304, y, 160, 14, () => {
          if (this.phase === 'item') this.item = index;
          else this.ally = index;
          this.onKey('Enter');
        });
      });
      return;
    }
    this.commands().forEach((key, index) => {
      const y = 156 + index * 20;
      const selected = this.phase === 'command' && index === this.cmd;
      this.draw.text(312, y, session.text(key), {
        size: 10,
        color: selected ? GOLD : INK,
      });
      if (selected && session.settings.contrastFocus) {
        g.lineStyle(2, 0xe2b14a, 0.9);
        g.strokeRect(306, y - 1, 158, 16);
      }
      this.draw.zone(304, y, 160, 18, () => {
        this.phase = 'command';
        this.cmd = index;
        this.onKey('Enter');
      });
    });
  }

  private isPassive(item: BattleItem | undefined): boolean {
    return item?.kind === 'none' || item?.passive !== undefined;
  }

  private recent(): string[] {
    const session = sessionOf(this);
    const lines = this.engine.logTail(2).map((entry) =>
      session.text(entry.key, {
        actor: this.nameOf(entry.actorId),
        target: entry.targetId ? this.nameOf(entry.targetId) : '',
        n: entry.amount ?? 0,
      }),
    );
    return lines;
  }
}
