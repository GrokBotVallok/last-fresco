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
import { loadSettings } from '../ui/settings';
import { TITLE_BACKDROP_ALPHA, TITLE_BACKDROP_VIEW, TITLE_LAYOUT, TITLE_PANEL, titleLayout } from '../ui/titleLayout';
import { HoverCursor, hoverMarker, paintHoverChrome } from '../ui/hover';
import { DrawList, isCancel, isConfirmOrInteract, menuDir, panel } from '../ui/widgets';
import { GOLD, HINT_FILL, INK, MUTED, SCREEN_BG, SCREEN_H, SCREEN_W, STRIP_FILL } from '../ui/theme';
import { debugFlag, querySeed } from './shot';
import { loadWorldTilemap } from './worldTilemap';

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
  private hover = new HoverCursor();

  constructor() {
    super('Title');
  }

  create(): void {
    this.hover.reset();
    this.cameras.main.setBackgroundColor(SCREEN_BG);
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
      this.hover.reset();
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
    const footer = TITLE_LAYOUT.footer;
    const storage = this.draw.text(footer.x, 0, t(tree, 'menu.storage_note'), {
      size: footer.size,
      color: MUTED,
      align: 'center',
      width: footer.width,
    });
    storage.setOrigin(0.5, 0);
    return storage;
  }

  private drawVersion(tree: ReturnType<typeof i18nOf>): void {
    const version = TITLE_LAYOUT.version;
    const node = this.draw.text(SCREEN_W - version.rightInset, SCREEN_H - version.bottomInset, t(tree, 'game.version'), {
      size: version.size,
      color: MUTED,
    });
    node.setOrigin(1, 0);
  }

  private drawRow(row: TitleRow, index: number, cursor: number, x: number, y: number, w: number, h: number, size: number): void {
    const rowLayout = TITLE_LAYOUT.row;
    const hovered = this.hover.index === index;
    const g = this.draw.gfx();
    paintHoverChrome(g, x, y + rowLayout.zoneOffsetY, w, h, hovered);
    const contrast = loadSettings().contrastFocus;
    const text = this.draw.text(x + w / 2, y, `${hoverMarker(hovered, contrast)}${row.label}`, {
      size,
      color: index === cursor ? GOLD : INK,
      align: 'center',
      width: w - rowLayout.widthGap,
    });
    text.setOrigin(0.5, 0);
    this.draw.zone(
      x,
      y + rowLayout.zoneOffsetY,
      w,
      h,
      () => {
        this.controller.cursor = index;
        void row.run();
        if (this.scene.isActive()) this.redraw();
      },
      this.hover.bind(index, () => this.redraw()),
    );
  }

  private redraw(): void {
    this.backdrop?.destroy();
    this.backdrop = null;
    this.draw.clear();
    const tree = i18nOf(this);
    const content = contentOf(this);
    const startRoom = content.manifest.startRoom;
    const startRuntime = content.runtime.find((room) => room.id === startRoom);
    this.backdrop = loadWorldTilemap(this, startRoom, startRuntime, TITLE_BACKDROP_ALPHA, {
      x: TITLE_BACKDROP_VIEW.offsetX,
      y: TITLE_BACKDROP_VIEW.offsetY,
    });
    const veil = this.add.rectangle(
      SCREEN_W / 2,
      SCREEN_H / 2,
      SCREEN_W,
      SCREEN_H,
      STRIP_FILL,
      TITLE_LAYOUT.veilAlpha,
    );
    this.draw.add(veil);
    const g = this.draw.gfx();
    panel(g, TITLE_PANEL.x, TITLE_PANEL.y, TITLE_PANEL.w, TITLE_PANEL.h, HINT_FILL, TITLE_LAYOUT.panelAlpha);
    const title = this.draw.text(TITLE_LAYOUT.title.x, TITLE_LAYOUT.title.y, t(tree, 'game.title'), {
      size: TITLE_LAYOUT.title.size,
      color: GOLD,
      align: 'center',
    });
    title.setOrigin(0.5, 0);
    const sub = this.draw.text(TITLE_LAYOUT.subtitle.x, TITLE_LAYOUT.subtitle.y, t(tree, 'game.subtitle'), {
      size: TITLE_LAYOUT.subtitle.size,
      color: MUTED,
      align: 'center',
      width: TITLE_LAYOUT.subtitle.width,
    });
    sub.setOrigin(0.5, 0);

    const controller = this.controller;
    if (controller.page === 'controls') {
      const controls = TITLE_LAYOUT.controls;
      this.draw.text(controls.title.x, controls.title.y, t(tree, 'controls.title'), {
        size: controls.title.size,
        color: GOLD,
      });
      CONTROL_KEYS.forEach((key, index) => {
        this.draw.text(controls.list.x, controls.list.firstY + index * controls.list.stepY, t(tree, key), {
          size: controls.list.size,
          color: INK,
          width: controls.list.width,
        });
      });
      const rows = controller.rows();
      if (controller.cursor >= rows.length) controller.cursor = 0;
      const closeRow = rows[0];
      if (closeRow) {
        const rowLayout = TITLE_LAYOUT.row;
        this.drawRow(
          closeRow,
          0,
          controller.cursor,
          rowLayout.x,
          rowLayout.controlsY,
          rowLayout.width,
          rowLayout.controlsHeight,
          rowLayout.controlsSize,
        );
      }
      const footer = this.footer(tree);
      footer.setY(controls.footerY - footer.height);
      this.drawVersion(tree);
      return;
    }

    const rows = controller.rows();
    if (controller.cursor >= rows.length) controller.cursor = 0;

    let introNode: Phaser.GameObjects.Text | null = null;
    const intro = TITLE_LAYOUT.intro;
    const makeIntro = (value: string, size: number, color: string): Phaser.GameObjects.Text => {
      const node = this.draw.text(intro.x, 0, value, {
        size,
        color,
        align: 'center',
        width: intro.width,
      });
      node.setOrigin(0.5, 0);
      return node;
    };
    if (controller.page === 'confirmNew') {
      introNode = makeIntro(controller.text('menu.confirm_new'), intro.sizes.confirmNew, INK);
    } else if (controller.page === 'confirmDelete') {
      introNode = makeIntro(controller.text('menu.confirm_delete'), intro.sizes.confirmDelete, INK);
    } else if (controller.page === 'confirmLoad') {
      const target = controller.pendingLoad ?? controller.target;
      const store = controller.store();
      const label = target !== null ? controller.slotLabel(store, target) : '';
      introNode = makeIntro(`${controller.text('menu.confirm_load')}\n${label}`, intro.sizes.confirmLoad, INK);
    } else if (controller.page === 'slot' && controller.target !== null) {
      const store = controller.store();
      introNode = makeIntro(controller.slotLabel(store, controller.target), intro.sizes.slot, GOLD);
    } else if (controller.page === 'importSlot') {
      introNode = makeIntro(controller.text('menu.import'), intro.sizes.importSlot, GOLD);
    }

    const footer = this.footer(tree);
    const noteText = controller.note || controller.storeNote;
    let noteNode: Phaser.GameObjects.Text | null = null;
    if (noteText) {
      const noteLayout = TITLE_LAYOUT.note;
      noteNode = this.draw.text(noteLayout.x, 0, noteText, {
        size: noteLayout.size,
        color: MUTED,
        align: 'center',
        width: noteLayout.width,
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

    const rowLayout = TITLE_LAYOUT.row;
    rows.forEach((row, index) => {
      const y = layout.rowsTop + index * layout.rowStep;
      this.drawRow(row, index, controller.cursor, rowLayout.x, y, rowLayout.width, layout.rowHeight, layout.rowSize);
    });
    this.drawVersion(tree);
  }
}
