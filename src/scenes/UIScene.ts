import Phaser from 'phaser';
import type { Session } from '../core/Session';
import { activeGroup, heroById } from '../core/state';
import { inputOf, sessionMaybe, sessionOf } from '../ui/registry';
import { isLowHp, lowHpWarningVisible } from '../ui/hud';
import { revealText, textSpeedCps } from '../ui/settings';
import { HUD_H } from '../core/constants';
import { DANGER, GOLD, HUD_Y, INK, MUTED, SCREEN_W } from '../ui/theme';
import { DrawList, bar, panel } from '../ui/widgets';
import { findInteract } from '../systems/MovementSystem';
import { showEnding } from './flow';

/** Context action hint prefix; E is the primary look/interact alias (#65). */
const INTERACT_HINT = 'E/Enter/Z';

const HIDDEN_MODES = new Set([
  'doc',
  'qte',
  'battle',
  'ending',
  'prototypeEnd',
  'menu',
  'inventory',
  'groups',
  'journal',
  'map',
  'save',
  'pause',
  'settings',
]);

export class UIScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private lastLongDraw = 0;
  private lastDialogDraw = 0;
  private lowHpVisible = true;
  private dialogDoneLine: Session['line'] = null;
  private bindings: { offRefresh: () => void; offEnding: () => void } | null = null;

  constructor() {
    super('UI');
  }

  create(): void {
    this.lastLongDraw = 0;
    this.lastDialogDraw = 0;
    this.lowHpVisible = true;
    this.dialogDoneLine = null;
    this.bindings?.offRefresh();
    this.bindings?.offEnding();
    this.bindings = null;
    this.cameras.main.transparent = true;
    const session = sessionOf(this);
    const offRefresh = session.bus.on('ui:refresh', () => this.redraw());
    const offEnding = session.bus.on('ending', () => {
      this.time.delayedCall(0, () => showEnding(this.game));
    });
    this.bindings = { offRefresh, offEnding };
    this.events.once('shutdown', () => {
      this.bindings?.offRefresh();
      this.bindings?.offEnding();
      this.bindings = null;
      this.draw.clear();
    });
    this.redraw();
  }

  update(_time: number, delta: number): void {
    const session = sessionMaybe(this);
    if (!session) return;
    for (const code of inputOf(this).drain()) session.handleKey(code);
    session.holdMove(delta);
    session.expireToast();
    if (session.mode === 'explore') {
      const group = activeGroup(session.state);
      const hasLow = group?.members.some((id) => {
        const hero = heroById(session.state, id);
        return hero.alive && isLowHp(hero.hp, hero.maxHp);
      });
      if (hasLow) {
        const visible = lowHpWarningVisible(Date.now(), !session.settings.reduceAnimations);
        if (visible !== this.lowHpVisible) {
          this.lowHpVisible = visible;
          this.redraw();
        }
      }
    }
    if (session.mode === 'longAction' && Date.now() - this.lastLongDraw >= 100) {
      this.lastLongDraw = Date.now();
      this.redraw();
    }
    if (session.mode === 'dialog' && session.line) {
      const cps = textSpeedCps(session.settings);
      if (cps > 0) {
        const now = Date.now();
        const shown = revealText(session.line.text, now - session.lineStartedAt, cps);
        if (shown.length >= session.line.text.length) {
          // Always paint the completed line once, even if the last tick already revealed it.
          if (this.dialogDoneLine !== session.line) {
            this.dialogDoneLine = session.line;
            this.redraw();
          }
        } else if (now - this.lastDialogDraw >= 50) {
          this.lastDialogDraw = now;
          this.redraw();
        }
      }
    }
  }

  private redraw(): void {
    const session = sessionMaybe(this);
    this.draw.clear();
    if (!session) return;
    if (HIDDEN_MODES.has(session.mode)) return;
    this.drawHud(session);
    if (session.mode === 'longAction' && session.longAction) this.drawLongAction(session);
    if (session.line) this.drawDialog(session);
    if (session.toastText && Date.now() <= session.toastUntil && session.mode === 'explore') {
      const toast = this.draw.text(SCREEN_W / 2, 34, session.toastText, {
        size: 9,
        color: GOLD,
        align: 'center',
        width: SCREEN_W - 160,
      });
      toast.setOrigin(0.5, 0);
    }
  }

  private livingGroups(session: Session): string[] {
    return session.state.groups
      .filter((group) => group.members.some((id) => heroById(session.state, id).alive))
      .map((group) => group.id);
  }

  private drawHud(session: Session): void {
    const group = activeGroup(session.state);
    if (!group) return;
    const room = session.content.rooms.find((entry) => entry.id === group.roomId);
    const top = this.draw.gfx();
    top.fillStyle(0x0e1116, 0.8);
    top.fillRect(0, 0, SCREEN_W, 30);
    const g = this.draw.gfx();
    const activeLabel = session.text('party.active', { id: session.groupLabel(group.id) });
    const title = this.draw.text(6, 3, activeLabel, { size: 9, color: GOLD });
    title.setDepth(10);
    const zone = room?.zone && room.id !== 'z4_corridor' ? `${room.zone} · ` : '';
    const roomLabel = this.draw.text(SCREEN_W - 6, 3, `${zone}${session.roomName(group.roomId)}`, {
      size: 9,
      color: INK,
    });
    roomLabel.setOrigin(1, 0);
    roomLabel.setDepth(10);

    const members = group.members.filter((id) => heroById(session.state, id).alive).slice(0, 3);
    members.forEach((id, index) => {
      const hero = heroById(session.state, id);
      const def = session.content.heroes.find((entry) => entry.id === id);
      const x = 6 + index * 98;
      const y = 14;
      const portrait = this.draw.image(x, y, 'portraits', def?.spriteRow ?? 0);
      portrait.setOrigin(0, 0);
      portrait.setDisplaySize(18, 24);
      portrait.setDepth(10);
      const name = session.heroName(id).split(' ')[0] ?? id;
      const label = this.draw.text(x + 21, y - 1, name, { size: 8, color: INK });
      label.setDepth(10);
      const ratio = hero.maxHp === 0 ? 0 : hero.hp / hero.maxHp;
      const low = isLowHp(hero.hp, hero.maxHp);
      const color = low ? 0xd9433a : 0x9aa394;
      bar(g, x + 21, y + 10, 24, 3, ratio, color);
      const hp = this.draw.text(x + 48, y + 8, `${hero.hp}`, { size: 8, color: INK });
      hp.setDepth(10);
      if (low && this.lowHpVisible) {
        // 03 §3.2: low HP is not colour-only — a blinking warning icon sits beside the number.
        const warning = this.draw.text(x + 78, y + 7, '!', { size: 9, color: DANGER });
        warning.setOrigin(0.5, 0);
        warning.setDepth(10);
      }
    });

    const groups = this.livingGroups(session);
    if (groups.length > 1 && session.state.flags.intro_vestibule_seen === true) {
      const other = groups.find((id) => id !== session.state.activeGroupId);
      if (other) {
        const chip = this.draw.text(SCREEN_W / 2 + 60, 17, `Tab · ${session.groupLabel(other)}`, {
          size: 8,
          color: GOLD,
        });
        chip.setOrigin(1, 0);
        chip.setDepth(10);
        this.draw.zone(chip.x - chip.width - 4, chip.y - 2, chip.width + 8, 14, () => session.handleKey('Tab'));
      }
    }

    panel(g, 0, HUD_Y, SCREEN_W, HUD_H, 0x0e1116, 0.95);
    if (session.mode === 'longAction' && session.longAction) return;

    let hintText = '';
    const explore = session.mode === 'explore';
    if (explore) {
      const found = findInteract(session.state, session.content);
      if (found?.floor) {
        const item = (session.state.floorItems[group.roomId] ?? []).find(
          (entry) => entry.x === found.floor?.x && entry.y === found.floor?.y,
        );
        hintText = `${INTERACT_HINT} — ${item ? session.itemName(item.itemId) : session.text('ui.floor')}`;
      } else if (found?.locked) {
        hintText = `${INTERACT_HINT} — ${session.text('door.locked')}`;
      } else if (found) {
        hintText = `${INTERACT_HINT} — ${session.text('ui.interact')}`;
      } else {
        hintText = `${INTERACT_HINT} — ${session.text('ui.interact')}`;
      }
    }
    if (hintText) {
      const line = this.draw.text(8, HUD_Y + 7, hintText, { size: 9, color: INK, width: 300 });
      line.setDepth(10);
    }
    if (explore) {
      this.draw.zone(4, HUD_Y + 2, 306, 26, () => session.handleKey('Enter'));
    }
    if (explore) {
      const hint = session.peekHint();
      if (hint) {
        const line = this.draw.text(8, HUD_Y + 23, hint.text, { size: 8, color: GOLD, width: 318 });
        line.setDepth(10);
        session.ackHint(hint.id);
      }
    }
    const invChip = this.draw.text(SCREEN_W - 150, HUD_Y + 22, `I ${session.text('ui.inventory')}`, {
      size: 8,
      color: MUTED,
      width: 70,
    });
    invChip.setDepth(10);
    if (explore) this.draw.zone(SCREEN_W - 154, HUD_Y + 18, 72, 22, () => session.handleKey('KeyI'));
    const journalChip = this.draw.text(SCREEN_W - 74, HUD_Y + 22, `J ${session.text('ui.journal')}`, {
      size: 8,
      color: MUTED,
      width: 68,
    });
    journalChip.setDepth(10);
    if (explore) this.draw.zone(SCREEN_W - 78, HUD_Y + 18, 74, 22, () => session.handleKey('KeyJ'));
  }

  private drawLongAction(session: Session): void {
    const runtime = session.longAction;
    if (!runtime) return;
    const g = this.draw.gfx();
    const labelKey = runtime.spec.labelKey ?? `long_action.${runtime.spec.id}`;
    this.draw.text(8, HUD_Y + 5, session.text(labelKey), { size: 9, color: GOLD, width: 300 });
    const ratio = runtime.durationMs <= 0 ? 1 : Math.max(0, Math.min(1, runtime.remainingMs / runtime.durationMs));
    bar(g, 8, HUD_Y + 20, 120, 6, ratio, 0xe2b14a);
    const sec = (Math.max(0, runtime.remainingMs) / 1000).toFixed(1).replace('.', ',');
    const time = this.draw.text(136, HUD_Y + 18, session.text('qte.time_left', { sec }), { size: 8, color: INK });
    time.setDepth(10);
    const cancel = this.draw.text(198, HUD_Y + 18, session.text('long_action.cancel'), { size: 8, color: MUTED });
    cancel.setDepth(10);
    if (runtime.interruptOnEncounter) {
      const warn = this.draw.text(8, HUD_Y + 31, session.text('long_action.may_interrupt'), { size: 8, color: DANGER });
      warn.setDepth(10);
    }
    const hint = session.peekHint();
    if (hint) {
      panel(g, 8, HUD_Y - 18, 340, 16, 0x1c232b, 0.96);
      this.draw.text(12, HUD_Y - 14, hint.text, { size: 8, color: GOLD, width: 332 }).setDepth(10);
      session.ackHint(hint.id);
    }
  }

  private drawDialog(session: Session): void {
    if (!session.line) return;
    const g = this.draw.gfx();
    panel(g, 4, HUD_Y, SCREEN_W - 8, HUD_H, 0x0e1116, 0.97);
    const line = session.line;
    let textX = 12;
    if (line.portraitId) {
      const def = session.content.heroes.find((entry) => entry.id === line.portraitId);
      if (def && this.textures.exists('portraits')) {
        const portrait = this.draw.image(12, HUD_Y + 3, 'portraits', def.spriteRow);
        portrait.setOrigin(0, 0);
        portrait.setDisplaySize(32, 40);
      }
      textX = 50;
    }
    const cps = textSpeedCps(session.settings);
    const shown = revealText(line.text, Date.now() - session.lineStartedAt, cps);
    if (line.speaker) {
      this.draw.text(textX, HUD_Y + 3, line.speaker, { size: 9, color: GOLD });
      this.draw.text(textX, HUD_Y + 14, shown, { size: 9, color: INK, width: SCREEN_W - textX - 16 });
    } else {
      this.draw.text(textX, HUD_Y + 6, shown, { size: 9, color: INK, width: SCREEN_W - textX - 16 });
    }
    const next = this.draw.text(SCREEN_W - 10, HUD_Y + HUD_H - 12, session.text('ui.next'), {
      size: 8,
      color: MUTED,
    });
    next.setOrigin(1, 0);
    this.draw.zone(4, HUD_Y, SCREEN_W - 8, HUD_H, () => session.advance());
  }
}
