import Phaser from 'phaser';
import type { Session } from '../core/Session';
import { audioOf, sessionOf } from '../ui/registry';
import { hintById } from '../ui/tutorial';
import { GOLD, INK, MUTED, SCREEN_H, SCREEN_W } from '../ui/theme';
import {
  groupActionState,
  groupHeroSelectable,
  groupModel,
  type GroupActionKind,
  type GroupCardView,
  type GroupModel,
} from '../ui/views';
import { DrawList, isCancel, isConfirm, menuDir, panel, toastOverlay } from '../ui/widgets';

interface Row {
  kind: 'hero' | 'action';
  heroId?: string;
  groupId?: string;
  action?: GroupActionKind;
  enabled: boolean;
  reasonKey?: string;
}

export class GroupScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private cursor = 0;
  private selected = new Set<string>();
  private confirmMerge = false;

  constructor() {
    super('Group');
  }

  create(): void {
    this.cursor = 0;
    this.selected.clear();
    this.confirmMerge = false;
    this.cameras.main.setBackgroundColor('#0e1116');
    const session = sessionOf(this);
    const handler = (code: string) => this.onKey(code, session);
    const offRefresh = session.bus.on('ui:refresh', () => {
      if (this.scene.isActive()) this.redraw(session);
    });
    session.menuKey = handler;
    this.events.once('shutdown', () => {
      offRefresh();
      if (session.menuKey === handler) session.menuKey = null;
      this.draw.clear();
    });
    this.redraw(session);
  }

  private rows(model: GroupModel): Row[] {
    const rows: Row[] = [];
    for (const card of model.cards) {
      const selectable = groupHeroSelectable(model, card.id);
      for (const hero of card.heroes) {
        rows.push({
          kind: 'hero',
          heroId: hero.id,
          groupId: card.id,
          enabled: selectable,
          reasonKey: selectable ? undefined : 'ui.different_rooms',
        });
      }
    }
    const actions = groupActionState(model, [...this.selected]);
    const order: GroupActionKind[] = ['make_active', 'transfer', 'split', 'merge', 'close'];
    for (const action of order) {
      const state = actions[action];
      rows.push({ kind: 'action', action, enabled: state.enabled, reasonKey: state.reasonKey });
    }
    return rows;
  }

  private actionLabel(session: Session, action: GroupActionKind): string {
    if (action === 'make_active') return session.text('ui.make_active');
    if (action === 'transfer') return session.text('ui.transfer_hero');
    if (action === 'split') return session.text('ui.split_heroes');
    if (action === 'merge') return session.text('ui.merge_groups');
    return session.text('group_screen.close');
  }

  private onKey(code: string, session: Session): void {
    const model = groupModel(session.state, session.content, session.i18n);
    if (this.confirmMerge) {
      if (isCancel(code)) {
        this.confirmMerge = false;
        this.redraw(session);
        return;
      }
      if (isConfirm(code) || code === 'KeyE') {
        const other = model.cards.find((card) => !card.active);
        if (other) {
          audioOf(this).play('sfx_ui_confirm');
          session.mergeInto(other.id);
          this.selected.clear();
        }
        this.confirmMerge = false;
        if (this.scene.isActive()) this.redraw(session);
      }
      return;
    }
    if (isCancel(code) || code === 'KeyG') {
      session.closeScreen();
      return;
    }
    const rows = this.rows(model);
    if (rows.length === 0) return;
    const dir = menuDir(code);
    if (dir === 'up') this.cursor = (this.cursor - 1 + rows.length) % rows.length;
    else if (dir === 'down') this.cursor = (this.cursor + 1) % rows.length;
    else if (isConfirm(code) || code === 'KeyE') {
      const row = rows[Math.min(this.cursor, rows.length - 1)];
      if (!row) return;
      if (!row.enabled) {
        audioOf(this).play('sfx_ui_deny');
        if (row.reasonKey) session.toast(session.text(row.reasonKey));
        if (this.scene.isActive()) this.redraw(session);
        return;
      }
      audioOf(this).play('sfx_ui_confirm');
      if (row.kind === 'hero' && row.heroId) {
        if (this.selected.has(row.heroId)) this.selected.delete(row.heroId);
        else this.selected.add(row.heroId);
      } else if (row.kind === 'action' && row.action) {
        if (row.action === 'merge') {
          this.confirmMerge = true;
          if (this.scene.isActive()) this.redraw(session);
          return;
        }
        this.runAction(row.action, session, model);
        return;
      }
    }
    if (this.scene.isActive()) this.redraw(session);
  }

  private runAction(action: GroupActionKind, session: Session, model: GroupModel): void {
    if (action === 'close') {
      session.closeScreen();
      return;
    }
    const other = model.cards.find((card) => !card.active);
    if (action === 'make_active' && other) {
      session.switchTo(other.id);
      this.selected.clear();
    } else if (action === 'transfer') {
      const heroId = [...this.selected][0];
      const source = heroId ? model.cards.find((card) => card.heroes.some((hero) => hero.id === heroId)) : undefined;
      const target = source ? model.cards.find((card) => card.id !== source.id) : undefined;
      if (heroId && target) {
        session.transferHero(heroId, target.id);
        this.selected.clear();
      }
    } else if (action === 'split') {
      session.split([...this.selected]);
      this.selected.clear();
    }
    if (this.scene.isActive()) this.redraw(session);
  }

  private redraw(session: Session): void {
    this.draw.clear();
    const model = groupModel(session.state, session.content, session.i18n);
    const g = this.draw.gfx();
    g.fillStyle(0x0e1116, 0.86);
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    panel(g, 10, 8, SCREEN_W - 20, SCREEN_H - 16, 0x1c232b, 0.98);
    this.draw.text(20, 14, session.text('group_screen.title'), { size: 14, color: GOLD });

    const cardCount = Math.max(1, model.cards.length);
    const cardW = cardCount === 2 ? 220 : 300;
    const startX = cardCount === 2 ? 18 : (SCREEN_W - cardW) / 2;
    const rows = this.rows(model);
    if (this.cursor >= rows.length) this.cursor = 0;
    let heroRow = 0;
    model.cards.forEach((card, index) => {
      const x = startX + index * (cardW + 8);
      const y = 36;
      panel(g, x, y, cardW, 126, 0x0e1116, 0.92);
      if (card.active) {
        g.lineStyle(2, 0xd9b36a, 1);
        g.strokeRect(x, y, cardW, 126);
      }
      this.draw.text(x + 8, y + 6, card.label, { size: 10, color: card.active ? GOLD : INK });
      if (card.active) {
        this.draw.text(x + cardW - 8, y + 6, session.text('ui.active'), { size: 8, color: GOLD }).setOrigin(1, 0);
      }
      this.draw.text(x + 8, y + 18, `${card.roomName} (${card.x},${card.y})`, { size: 8, color: MUTED });
      this.drawHeroes(session, card, x, y + 30, cardW, rows, heroRow);
      heroRow += card.heroes.length;
    });

    if (model.losses.length > 0) {
      const ly = 170;
      this.draw.text(20, ly, session.text('group_screen.losses'), { size: 9, color: MUTED });
      model.losses.forEach((loss, index) => {
        const lx = 22 + index * 90;
        if (this.textures.exists('portraits')) {
          const portrait = this.draw.image(lx, ly + 14, 'portraits', loss.portraitRow);
          portrait.setOrigin(0, 0);
          portrait.setDisplaySize(16, 20);
          portrait.setAlpha(0.45);
        }
        g.lineStyle(1, 0x9aa394, 0.8);
        g.lineBetween(lx + 2, ly + 16, lx + 14, ly + 30);
        this.draw.text(lx + 20, ly + 18, loss.name, { size: 8, color: MUTED, width: 68 });
      });
    }

    const actionCount = 5;
    const firstAction = rows.length - actionCount;
    rows.forEach((row, index) => {
      if (row.kind !== 'action' || !row.action) return;
      const actionIndex = index - firstAction;
      const y = 198 + actionIndex * 13;
      const isFocused = index === this.cursor;
      if (isFocused) {
        g.fillStyle(0x2a3540, 0.9);
        g.fillRect(20, y - 1, 210, 13);
      }
      this.draw.text(24, y, this.actionLabel(session, row.action), {
        size: 8,
        color: isFocused ? GOLD : row.enabled ? INK : MUTED,
        width: 200,
      });
      this.draw.zone(20, y - 1, 210, 13, () => {
        this.cursor = index;
        this.onKey('Enter', session);
      });
    });

    if (this.selected.size > 0) {
      const names = [...this.selected].map((id) => session.heroName(id)).join(', ');
      this.draw.text(238, 198, names, { size: 8, color: GOLD, width: SCREEN_W - 258 });
    }
    if (model.cards.length === 2 && !model.sameRoom) {
      this.draw.text(238, 216, session.text('ui.different_rooms'), { size: 8, color: MUTED, width: SCREEN_W - 258 });
    }
    const hint = session.peekHint();
    if (hint && hintById(hint.id)?.modes.includes('groups')) {
      this.draw.text(238, 232, hint.text, { size: 8, color: GOLD, width: SCREEN_W - 258 });
      session.ackHint(hint.id);
    }
    this.draw.text(SCREEN_W - 20, SCREEN_H - 20, session.text('ui.close_hint'), {
      size: 8,
      color: MUTED,
    }).setOrigin(1, 0);

    if (this.confirmMerge) {
      panel(g, 90, 94, SCREEN_W - 180, 82, 0x1c232b, 0.99);
      this.draw.text(104, 106, session.text('ui.merge_confirm'), {
        size: 9,
        color: INK,
        align: 'center',
        width: SCREEN_W - 208,
      });
      const confirm = this.draw.text(SCREEN_W / 2, 138, session.text('menu.confirm'), { size: 10, color: GOLD });
      confirm.setOrigin(0.5, 0);
      this.draw.zone(SCREEN_W / 2 - 60, 134, 120, 16, () => this.onKey('Enter', session));
      const cancel = this.draw.text(SCREEN_W / 2, 156, session.text('menu.cancel'), { size: 10, color: MUTED });
      cancel.setOrigin(0.5, 0);
      this.draw.zone(SCREEN_W / 2 - 60, 152, 120, 16, () => this.onKey('Escape', session));
    }
    toastOverlay(this.draw, session.toastText, session.toastUntil);
  }

  private drawHeroes(
    session: Session,
    card: GroupCardView,
    x: number,
    y: number,
    width: number,
    rows: Row[],
    offset: number,
  ): void {
    card.heroes.forEach((hero, index) => {
      const rowY = y + index * 30;
      const rowIndex = offset + index;
      const row = rows[rowIndex];
      const focused = rowIndex === this.cursor;
      const selected = this.selected.has(hero.id);
      const enabled = row?.enabled !== false;
      if (focused) {
        const g = this.draw.gfx();
        g.fillStyle(0x2a3540, 0.9);
        g.fillRect(x + 4, rowY - 2, width - 8, 27);
      }
      if (this.textures.exists('portraits')) {
        const portrait = this.draw.image(x + 8, rowY, 'portraits', hero.portraitRow);
        portrait.setOrigin(0, 0);
        portrait.setDisplaySize(18, 24);
        if (!enabled) portrait.setAlpha(0.5);
      }
      const mark = selected ? '● ' : '○ ';
      this.draw.text(x + 30, rowY, `${mark}${hero.name}`, {
        size: 9,
        color: !enabled ? MUTED : focused ? GOLD : INK,
        width: 110,
      });
      this.draw.text(x + 30, rowY + 11, `${hero.hp}/${hero.maxHp} · ${hero.uniqueName}`, {
        size: 8,
        color: MUTED,
        width: width - 40,
      });
      this.draw.zone(x + 4, rowY - 2, width - 8, 27, () => {
        this.cursor = rowIndex;
        this.onKey('Enter', session);
      });
    });
  }
}
