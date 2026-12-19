import Phaser from 'phaser';
import type { GameState } from '../core/schemas';
import { activeGroup } from '../core/state';
import { ambienceForRoom } from '../ui/audio';
import { audioOf, contentOf, i18nOf, inputOf } from '../ui/registry';
import { Session } from '../core/Session';
import { t } from '../core/i18n';
import { saveContextFor } from '../systems/SaveSystem';
import { downloadJsonFile, pickJsonFile } from '../ui/saveFiles';
import { TitleController, type TitleRow } from '../ui/titleController';
import { titleLayout, TITLE_PANEL } from '../ui/titleLayout';
import { DrawList, isCancel, isConfirmOrInteract, menuDir, panel } from '../ui/widgets';
import { GOLD, INK, MUTED, SCREEN_H, SCREEN_W } from '../ui/theme';
import { debugFlag, querySeed } from './shot';

const CONTROL_KEYS = [
  'controls.move',
  'controls.interact',
  'controls.back',
  'controls.switch',
  'controls.groups',
  'controls.inventory',
  'controls.journal',
  'controls.map',
  'controls.qte',
  'controls.battle',
];

export class TitleScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private backdrop: Phaser.Tilemaps.Tilemap | null = null;
  private ctrl: TitleController | null = null;

  constructor() {
    super('Title');
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#0e1116');
    this.ctrl = new TitleController({
      storage: localStorage,
      context: saveContextFor(contentOf(this)),
      text: (key, vars) => this.text(key, vars),
      heroName: (id) => {
        const def = contentOf(this).heroes.find((entry) => entry.id === id);
        return def ? t(i18nOf(this), def.nameKey) : id;
      },
      onNewGame: () => this.begin(null),
      onLoadState: (state) => this.begin(state),
      onSettings: () => this.scene.start('Settings', { returnTo: 'Title' }),
      download: downloadJsonFile,
      pickFile: pickJsonFile,
      onChanged: () => {
        if (this.scene.isActive()) this.redraw();
      },
    });
    const off = () => {
      this.backdrop?.destroy();
      this.backdrop = null;
      this.draw.clear();
    };
    this.events.once('shutdown', off);
    this.events.once('destroy', off);
    this.redraw();
  }

  update(): void {
    const input = inputOf(this);
    for (const code of input.drain()) this.onKey(code);
  }

  private get controller(): TitleController {
    if (!this.ctrl) throw new Error('TitleController is not initialized');
    return this.ctrl;
  }

  private text(key: string, vars?: Record<string, string | number>): string {
    return t(i18nOf(this), key, vars);
  }

  private onKey(code: string): void {
    audioOf(this).unlock();
    const page = this.controller.page;
    const dir = menuDir(code);
    if (dir === 'up' || dir === 'down') audioOf(this).play('sfx_ui_move');
    else if (isCancel(code) && page !== 'root') audioOf(this).play('sfx_ui_deny');
    else if (isConfirmOrInteract(code)) audioOf(this).play('sfx_ui_confirm');
    this.controller.handleKey(code);
    if (this.scene.isActive()) this.redraw();
  }

  private begin(loaded: GameState | null): void {
    const prev = this.registry.get('session') as Session | null;
    prev?.destroy();
    const session = new Session(this.game, contentOf(this), i18nOf(this), audioOf(this), inputOf(this));
    if (loaded) session.assume(loaded);
    else {
      session.newGame(querySeed());
      if (debugFlag('god')) session.god = true;
      if (debugFlag('noenc')) session.noEncounters = true;
    }
    this.registry.set('session', session);
    if (typeof window !== 'undefined') window.__FRESKA__ = { session, ready: true };
    audioOf(this).unlock();
    const roomId = loaded ? activeGroup(loaded)?.roomId : contentOf(this).manifest.startRoom;
    audioOf(this).loopPlay(ambienceForRoom(roomId));
    this.scene.start('Explore');
  }

  private footer(tree: ReturnType<typeof i18nOf>): Phaser.GameObjects.Text {
    const storage = this.draw.text(SCREEN_W / 2, 0, t(tree, 'menu.storage_note'), {
      size: 8,
      color: MUTED,
      align: 'center',
      width: 280,
    });
    storage.setOrigin(0.5, 0);
    return storage;
  }

  private drawVersion(tree: ReturnType<typeof i18nOf>): void {
    const version = this.draw.text(SCREEN_W - 8, SCREEN_H - 12, t(tree, 'game.version'), { size: 8, color: MUTED });
    version.setOrigin(1, 0);
  }

  private drawRow(row: TitleRow, index: number, cursor: number, x: number, y: number, w: number, h: number, size: number): void {
    const text = this.draw.text(x + w / 2, y, row.label, {
      size,
      color: index === cursor ? GOLD : INK,
      align: 'center',
      width: w - 8,
    });
    text.setOrigin(0.5, 0);
    this.draw.zone(x, y - 1, w, h, () => {
      this.controller.cursor = index;
      void row.run();
      if (this.scene.isActive()) this.redraw();
    });
  }

  private redraw(): void {
    this.backdrop?.destroy();
    this.backdrop = null;
    this.draw.clear();
    const tree = i18nOf(this);
    const startRoom = contentOf(this).manifest.startRoom;
    if (this.cache.tilemap.exists(startRoom)) {
      const map = this.make.tilemap({ key: startRoom });
      const tiles = map.addTilesetImage('mansion', 'mansion');
      if (tiles) {
        map.createLayer('ground', tiles, 0, 0)?.setAlpha(0.45);
        map.createLayer('walls', tiles, 0, 0)?.setAlpha(0.45);
        this.backdrop = map;
      }
    }
    const veil = this.add.rectangle(SCREEN_W / 2, SCREEN_H / 2, SCREEN_W, SCREEN_H, 0x0e1116, 0.66);
    this.draw.add(veil);
    const g = this.draw.gfx();
    panel(g, TITLE_PANEL.x, TITLE_PANEL.y, TITLE_PANEL.w, TITLE_PANEL.h, 0x1c232b, 0.92);
    const title = this.draw.text(SCREEN_W / 2, 28, t(tree, 'game.title'), { size: 22, color: GOLD, align: 'center' });
    title.setOrigin(0.5, 0);
    const sub = this.draw.text(SCREEN_W / 2, 58, t(tree, 'game.subtitle'), { size: 10, color: MUTED, align: 'center', width: 280 });
    sub.setOrigin(0.5, 0);

    const controller = this.controller;
    if (controller.page === 'controls') {
      this.draw.text(104, 80, t(tree, 'controls.title'), { size: 12, color: GOLD });
      CONTROL_KEYS.forEach((key, index) => {
        this.draw.text(104, 94 + index * 11, t(tree, key), { size: 8, color: INK, width: 280 });
      });
      const rows = controller.rows();
      if (controller.cursor >= rows.length) controller.cursor = 0;
      const closeRow = rows[0];
      if (closeRow) this.drawRow(closeRow, 0, controller.cursor, 96, 206, 288, 16, 9);
      const footer = this.footer(tree);
      footer.setY(246 - footer.height);
      this.drawVersion(tree);
      return;
    }

    const rows = controller.rows();
    if (controller.cursor >= rows.length) controller.cursor = 0;

    let introNode: Phaser.GameObjects.Text | null = null;
    const makeIntro = (value: string, size: number, color: string): Phaser.GameObjects.Text => {
      const node = this.draw.text(SCREEN_W / 2, 0, value, {
        size,
        color,
        align: 'center',
        width: 272,
      });
      node.setOrigin(0.5, 0);
      return node;
    };
    if (controller.page === 'confirmNew') {
      introNode = makeIntro(controller.text('menu.confirm_new'), 9, INK);
    } else if (controller.page === 'confirmDelete') {
      introNode = makeIntro(controller.text('menu.confirm_delete'), 10, INK);
    } else if (controller.page === 'confirmLoad') {
      const target = controller.pendingLoad ?? controller.target;
      const store = controller.store();
      const label = target !== null ? controller.slotLabel(store, target) : '';
      introNode = makeIntro(`${controller.text('menu.confirm_load')}\n${label}`, 9, INK);
    } else if (controller.page === 'slot' && controller.target !== null) {
      const store = controller.store();
      introNode = makeIntro(controller.slotLabel(store, controller.target), 9, GOLD);
    } else if (controller.page === 'importSlot') {
      introNode = makeIntro(controller.text('menu.import'), 10, GOLD);
    }

    const footer = this.footer(tree);
    const noteText = controller.note || controller.storeNote;
    let noteNode: Phaser.GameObjects.Text | null = null;
    if (noteText) {
      noteNode = this.draw.text(SCREEN_W / 2, 0, noteText, {
        size: 8,
        color: MUTED,
        align: 'center',
        width: 280,
      });
      noteNode.setOrigin(0.5, 0);
    }

    const layout = titleLayout({
      introHeight: introNode?.height ?? 0,
      rowCount: rows.length,
      noteHeight: noteNode?.height ?? 0,
      footerHeight: footer.height,
    });
    if (introNode) introNode.setY(layout.introY);
    if (noteNode && layout.noteY !== null) noteNode.setY(layout.noteY);
    footer.setY(layout.footerY);

    rows.forEach((row, index) => {
      const y = layout.rowsTop + index * layout.rowStep;
      this.drawRow(row, index, controller.cursor, 96, y, 288, layout.rowHeight, layout.rowSize);
    });
    this.drawVersion(tree);
  }
}
