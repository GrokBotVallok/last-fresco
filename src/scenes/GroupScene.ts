import Phaser from 'phaser';
import type { Session } from '../core/Session';
import { GROUP_LAYOUT as L } from '../ui/modalLayout';
import { audioOf, sessionOf } from '../ui/registry';
import {
  GOLD,
  GOLD_LINE_FILL,
  HINT_FILL,
  INK,
  LINE_FILL,
  MUTED,
  SCREEN_H,
  SCREEN_W,
  SELECTED_FILL,
  STRIP_FILL,
  STRIP_FILL_CSS,
} from '../ui/theme';
import { heroPortraitFrame, portraitScaredFromMode } from '../ui/portraits';
import { hintById } from '../ui/tutorial';
import {
  groupActionState,
  groupHeroSelectable,
  groupModel,
  type GroupActionKind,
  type GroupCardView,
  type GroupModel,
} from '../ui/views';
import { HoverCursor, paintHoverChrome } from '../ui/hover';
import { DrawList, isCancel, isConfirmOrInteract, menuDir, panel, toastOverlay } from '../ui/widgets';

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
  private hover = new HoverCursor();

  constructor() {
    super('Group');
  }

  create(): void {
    this.cursor = 0;
    this.selected.clear();
    this.confirmMerge = false;
    this.hover.reset();
    this.cameras.main.setBackgroundColor(STRIP_FILL_CSS);
    const session = sessionOf(this);
    const handler = (code: string) => this.onKey(code, session);
    const offRefresh = session.bus.on('ui:refresh', () => {
      if (this.scene.isActive()) this.redraw(session);
    });
    session.menuKey = handler;
    this.events.once('shutdown', () => {
      offRefresh();
      if (session.menuKey === handler) session.menuKey = null;
      this.hover.reset();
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
      if (isConfirmOrInteract(code)) {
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
    else if (isConfirmOrInteract(code)) {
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
    g.fillStyle(STRIP_FILL, L.backdropAlpha);
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    panel(g, L.panel.x, L.panel.y, L.panel.width, L.panel.height, HINT_FILL, L.panel.alpha);
    this.draw.text(L.title.x, L.title.y, session.text('group_screen.title'), {
      size: L.title.size,
      color: GOLD,
    });

    const c = L.cards;
    const cardCount = Math.max(1, model.cards.length);
    const cardW = cardCount === 2 ? c.pairWidth : c.singleWidth;
    const startX = cardCount === 2 ? c.pairStartX : (SCREEN_W - cardW) / 2;
    const rows = this.rows(model);
    if (this.cursor >= rows.length) this.cursor = 0;
    let heroRow = 0;
    model.cards.forEach((card, index) => {
      const x = startX + index * (cardW + c.gap);
      const y = c.y;
      panel(g, x, y, cardW, c.height, STRIP_FILL, c.fillAlpha);
      if (card.active) {
        g.lineStyle(c.activeBorderWidth, GOLD_LINE_FILL, 1);
        g.strokeRect(x, y, cardW, c.height);
      }
      this.draw.text(x + c.labelOffsetX, y + c.labelOffsetY, card.label, {
        size: c.labelSize,
        color: card.active ? GOLD : INK,
      });
      if (card.active) {
        this.draw
          .text(x + cardW - c.labelOffsetX, y + c.labelOffsetY, session.text('ui.active'), {
            size: c.activeSize,
            color: GOLD,
          })
          .setOrigin(1, 0);
      }
      this.draw.text(x + c.labelOffsetX, y + c.roomOffsetY, `${card.roomName} (${card.x},${card.y})`, {
        size: c.roomSize,
        color: MUTED,
      });
      this.drawHeroes(session, card, x, y + c.heroesOffsetY, cardW, rows, heroRow);
      heroRow += card.heroes.length;
    });

    const loss = L.losses;
    if (model.losses.length > 0) {
      const ly = loss.y;
      this.draw.text(loss.titleX, ly, session.text('group_screen.losses'), {
        size: loss.titleSize,
        color: MUTED,
      });
      model.losses.forEach((entry, index) => {
        const lx = loss.startX + index * loss.stepX;
        if (this.textures.exists('portraits')) {
          const fallen = session.state.heroes.find((hero) => hero.id === entry.id);
          const portrait = this.draw.image(
            lx,
            ly + loss.portraitOffsetY,
            'portraits',
            heroPortraitFrame(
              entry.portraitRow,
              fallen?.hp ?? 0,
              fallen?.maxHp ?? 0,
              portraitScaredFromMode(session.mode),
            ),
          );
          portrait.setOrigin(0, 0);
          portrait.setDisplaySize(loss.portraitWidth, loss.portraitHeight);
          portrait.setAlpha(loss.portraitAlpha);
        }
        g.lineStyle(loss.cross.width, LINE_FILL, loss.cross.alpha);
        g.lineBetween(
          lx + loss.cross.padX,
          ly + loss.cross.y1,
          lx + loss.cross.x2,
          ly + loss.cross.y2,
        );
        this.draw.text(lx + loss.nameOffsetX, ly + loss.nameOffsetY, entry.name, {
          size: loss.nameSize,
          color: MUTED,
          width: loss.nameWidth,
        });
      });
    }

    const firstAction = rows.length - L.actions.count;
    rows.forEach((row, index) => {
      if (row.kind !== 'action' || !row.action) return;
      const actionIndex = index - firstAction;
      const y = L.actions.startY + actionIndex * L.actions.stepY;
      const isFocused = index === this.cursor;
      if (isFocused) {
        g.fillStyle(SELECTED_FILL, L.actions.focusAlpha);
        g.fillRect(
          L.actions.focusX,
          y - L.actions.focusPadY,
          L.actions.focusWidth,
          L.actions.focusHeight,
        );
      }
      this.draw.text(L.actions.textX, y, this.actionLabel(session, row.action), {
        size: L.actions.textSize,
        color: isFocused ? GOLD : row.enabled ? INK : MUTED,
        width: L.actions.textWidth,
      });
      paintHoverChrome(
        g,
        L.actions.focusX,
        y - L.actions.focusPadY,
        L.actions.focusWidth,
        L.actions.focusHeight,
        this.hover.index === index,
      );
      this.draw.zone(
        L.actions.focusX,
        y - L.actions.focusPadY,
        L.actions.focusWidth,
        L.actions.focusHeight,
        () => {
          this.cursor = index;
          this.onKey('Enter', session);
        },
        this.hover.bind(index, () => this.redraw(session)),
      );
    });

    if (this.selected.size > 0) {
      const names = [...this.selected].map((id) => session.heroName(id)).join(', ');
      this.draw.text(L.selection.x, L.selection.y, names, {
        size: L.selection.size,
        color: GOLD,
        width: L.selection.width,
      });
    }
    if (model.cards.length === 2 && !model.sameRoom) {
      this.draw.text(
        L.differentRooms.x,
        L.differentRooms.y,
        session.text('ui.different_rooms'),
        { size: L.differentRooms.size, color: MUTED, width: L.differentRooms.width },
      );
    }
    const hint = session.peekHint();
    if (hint && hintById(hint.id)?.modes.includes('groups')) {
      this.draw.text(L.hint.x, L.hint.y, hint.text, {
        size: L.hint.size,
        color: GOLD,
        width: L.hint.width,
      });
      session.ackHint(hint.id);
    }
    this.draw
      .text(SCREEN_W - L.closeHint.right, L.closeHint.y, session.text('ui.close_hint'), {
        size: L.closeHint.size,
        color: MUTED,
      })
      .setOrigin(1, 0);

    if (this.confirmMerge) {
      const m = L.confirmMerge;
      panel(g, m.panelX, m.panelY, m.panelWidth, m.panelHeight, HINT_FILL, m.panelAlpha);
      this.draw.text(m.textX, m.textY, session.text('ui.merge_confirm'), {
        size: m.textSize,
        color: INK,
        align: 'center',
        width: m.textWidth,
      });
      const confirm = this.draw.text(SCREEN_W / 2, m.confirmY, session.text('menu.confirm'), {
        size: m.buttonSize,
        color: GOLD,
      });
      confirm.setOrigin(0.5, 0);
      this.draw.zone(
        SCREEN_W / 2 - m.zoneOffsetX,
        m.confirmY - m.zoneOffsetY,
        m.zoneWidth,
        m.zoneHeight,
        () => this.onKey('Enter', session),
      );
      const cancel = this.draw.text(SCREEN_W / 2, m.cancelY, session.text('menu.cancel'), {
        size: m.buttonSize,
        color: MUTED,
      });
      cancel.setOrigin(0.5, 0);
      this.draw.zone(
        SCREEN_W / 2 - m.zoneOffsetX,
        m.cancelY - m.zoneOffsetY,
        m.zoneWidth,
        m.zoneHeight,
        () => this.onKey('Escape', session),
      );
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
    const r = L.heroRow;
    card.heroes.forEach((hero, index) => {
      const rowY = y + index * r.stepY;
      const rowIndex = offset + index;
      const row = rows[rowIndex];
      const focused = rowIndex === this.cursor;
      const selected = this.selected.has(hero.id);
      const enabled = row?.enabled !== false;
      if (focused) {
        const g = this.draw.gfx();
        g.fillStyle(SELECTED_FILL, r.focusAlpha);
        g.fillRect(x + r.focusPadX, rowY - r.focusPadY, width - r.focusPadX * 2, r.focusHeight);
      }
      if (this.textures.exists('portraits')) {
        const portrait = this.draw.image(
          x + r.portraitOffsetX,
          rowY,
          'portraits',
          heroPortraitFrame(hero.portraitRow, hero.hp, hero.maxHp, portraitScaredFromMode(session.mode)),
        );
        portrait.setOrigin(0, 0);
        portrait.setDisplaySize(r.portraitWidth, r.portraitHeight);
        if (!enabled) portrait.setAlpha(r.disabledAlpha);
      }
      const mark = selected ? '● ' : '○ ';
      this.draw.text(x + r.textOffsetX, rowY, `${mark}${hero.name}`, {
        size: r.nameSize,
        color: !enabled ? MUTED : focused ? GOLD : INK,
        width: r.nameWidth,
      });
      this.draw.text(x + r.textOffsetX, rowY + r.hpOffsetY, `${hero.hp}/${hero.maxHp} · ${hero.uniqueName}`, {
        size: r.hpSize,
        color: MUTED,
        width: width - r.hpWidthTrim,
      });
      const hoverGfx = this.draw.gfx();
      paintHoverChrome(
        hoverGfx,
        x + r.zonePadX,
        rowY - r.zonePadY,
        width - r.zonePadX * 2,
        r.zoneHeight,
        this.hover.index === 50 + rowIndex,
      );
      this.draw.zone(
        x + r.zonePadX,
        rowY - r.zonePadY,
        width - r.zonePadX * 2,
        r.zoneHeight,
        () => {
          this.cursor = rowIndex;
          this.onKey('Enter', session);
        },
        this.hover.bind(50 + rowIndex, () => this.redraw(session)),
      );
    });
  }
}
