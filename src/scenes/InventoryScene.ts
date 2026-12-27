import Phaser from 'phaser';
import type { Session } from '../core/Session';
import { INVENTORY_LAYOUT as L } from '../ui/modalLayout';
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
  STRIP_FILL,
  STRIP_FILL_CSS,
} from '../ui/theme';
import { heroPortraitFrame, portraitScaredFromMode } from '../ui/portraits';
import { inventoryModel, itemWhereLabel, type InventoryItemView } from '../ui/views';
import { HoverCursor, paintHoverChrome } from '../ui/hover';
import { DrawList, isCancel, isConfirmOrInteract, menuDir, panel, toastOverlay } from '../ui/widgets';

interface Entry {
  heroId: string;
  item: InventoryItemView;
}

export class InventoryScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private tab: 0 | 1 = 0;
  private cursor = 0;
  private targeting: { entry: Entry; targetIndex: number } | null = null;
  private hover = new HoverCursor();

  constructor() {
    super('Inventory');
  }

  create(): void {
    this.tab = 0;
    this.cursor = 0;
    this.targeting = null;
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

  private heroEntries(session: Session): Entry[] {
    const model = inventoryModel(session.state, session.content, session.i18n);
    const entries: Entry[] = [];
    for (const hero of model.heroes) {
      for (const item of hero.items) entries.push({ heroId: hero.id, item });
    }
    return entries;
  }

  private onKey(code: string, session: Session): void {
    const model = inventoryModel(session.state, session.content, session.i18n);
    if (this.targeting) {
      if (isCancel(code)) {
        this.targeting = null;
      } else {
        const dir = menuDir(code);
        const list = model.targets;
        if (dir === 'up' && list.length > 0) {
          this.targeting.targetIndex = (this.targeting.targetIndex - 1 + list.length) % list.length;
        } else if (dir === 'down' && list.length > 0) {
          this.targeting.targetIndex = (this.targeting.targetIndex + 1) % list.length;
        } else if (isConfirmOrInteract(code)) {
          const target = list[this.targeting.targetIndex];
          if (target) {
            session.useItem(this.targeting.entry.heroId, this.targeting.entry.item.itemId, target.id);
          }
          this.targeting = null;
        }
      }
      if (this.scene.isActive()) this.redraw(session);
      return;
    }
    if (isCancel(code) || code === 'KeyI') {
      session.closeScreen();
      return;
    }
    const dir = menuDir(code);
    if (dir === 'left' || dir === 'right') {
      this.tab = this.tab === 0 ? 1 : 0;
      this.cursor = 0;
      audioOf(this).play('sfx_ui_move');
    } else {
      const entries = this.tab === 0 ? this.heroEntries(session) : model.bag;
      if (entries.length > 0) {
        if (dir === 'up') this.cursor = (this.cursor - 1 + entries.length) % entries.length;
        else if (dir === 'down') this.cursor = (this.cursor + 1) % entries.length;
        else if (isConfirmOrInteract(code)) {
          if (this.tab === 0) {
            const entry = entries[this.cursor] as Entry | undefined;
            if (entry && entry.item.itemId === 'medkit') {
              const viable = model.targets.filter((target) => target.hp < target.maxHp);
              if (viable.length === 0) {
                audioOf(this).play('sfx_ui_deny');
                session.toast(session.text('ui.full_hp'));
              } else {
                const firstIndex = model.targets.findIndex((target) => target.hp < target.maxHp);
                this.targeting = { entry, targetIndex: Math.max(0, firstIndex) };
              }
            }
          }
        }
      }
    }
    if (this.scene.isActive()) this.redraw(session);
  }

  private redraw(session: Session): void {
    this.draw.clear();
    const model = inventoryModel(session.state, session.content, session.i18n);
    const g = this.draw.gfx();
    g.fillStyle(STRIP_FILL, L.backdropAlpha);
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    panel(g, L.panel.x, L.panel.y, L.panel.width, L.panel.height, HINT_FILL, L.panel.alpha);
    this.draw.text(L.title.x, L.title.y, session.text('inventory_screen.title'), {
      size: L.title.size,
      color: GOLD,
    });
    const tabs = [session.text('inventory_screen.heroes'), session.text('inventory_screen.story_bag')];
    tabs.forEach((label, index) => {
      const x = L.tabs.startX + index * L.tabs.stepX;
      this.draw.text(x, L.tabs.textY, label, {
        size: L.tabs.size,
        color: index === this.tab ? GOLD : INK,
        width: L.tabs.width,
      });
      paintHoverChrome(g, x, L.tabs.zoneY, L.tabs.width, L.tabs.zoneHeight, this.hover.index === index);
      this.draw.zone(
        x,
        L.tabs.zoneY,
        L.tabs.width,
        L.tabs.zoneHeight,
        () => {
          this.tab = index === 0 ? 0 : 1;
          this.cursor = 0;
          this.redraw(session);
        },
        this.hover.bind(index, () => this.redraw(session)),
      );
    });
    g.lineStyle(L.divider.width, LINE_FILL, L.divider.alpha);
    g.lineBetween(L.divider.x1, L.divider.y, L.divider.x2, L.divider.y);
    panel(g, L.leftPanel.x, L.leftPanel.y, L.leftPanel.width, L.leftPanel.height, STRIP_FILL, L.leftPanel.alpha);
    panel(
      g,
      L.rightPanel.x,
      L.rightPanel.y,
      L.rightPanel.width,
      L.rightPanel.height,
      STRIP_FILL,
      L.rightPanel.alpha,
    );

    let selected: InventoryItemView | null = null;
    let selectedHeroId = '';
    if (this.tab === 0) {
      const card = L.heroCard;
      const entries = this.heroEntries(session);
      if (this.cursor >= entries.length) this.cursor = 0;
      let flatIndex = 0;
      model.heroes.forEach((hero, heroIndex) => {
        const cardY = card.startY + heroIndex * card.stepY;
        const portrait = this.draw.image(
          card.portraitX,
          cardY,
          'portraits',
          heroPortraitFrame(hero.portraitRow, hero.hp, hero.maxHp, portraitScaredFromMode(session.mode)),
        );
        portrait.setOrigin(0, 0);
        portrait.setDisplaySize(card.portraitWidth, card.portraitHeight);
        this.draw.text(card.nameX, cardY, hero.name, {
          size: card.nameSize,
          color: INK,
          width: card.nameWidth,
        });
        this.draw.text(card.nameX, cardY + card.hpOffsetY, `${hero.hp}/${hero.maxHp}`, {
          size: card.hpSize,
          color: hero.hp > 0 ? INK : MUTED,
        });
        const rows: Array<{ item: InventoryItemView | null; label: string }> = [
          { item: hero.unique, label: hero.unique?.name ?? session.text('ui.empty_slot') },
          { item: hero.slots[0], label: hero.slots[0]?.name ?? session.text('ui.empty_slot') },
          { item: hero.slots[1], label: hero.slots[1]?.name ?? session.text('ui.empty_slot') },
        ];
        rows.forEach((row, rowIndex) => {
          const rowY = cardY + rowIndex * card.rowStepY;
          const index = flatIndex;
          const isSelected = row.item !== null && index === this.cursor;
          if (row.item !== null) flatIndex += 1;
          if (row.item) {
            const icon = this.draw.image(card.rowIconX, rowY, 'icons', row.item.icon);
            icon.setOrigin(0, 0);
            icon.setDisplaySize(card.rowIconSize, card.rowIconSize);
          }
          this.draw.text(card.rowLabelX, rowY + card.rowLabelOffsetY, row.label, {
            size: card.rowLabelSize,
            color: isSelected ? GOLD : row.item ? INK : MUTED,
            width: card.rowLabelWidth,
          });
          if (row.item) {
            paintHoverChrome(
              g,
              card.rowIconX - card.rowZonePadX,
              rowY,
              card.rowZoneWidth,
              card.rowZoneHeight,
              this.hover.index === 10 + index,
            );
            this.draw.zone(
              card.rowIconX - card.rowZonePadX,
              rowY,
              card.rowZoneWidth,
              card.rowZoneHeight,
              () => {
                this.cursor = index;
                this.onKey('Enter', session);
              },
              this.hover.bind(10 + index, () => this.redraw(session)),
            );
          }
        });
      });
      const current = entries[this.cursor];
      selected = current?.item ?? null;
      selectedHeroId = current?.heroId ?? '';
    } else {
      const bag = L.bag;
      if (this.cursor >= model.bag.length) this.cursor = 0;
      if (model.bag.length === 0) {
        this.draw.text(bag.emptyX, bag.emptyY, session.text('inventory_screen.empty_bag'), {
          size: bag.emptySize,
          color: MUTED,
          align: 'center',
          width: bag.emptyWidth,
        }).setOrigin(0.5, 0);
      } else {
        model.bag.forEach((item, index) => {
          const col = index % bag.columns;
          const row = Math.floor(index / bag.columns);
          const x = bag.startX + col * bag.stepX;
          const y = bag.startY + row * bag.stepY;
          const isSelected = index === this.cursor;
          if (isSelected) {
            g.lineStyle(bag.selectLine, GOLD_LINE_FILL, 1);
            g.strokeRect(x - bag.selectPad, y - bag.selectPad, bag.selectSize, bag.selectSize);
          }
          const icon = this.draw.image(x, y, 'icons', item.icon);
          icon.setOrigin(0, 0);
          icon.setDisplaySize(bag.iconSize, bag.iconSize);
          this.draw.zone(x - bag.selectPad, y - bag.selectPad, bag.selectSize, bag.selectSize, () => {
            this.cursor = index;
            this.redraw(session);
          });
        });
        selected = model.bag[this.cursor] ?? null;
      }
    }

    if (selected) {
      const d = L.detail;
      const icon = this.draw.image(d.iconX, d.iconY, 'icons', selected.icon);
      icon.setOrigin(0, 0);
      icon.setDisplaySize(d.iconSize, d.iconSize);
      this.draw.text(d.nameX, d.nameY, selected.name, {
        size: d.nameSize,
        color: GOLD,
        width: d.nameWidth,
      });
      this.draw.text(d.descX, d.descY, selected.desc, {
        size: d.metaSize,
        color: INK,
        width: d.metaWidth,
      });
      const whose = selectedHeroId ? session.heroName(selectedHeroId) : '';
      this.draw.text(d.descX, d.whereY, itemWhereLabel(selected, whose, session.i18n), {
        size: d.metaSize,
        color: MUTED,
        width: d.metaWidth,
      });
      const availableKey = selected.passive
        ? 'item.available_passive'
        : selected.category === 'story'
          ? 'item.available_door'
          : 'item.available_active';
      this.draw.text(d.descX, d.availableY, session.text(availableKey), {
        size: d.metaSize,
        color: MUTED,
        width: d.metaWidth,
      });
      if (this.tab === 0 && selected.itemId === 'medkit') {
        this.draw.text(d.applyX, d.applyY, session.text('inventory_screen.apply'), {
          size: d.applySize,
          color: GOLD,
        });
        this.draw.zone(d.applyZoneX, d.applyZoneY, d.applyZoneWidth, d.applyZoneHeight, () =>
          this.onKey('Enter', session),
        );
      }
    }

    if (this.targeting) {
      const t = L.targeting;
      panel(g, t.panelX, t.panelY, t.panelWidth, t.panelHeight, HINT_FILL, t.panelAlpha);
      this.draw.text(t.titleX, t.titleY, session.text('ui.target'), {
        size: t.titleSize,
        color: GOLD,
      });
      model.targets.forEach((target, index) => {
        const y = t.startY + index * t.stepY;
        const isSelected = index === this.targeting?.targetIndex;
        this.draw.text(t.titleX, y, `${target.name}  ${target.hp}/${target.maxHp}`, {
          size: t.size,
          color: isSelected ? GOLD : target.hp < target.maxHp ? INK : MUTED,
        });
        this.draw.zone(t.zoneX, y - t.zonePadY, t.zoneWidth, t.zoneHeight, () => {
          if (this.targeting) this.targeting.targetIndex = index;
          this.onKey('Enter', session);
        });
      });
    }

    const hint = this.draw.text(
      L.footer.x,
      L.footer.y,
      session.text(this.tab === 0 ? 'ui.apply_hint' : 'ui.close_hint'),
      { size: L.footer.size, color: MUTED },
    );
    hint.setOrigin(0.5, 0);
    toastOverlay(this.draw, session.toastText, session.toastUntil);
  }
}
