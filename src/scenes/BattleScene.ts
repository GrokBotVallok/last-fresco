import Phaser from 'phaser';
import { BattleEngine } from '../battle/BattleEngine';
import type { Command, EngineStatus } from '../battle/types';
import { audioOf, sessionOf } from '../ui/registry';
import { DANGER, GOLD, GOOD, INK, MUTED } from '../ui/theme';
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

  constructor() {
    super('Battle');
  }

  create(): void {
    // Phaser keeps the scene instance, so fields set during the previous battle survive.
    this.done = false;
    this.waiting = false;
    this.phase = 'command';
    this.cmd = 0;
    this.target = 0;
    this.item = 0;
    this.ally = 0;
    this.cameras.main.setBackgroundColor('#121614');
    const session = sessionOf(this);
    const config = session.battleConfig;
    if (!config) {
      this.scene.stop();
      return;
    }
    this.engine = new BattleEngine(config);
    session.battleKey = (code) => this.onKey(code);
    this.events.once('shutdown', () => {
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
    if (code === 'Escape' && this.phase !== 'command') {
      this.phase = 'command';
      this.present();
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
    this.phase = 'command';
    this.cmd = 0;
  }

  private present(): void {
    const status = this.engine.status();
    this.render(status);
    const session = sessionOf(this);
    if (status.kind === 'anim' && !this.waiting) {
      this.waiting = true;
      const sfx = status.anim.sfx === 'hit' ? 'sfx_hit' : status.anim.sfx === 'heal' ? 'sfx_heal' : 'sfx_ui_confirm';
      audioOf(this).play(sfx);
      const ack = () => {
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

  private render(status: EngineStatus): void {
    this.draw.clear();
    const session = sessionOf(this);
    const config = session.battleConfig;
    if (!config) return;
    const g = this.draw.gfx();
    g.fillStyle(0x121614, 1);
    g.fillRect(0, 0, 480, 320);
    config.enemies.forEach((enemy, index) => {
      const live = this.engine.combatant(enemy.id);
      const x = 240 + (index - (config.enemies.length - 1) / 2) * 90;
      if (this.phase === 'target' && index === this.target) {
        g.lineStyle(1, 0xe2b14a, 1);
        g.strokeRect(x - 28, 28, 56, 78);
      }
      if (this.textures.exists(enemy.defId)) {
        const sprite = this.draw.image(x, 100, enemy.defId);
        sprite.setOrigin(0.5, 1);
        if (!live.alive) sprite.setAlpha(0.25);
      }
      this.draw.text(x, 104, this.nameOf(enemy.id), { size: 12, color: live.alive ? INK : MUTED }).setOrigin(0.5, 0);
      bar(g, x - 24, 120, 48, 4, live.maxHp === 0 ? 0 : live.hp / live.maxHp, 0xc4503a);
    });
    panel(g, 16, 136, 300, 52);
    const lines = this.recent();
    lines.forEach((line, index) => {
      this.draw.text(24, 140 + index * 16, line, { size: 12, color: INK, width: 284 });
    });
    if (status.kind === 'input') {
      this.draw.text(16, 192, session.text('battle.your', { name: this.nameOf(status.heroId) }), { size: 13, color: GOLD });
    }
    config.heroes.forEach((hero, index) => {
      const live = this.engine.combatant(hero.id);
      const y = 214 + index * 18;
      const current = status.kind === 'input' && status.heroId === hero.id;
      this.draw.text(16, y, this.nameOf(hero.id), { size: 12, color: current ? GOLD : live.alive ? INK : MUTED, width: 90 });
      bar(g, 110, y + 4, 70, 5, live.maxHp === 0 ? 0 : live.hp / live.maxHp, live.alive ? 0x7dba6a : 0x5a4038);
      this.draw.text(184, y, `${live.hp}`, { size: 12, color: live.hp > 0 ? GOOD : DANGER });
    });
    if (status.kind === 'over') {
      this.done = true;
      const key =
        status.outcome === 'victory' ? 'battle.win' : status.outcome === 'fled' ? 'battle.escape' : 'battle.wipe';
      panel(g, 150, 200, 310, 70);
      this.draw.text(166, 214, session.text(key), { size: 14, color: GOLD, width: 280 });
      this.draw.text(166, 246, session.text('ui.confirm'), { size: 12, color: MUTED });
      return;
    }
    if (status.kind !== 'input') return;
    panel(g, 300, 192, 164, 112);
    if (this.phase === 'item' || this.phase === 'ally') {
      const items = this.engine.combatant(status.heroId).items;
      const list = this.phase === 'ally' ? this.livingHeroes() : items.map((entry) => entry.id);
      list.forEach((id, index) => {
        const selected = this.phase === 'ally' ? index === this.ally : index === this.item;
        const label = this.phase === 'ally' ? this.nameOf(id) : session.itemName(id);
        const y = 200 + index * 18;
        this.draw.text(312, y, label, { size: 13, color: selected ? GOLD : INK, width: 140 });
        this.draw.zone(304, y, 150, 18, () => {
          if (this.phase === 'item') this.item = index;
          else this.ally = index;
          this.onKey('Enter');
        });
      });
      return;
    }
    this.commands().forEach((key, index) => {
      const y = 200 + index * 22;
      this.draw.text(312, y, session.text(key), { size: 14, color: this.phase === 'command' && index === this.cmd ? GOLD : INK });
      this.draw.zone(304, y, 150, 20, () => {
        this.phase = 'command';
        this.cmd = index;
        this.onKey('Enter');
      });
    });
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
