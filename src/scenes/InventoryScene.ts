import Phaser from 'phaser';
import type { Session } from '../core/Session';
import { audioOf, sessionOf } from '../ui/registry';
import { GOLD, INK, MUTED, SCREEN_H, SCREEN_W } from '../ui/theme';
import { inventoryModel, type InventoryItemView } from '../ui/views';
import { DrawList, isCancel, isConfirm, menuDir, panel } from '../ui/widgets';

interface Entry {
  heroId: string;
  item: InventoryItemView;
}

export class InventoryScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private tab: 0 | 1 = 0;
  private cursor = 0;
  private targeting: { entry: Entry; targetIndex: number } | null = null;

  constructor() {
    super('Inventory');
  }

  create(): void {
    this.tab = 0;
    this.cursor = 0;
    this.targeting = null;
    this.cameras.main.setBackgroundColor('#0e1116');
    const session = sessionOf(this);
    const handler = (code: string) => this.onKey(code, session);
    session.menuKey = handler;
    this.events.once('shutdown', () => {
      if (session.menuKey === handler) session.menuKey = null;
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
        } else if (isConfirm(code) || code === 'KeyE') {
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
        else if (isConfirm(code) || code === 'KeyE') {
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
    g.fillStyle(0x0e1116, 0.85);
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    panel(g, 10, 8, SCREEN_W - 20, SCREEN_H - 16, 0x1c232b, 0.98);
    this.draw.text(20, 14, session.text('inventory_screen.title'), { size: 14, color: GOLD });
    const tabs = [session.text('inventory_screen.heroes'), session.text('inventory_screen.story_bag')];
    tabs.forEach((label, index) => {
      const x = 20 + index * 136;
      this.draw.text(x, 34, label, { size: 10, color: index === this.tab ? GOLD : INK, width: 130 });
      this.draw.zone(x, 31, 130, 16, () => {
        this.tab = index === 0 ? 0 : 1;
        this.cursor = 0;
        this.redraw(session);
      });
    });
    g.lineStyle(1, 0x9aa394, 0.8);
    g.lineBetween(20, 48, SCREEN_W - 20, 48);
    panel(g, 16, 52, 216, 188, 0x0e1116, 0.9);
    panel(g, 238, 52, SCREEN_W - 254, 188, 0x0e1116, 0.9);

    let selected: InventoryItemView | null = null;
    let selectedHeroId = '';
    if (this.tab === 0) {
      const entries = this.heroEntries(session);
      if (this.cursor >= entries.length) this.cursor = 0;
      let flatIndex = 0;
      model.heroes.forEach((hero, heroIndex) => {
        const cardY = 56 + heroIndex * 61;
        const portrait = this.draw.image(22, cardY, 'portraits', hero.portraitRow);
        portrait.setOrigin(0, 0);
        portrait.setDisplaySize(32, 40);
        this.draw.text(58, cardY, hero.name, { size: 9, color: INK, width: 120 });
        this.draw.text(58, cardY + 10, `${hero.hp}/${hero.maxHp}`, { size: 8, color: hero.hp > 0 ? INK : MUTED });
        const rows: Array<{ item: InventoryItemView | null; label: string }> = [
          { item: hero.unique, label: hero.unique?.name ?? session.text('ui.empty_slot') },
          { item: hero.slots[0], label: hero.slots[0]?.name ?? session.text('ui.empty_slot') },
          { item: hero.slots[1], label: hero.slots[1]?.name ?? session.text('ui.empty_slot') },
        ];
        rows.forEach((row, rowIndex) => {
          const y = cardY + 20 + rowIndex * 12;
          const index = flatIndex;
          const isSelected = row.item !== null && index === this.cursor;
          if (row.item !== null) flatIndex += 1;
          if (row.item) {
            const icon = this.draw.image(58, y + 1, 'icons', row.item.icon);
            icon.setOrigin(0, 0);
            icon.setDisplaySize(12, 12);
          }
          this.draw.text(74, y, row.label, { size: 8, color: isSelected ? GOLD : row.item ? INK : MUTED, width: 150 });
          if (row.item) {
            this.draw.zone(54, y - 2, 174, 13, () => {
              this.cursor = index;
              this.onKey('Enter', session);
            });
          }
        });
      });
      const current = entries[this.cursor];
      selected = current?.item ?? null;
      selectedHeroId = current?.heroId ?? '';
    } else {
      if (this.cursor >= model.bag.length) this.cursor = 0;
      if (model.bag.length === 0) {
        this.draw.text(124, 130, session.text('inventory_screen.empty_bag'), {
          size: 10,
          color: MUTED,
          align: 'center',
          width: 190,
        }).setOrigin(0.5, 0);
      } else {
        model.bag.forEach((item, index) => {
          const col = index % 6;
          const row = Math.floor(index / 6);
          const x = 24 + col * 34;
          const y = 64 + row * 30;
          const isSelected = index === this.cursor;
          if (isSelected) {
            g.lineStyle(1, 0xd9b36a, 1);
            g.strokeRect(x - 2, y - 2, 20, 20);
          }
          const icon = this.draw.image(x, y, 'icons', item.icon);
          icon.setOrigin(0, 0);
          icon.setDisplaySize(16, 16);
          this.draw.zone(x - 2, y - 2, 20, 20, () => {
            this.cursor = index;
            this.redraw(session);
          });
        });
        selected = model.bag[this.cursor] ?? null;
      }
    }

    if (selected) {
      const icon = this.draw.image(246, 60, 'icons', selected.icon);
      icon.setOrigin(0, 0);
      icon.setDisplaySize(32, 32);
      this.draw.text(284, 60, selected.name, { size: 10, color: GOLD, width: 174 });
      this.draw.text(246, 98, selected.desc, { size: 8, color: INK, width: SCREEN_W - 262 });
      const whereKey =
        selected.source === 'unique'
          ? 'item.where_unique'
          : selected.source === 'bag'
            ? 'item.where_bag'
            : 'item.where_slot';
      const whose = selectedHeroId ? session.heroName(selectedHeroId) : '';
      const whereText = selectedHeroId
        ? `${session.text(whereKey)}: ${whose}`
        : session.text(whereKey);
      this.draw.text(246, 166, whereText, { size: 8, color: MUTED, width: SCREEN_W - 262 });
      const availableKey = selected.passive
        ? 'item.available_passive'
        : selected.category === 'story'
          ? 'item.available_door'
          : 'item.available_active';
      this.draw.text(246, 180, session.text(availableKey), { size: 8, color: MUTED, width: SCREEN_W - 262 });
      if (this.tab === 0 && selected.itemId === 'medkit') {
        this.draw.text(246, 202, session.text('inventory_screen.apply'), { size: 9, color: GOLD });
        this.draw.zone(240, 198, 100, 18, () => this.onKey('Enter', session));
      }
    }

    if (this.targeting) {
      panel(g, 238, 110, SCREEN_W - 254, 120, 0x1c232b, 0.99);
      this.draw.text(246, 116, session.text('ui.target'), { size: 9, color: GOLD });
      model.targets.forEach((target, index) => {
        const y = 134 + index * 16;
        const isSelected = index === this.targeting?.targetIndex;
        this.draw.text(246, y, `${target.name}  ${target.hp}/${target.maxHp}`, {
          size: 8,
          color: isSelected ? GOLD : target.hp < target.maxHp ? INK : MUTED,
        });
        this.draw.zone(242, y - 2, SCREEN_W - 266, 15, () => {
          if (this.targeting) this.targeting.targetIndex = index;
          this.onKey('Enter', session);
        });
      });
    }

    const hint = this.draw.text(SCREEN_W / 2, SCREEN_H - 22, session.text(this.tab === 0 ? 'ui.apply_hint' : 'ui.close_hint'), {
      size: 8,
      color: MUTED,
    });
    hint.setOrigin(0.5, 0);
  }
}
