import Phaser from 'phaser';
import type { Session } from '../core/Session';
import { activeGroup, heroById } from '../core/state';
import { carriedItems } from '../systems/InventorySystem';
import { emptyStore, readStore, saveContextFor, saveErrorMessage, type SaveStore } from '../systems/SaveSystem';
import type { InputAdapter } from '../ui/InputAdapter';
import { audioOf, inputOf, sessionMaybe, sessionOf } from '../ui/registry';
import { setTouchEnabled, touchEnabled } from '../ui/touchControls';
import { DANGER, GOLD, GOOD, HUD_Y, INK, MUTED, SCREEN_W } from '../ui/theme';
import { DrawList, bar, clock, isConfirm, menuDir, panel } from '../ui/widgets';
import { findInteract } from '../systems/MovementSystem';
import { showEnding } from './flow';

type InvEntry =
  | { kind: 'item'; heroId: string; itemId: string; label: string }
  | { kind: 'floor'; roomId: string; x: number; y: number; label: string };

type PartyEntry =
  | { kind: 'member'; id: string; label: string }
  | { kind: 'split'; label: string }
  | { kind: 'merge'; id: string; label: string }
  | { kind: 'transfer'; id: string; heroId: string; label: string }
  | { kind: 'go'; id: string; label: string };

export class UIScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private keys!: InputAdapter;
  private page: 'root' | 'save' | 'load' = 'root';
  private cursor = 0;
  private seen = '';
  private invIndex = 0;
  private invCmd = 0;
  private partyIndex = 0;
  private noteIndex = 0;
  private marks = new Set<string>();
  private targeting: { mode: 'use' | 'give'; heroId: string; itemId: string } | null = null;
  private clockText: Phaser.GameObjects.Text | null = null;
  private saveNote = '';

  constructor() {
    super('UI');
  }

  create(): void {
    this.cameras.main.transparent = true;
    this.keys = inputOf(this);
    const session = sessionOf(this);
    session.menuKey = (code) => this.onMenu(code);
    const offRefresh = session.bus.on('ui:refresh', () => this.redraw());
    const offEnding = session.bus.on('ending', () => {
      this.time.delayedCall(0, () => showEnding(this.game));
    });
    this.events.once('shutdown', () => {
      offRefresh();
      offEnding();
      session.menuKey = null;
      this.draw.clear();
    });
    this.redraw();
  }

  update(_time: number, delta: number): void {
    const session = sessionMaybe(this);
    if (!session) return;
    for (const code of this.keys.drain()) session.handleKey(code);
    session.holdMove(delta);
    if (this.clockText && session.mode !== 'battle' && session.mode !== 'qte' && session.mode !== 'doc') {
      this.clockText.setText(clock(session.state.playTimeSec));
    }
    if (session.toastText && Date.now() > session.toastUntil) {
      session.toastText = '';
      this.redraw();
    }
  }

  private onMenu(code: string): void {
    const session = sessionMaybe(this);
    if (!session) return;
    const dir = menuDir(code);
    if (dir) audioOf(this).play('sfx_ui_move');
    else if (code === 'Escape') audioOf(this).play('sfx_ui_deny');
    if (session.mode === 'menu') this.menuInput(session, code);
    else if (session.mode === 'inventory') this.invInput(session, code);
    else if (session.mode === 'party') this.partyInput(session, code);
    else if (session.mode === 'notes') this.noteInput(session, code);
    if (this.scene.isActive()) this.redraw();
  }

  private menuRows(session: Session): { label: string; run: () => void }[] {
    if (this.page === 'save' || this.page === 'load') {
      this.saveNote = '';
      let store: SaveStore;
      try {
        store = readStore(localStorage, saveContextFor(session.content));
        if (store.errors[0]) this.saveNote = saveErrorMessage(store.errors[0]);
      } catch (error) {
        this.saveNote = saveErrorMessage(error);
        store = emptyStore();
      }
      const rows = [0, 1, 2].map((index) => {
        const blob = store.slots[index];
        const title = session.text('menu.slot', { n: index + 1 });
        const label = blob ? `${title}: ${blob.label}` : `${title}: ${session.text('menu.slot_empty')}`;
        return {
          label,
          run: () => {
            const slot = index as 0 | 1 | 2;
            if (this.page === 'save') session.saveTo(slot);
            else if (!session.loadInto(slot)) this.cursor = index;
            else this.page = 'root';
          },
        };
      });
      if (this.page === 'load') {
        const auto = store.autosave;
        rows.push({
          label: auto
            ? `${session.text('menu.autosave')}: ${auto.label}`
            : `${session.text('menu.autosave')}: ${session.text('menu.slot_empty')}`,
          run: () => {
            if (!session.loadInto('auto')) return;
            this.page = 'root';
          },
        });
      }
      rows.push({
        label: session.text('menu.back'),
        run: () => {
          this.page = 'root';
          this.cursor = 0;
        },
      });
      return rows;
    }
    this.saveNote = '';
    const sound = audioOf(this).muted ? 'menu.sound_off' : 'menu.sound_on';
    const touch = touchEnabled() ? 'menu.touch_off' : 'menu.touch_on';
    return [
      { label: session.text('menu.resume'), run: () => this.close() },
      { label: session.text('menu.save'), run: () => { this.page = 'save'; this.cursor = 0; } },
      { label: session.text('menu.load'), run: () => { this.page = 'load'; this.cursor = 0; } },
      { label: session.text(sound), run: () => { audioOf(this).toggle(); } },
      {
        label: session.text(touch),
        run: () => setTouchEnabled(!touchEnabled(), this.game),
      },
      { label: session.text('menu.title'), run: () => session.toTitle() },
    ];
  }

  private menuInput(session: Session, code: string): void {
    const rows = this.menuRows(session);
    const dir = menuDir(code);
    if (dir === 'up') this.cursor = (this.cursor - 1 + rows.length) % Math.max(1, rows.length);
    else if (dir === 'down') this.cursor = (this.cursor + 1) % Math.max(1, rows.length);
    else if (code === 'Escape') this.escapeMenu();
    else if ((isConfirm(code) || code === 'KeyE') && rows[this.cursor]) rows[this.cursor]?.run();
  }

  private escapeMenu(): void {
    if (this.page !== 'root') {
      this.page = 'root';
      this.cursor = 0;
      this.saveNote = '';
      return;
    }
    this.close();
  }

  private invEntries(session: Session): InvEntry[] {
    const group = activeGroup(session.state);
    if (!group) return [];
    const rows: InvEntry[] = [];
    for (const heroId of group.members) {
      const hero = heroById(session.state, heroId);
      for (const itemId of carriedItems(hero)) {
        const name = session.itemName(itemId);
        rows.push({
          kind: 'item',
          heroId,
          itemId,
          label: `${session.heroName(heroId)} — ${name}`,
        });
      }
    }
    for (const item of session.state.floorItems[group.roomId] ?? []) {
      rows.push({
        kind: 'floor',
        roomId: group.roomId,
        x: item.x,
        y: item.y,
        label: `${session.itemName(item.itemId)} · ${session.text('ui.floor')}`,
      });
    }
    return rows;
  }

  private invInput(session: Session, code: string): void {
    if (code === 'Escape') {
      if (this.targeting) this.targeting = null;
      else this.close();
      return;
    }
    if (this.targeting) {
      const allies = this.allies(session, this.targeting.mode === 'give' ? this.targeting.heroId : '');
      const dir = menuDir(code);
      if (dir === 'up') this.invIndex = (this.invIndex - 1 + allies.length) % Math.max(1, allies.length);
      else if (dir === 'down') this.invIndex = (this.invIndex + 1) % Math.max(1, allies.length);
      else if (isConfirm(code) || code === 'KeyE') {
        const target = allies[this.invIndex];
        if (target && this.targeting.mode === 'use') session.useItem(this.targeting.heroId, this.targeting.itemId, target);
        if (target && this.targeting.mode === 'give') session.giveItem(this.targeting.heroId, target, this.targeting.itemId);
        this.targeting = null;
      }
      return;
    }
    const rows = this.invEntries(session);
    const dir = menuDir(code);
    if (dir === 'up') this.invIndex = (this.invIndex - 1 + Math.max(1, rows.length)) % Math.max(1, rows.length);
    else if (dir === 'down') this.invIndex = (this.invIndex + 1) % Math.max(1, rows.length);
    else if (dir === 'left') this.invCmd = (this.invCmd + 2) % 3;
    else if (dir === 'right') this.invCmd = (this.invCmd + 1) % 3;
    else if (isConfirm(code) || code === 'KeyE') this.useInv(session, rows);
  }

  private useInv(session: Session, rows: InvEntry[]): void {
    const row = rows[this.invIndex];
    if (!row) return;
    if (row.kind === 'floor') {
      session.takeFloor(row.roomId, row.x, row.y);
      return;
    }
    if (this.invCmd === 1) {
      session.dropHeld(row.heroId, row.itemId);
      return;
    }
    const item = session.content.items.find((entry) => entry.id === row.itemId);
    if (this.invCmd === 2) {
      this.targeting = { mode: 'give', heroId: row.heroId, itemId: row.itemId };
      this.invIndex = 0;
      return;
    }
    if (item?.battleEffect?.type === 'heal') {
      this.targeting = { mode: 'use', heroId: row.heroId, itemId: row.itemId };
      this.invIndex = 0;
      return;
    }
    session.useItem(row.heroId, row.itemId, row.heroId);
  }

  private allies(session: Session, except: string): string[] {
    const group = activeGroup(session.state);
    if (!group) return [];
    return group.members.filter((id) => id !== except && heroById(session.state, id).alive);
  }

  private partyEntries(session: Session): PartyEntry[] {
    const group = activeGroup(session.state);
    if (!group) return [];
    const rows: PartyEntry[] = group.members.map((id) => ({
      kind: 'member',
      id,
      label: `${this.marks.has(id) ? '● ' : '○ '}${session.heroName(id)}`,
    }));
    rows.push({ kind: 'split', label: session.text('ui.split') });
    for (const other of session.state.groups) {
      if (other.id === group.id) continue;
      const names = other.members.map((id) => session.heroName(id).split(' ')[0] ?? id).join(', ');
      if (other.roomId === group.roomId) rows.push({ kind: 'merge', id: other.id, label: `${session.text('ui.merge')}: ${names}` });
      else rows.push({ kind: 'go', id: other.id, label: `${session.text('ui.switch')}: ${session.roomName(other.roomId)} (${names})` });
    }
    if (this.marks.size === 1) {
      const heroId = [...this.marks][0];
      if (heroId) {
        for (const other of session.state.groups) {
          if (other.id === group.id || other.roomId !== group.roomId) continue;
          const names = other.members.map((id) => session.heroName(id).split(' ')[0] ?? id).join(', ');
          rows.push({
            kind: 'transfer',
            id: other.id,
            heroId,
            label: `${session.text('ui.give')}: ${session.heroName(heroId)} -> ${names}`,
          });
        }
      }
    }
    return rows;
  }

  private partyInput(session: Session, code: string): void {
    if (code === 'Escape') {
      this.close();
      return;
    }
    const rows = this.partyEntries(session);
    const dir = menuDir(code);
    if (dir === 'up') this.partyIndex = (this.partyIndex - 1 + rows.length) % Math.max(1, rows.length);
    else if (dir === 'down') this.partyIndex = (this.partyIndex + 1) % Math.max(1, rows.length);
    else if (isConfirm(code) || code === 'KeyE') {
      const row = rows[this.partyIndex];
      if (!row) return;
      if (row.kind === 'member') {
        if (this.marks.has(row.id)) this.marks.delete(row.id);
        else this.marks.add(row.id);
      } else if (row.kind === 'split') {
        session.split([...this.marks]);
        this.marks.clear();
      } else if (row.kind === 'transfer') {
        session.transferHero(row.heroId, row.id);
        this.marks.clear();
      } else if (row.kind === 'merge') session.mergeInto(row.id);
      else session.switchTo(row.id);
    }
  }

  private noteInput(session: Session, code: string): void {
    if (code === 'Escape') {
      this.close();
      return;
    }
    const notes = session.state.notesFound;
    const dir = menuDir(code);
    if (dir === 'up') this.noteIndex = (this.noteIndex - 1 + Math.max(1, notes.length)) % Math.max(1, notes.length);
    else if (dir === 'down') this.noteIndex = (this.noteIndex + 1) % Math.max(1, notes.length);
    else if ((isConfirm(code) || code === 'KeyE') && notes[this.noteIndex]) {
      const id = notes[this.noteIndex];
      if (id) void session.openNote(id);
    }
  }

  private close(): void {
    const session = sessionMaybe(this);
    if (!session) return;
    this.targeting = null;
    this.page = 'root';
    this.saveNote = '';
    session.mode = 'explore';
  }

  private resetFor(mode: string): void {
    if (mode === this.seen) return;
    if (mode === 'menu') {
      this.page = 'root';
      this.cursor = 0;
      this.saveNote = '';
    }
    if (mode === 'inventory') {
      this.invIndex = 0;
      this.invCmd = 0;
      this.targeting = null;
    }
    if (mode === 'party') {
      this.partyIndex = 0;
      this.marks.clear();
    }
    if (mode === 'notes') this.noteIndex = 0;
    this.seen = mode;
  }

  private redraw(): void {
    const session = sessionMaybe(this);
    this.draw.clear();
    this.clockText = null;
    if (!session) return;
    const hidden = session.mode === 'battle' || session.mode === 'qte' || session.mode === 'doc' || session.mode === 'ending';
    if (hidden) return;
    this.resetFor(session.mode);
    this.drawHud(session);
    if (session.line) this.drawDialog(session);
    if (session.mode === 'menu') this.drawMenu(session);
    else if (session.mode === 'inventory') this.drawInventory(session);
    else if (session.mode === 'party') this.drawParty(session);
    else if (session.mode === 'notes') this.drawNotes(session);
    if (session.toastText) {
      const toast = this.draw.text(SCREEN_W / 2, 214, session.toastText, { size: 13, color: GOLD, align: 'center', width: 420 });
      toast.setOrigin(0.5, 0);
    }
  }

  private drawHud(session: Session): void {
    const g = this.draw.gfx();
    panel(g, 0, HUD_Y, SCREEN_W, 64, 0x140e0c, 0.94);
    const room = this.draw.text(52, 2, session.roomName(activeGroup(session.state)?.roomId), { size: 12, color: GOLD });
    room.setDepth(10);
    this.clockText = this.draw.text(420, 2, clock(session.state.playTimeSec), { size: 12, color: MUTED });
    const group = activeGroup(session.state);
    if (!group) return;
    const tag = this.draw.text(8, 262, session.text('party.active', { id: session.groupLabel(group.id) }), { size: 11, color: MUTED });
    tag.setDepth(10);
    group.members.forEach((id, index) => {
      const hero = heroById(session.state, id);
      const def = session.content.heroes.find((entry) => entry.id === id);
      const x = 78 + index * 132;
      const portrait = this.draw.image(x, 288, 'portraits', def?.spriteRow ?? 0);
      portrait.setDisplaySize(22, 28);
      this.draw.text(x + 16, 260, session.heroName(id).split(' ')[0] ?? id, { size: 12, color: INK });
      const ratio = hero.maxHp === 0 ? 0 : hero.hp / hero.maxHp;
      const color = ratio > 0.5 ? 0x7dba6a : ratio > 0.25 ? 0xe2b14a : 0xc4503a;
      bar(g, x + 16, 278, 68, 5, ratio, color);
      this.draw.text(x + 88, 272, `${hero.hp}`, { size: 11, color: ratio > 0.25 ? GOOD : DANGER });
      this.draw.text(x + 16, 288, `${session.text('ui.prayer')} ${hero.prayer}`, { size: 11, color: MUTED });
    });
    if (session.mode === 'explore') {
      const interact = findInteract(session.state, session.content);
      if (interact) {
        const hint = this.draw.text(SCREEN_W - 8, 300, session.text('ui.interact'), { size: 11, color: GOLD });
        hint.setOrigin(1, 0);
      }
    }
  }

  private drawDialog(session: Session): void {
    if (!session.line) return;
    const g = this.draw.gfx();
    panel(g, 8, 148, 464, 102);
    if (session.line.speaker) this.draw.text(20, 154, session.line.speaker, { size: 13, color: GOLD });
    this.draw.text(20, session.line.speaker ? 174 : 160, session.line.text, { size: 14, color: INK, width: 440 });
    const next = this.draw.text(456, 228, session.text('ui.confirm'), { size: 12, color: MUTED });
    next.setOrigin(1, 0);
    this.draw.zone(8, 148, 464, 102, () => session.advance());
  }

  private drawMenu(session: Session): void {
    const g = this.draw.gfx();
    g.fillStyle(0x100c0a, 0.45);
    g.fillRect(0, 0, SCREEN_W, HUD_Y);
    panel(g, 70, 36, 340, 210);
    const rows = this.menuRows(session);
    if (this.cursor >= rows.length) this.cursor = 0;
    rows.forEach((row, index) => {
      const y = 52 + index * 26;
      this.draw.text(88, y, row.label, { size: 16, color: index === this.cursor ? GOLD : INK, width: 300 });
      this.draw.zone(80, y, 320, 24, () => {
        this.cursor = index;
        row.run();
        if (this.scene.isActive()) this.redraw();
      });
    });
    if (this.saveNote && (this.page === 'save' || this.page === 'load')) {
      const note = this.draw.text(88, 226, this.saveNote, { size: 12, color: MUTED, align: 'center', width: 300 });
      note.setOrigin(0.5, 0);
    }
  }

  private drawInventory(session: Session): void {
    const g = this.draw.gfx();
    g.fillStyle(0x100c0a, 0.55);
    g.fillRect(0, 0, SCREEN_W, HUD_Y);
    panel(g, 12, 12, 456, 236);
    this.draw.text(24, 18, session.text('ui.inventory'), { size: 16, color: GOLD });
    if (this.targeting) {
      const allies = this.allies(session, this.targeting.mode === 'give' ? this.targeting.heroId : '');
      if (this.invIndex >= allies.length) this.invIndex = 0;
      this.draw.text(24, 42, session.text('ui.target'), { size: 13, color: MUTED });
      allies.forEach((id, index) => {
        const y = 64 + index * 22;
        this.draw.text(32, y, session.heroName(id), { size: 15, color: index === this.invIndex ? GOLD : INK });
        this.draw.zone(24, y, 420, 20, () => {
          this.invIndex = index;
          if (this.targeting?.mode === 'use') session.useItem(this.targeting.heroId, this.targeting.itemId, id);
          if (this.targeting?.mode === 'give') session.giveItem(this.targeting.heroId, id, this.targeting.itemId);
          this.targeting = null;
          this.redraw();
        });
      });
      return;
    }
    const rows = this.invEntries(session);
    if (rows.length === 0) this.draw.text(24, 48, session.text('menu.empty'), { size: 14, color: MUTED });
    if (this.invIndex >= rows.length) this.invIndex = 0;
    const start = Math.max(0, this.invIndex - 6);
    rows.slice(start, start + 7).forEach((row, offset) => {
      const index = start + offset;
      const y = 42 + offset * 20;
      this.draw.text(24, y, row.label, { size: 14, color: index === this.invIndex ? GOLD : INK, width: 420 });
      this.draw.zone(20, y, 430, 20, () => {
        this.invIndex = index;
        this.useInv(session, rows);
        if (this.scene.isActive()) this.redraw();
      });
    });
    const cmds = [session.text('ui.use'), session.text('ui.drop'), session.text('ui.give')];
    cmds.forEach((label, index) => {
      this.draw.text(24 + index * 140, 196, label, { size: 14, color: index === this.invCmd ? GOLD : MUTED });
      this.draw.zone(20 + index * 140, 192, 130, 22, () => {
        if (this.invCmd !== index) {
          this.invCmd = index;
          this.redraw();
          return;
        }
        this.useInv(session, rows);
        if (this.scene.isActive()) this.redraw();
      });
    });
    const selected = rows[this.invIndex];
    if (selected?.kind === 'item') {
      const def = session.content.items.find((item) => item.id === selected.itemId);
      if (def) this.draw.text(24, 218, session.text(def.descKey), { size: 12, color: MUTED, width: 420 });
    }
  }

  private drawParty(session: Session): void {
    const g = this.draw.gfx();
    g.fillStyle(0x100c0a, 0.55);
    g.fillRect(0, 0, SCREEN_W, HUD_Y);
    panel(g, 12, 12, 456, 236);
    this.draw.text(24, 18, session.text('ui.group'), { size: 16, color: GOLD });
    const rows = this.partyEntries(session);
    if (this.partyIndex >= rows.length) this.partyIndex = 0;
    rows.forEach((row, index) => {
      const y = 44 + index * 22;
      this.draw.text(24, y, row.label, { size: 15, color: index === this.partyIndex ? GOLD : INK, width: 420 });
      this.draw.zone(20, y, 430, 20, () => {
        this.partyIndex = index;
        this.partyInput(session, 'Enter');
        if (this.scene.isActive()) this.redraw();
      });
    });
  }

  private drawNotes(session: Session): void {
    const g = this.draw.gfx();
    g.fillStyle(0x100c0a, 0.55);
    g.fillRect(0, 0, SCREEN_W, HUD_Y);
    panel(g, 12, 12, 456, 236);
    this.draw.text(24, 18, session.text('ui.notes'), { size: 16, color: GOLD });
    const notes = session.state.notesFound;
    if (notes.length === 0) {
      this.draw.text(24, 48, session.text('menu.empty'), { size: 14, color: MUTED });
      return;
    }
    if (this.noteIndex >= notes.length) this.noteIndex = 0;
    notes.forEach((id, index) => {
      const note = session.content.notes.find((entry) => entry.id === id);
      const y = 46 + index * 24;
      this.draw.text(24, y, note ? session.text(note.titleKey) : id, { size: 15, color: index === this.noteIndex ? GOLD : INK });
      this.draw.zone(20, y, 430, 22, () => {
        this.noteIndex = index;
        void session.openNote(id);
      });
    });
  }
}
