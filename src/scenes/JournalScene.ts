import Phaser from 'phaser';
import type { Session } from '../core/Session';
import { audioOf, sessionOf } from '../ui/registry';
import { hintById } from '../ui/tutorial';
import { GOLD, INK, MUTED, SCREEN_H, SCREEN_W } from '../ui/theme';
import { journalModel, type JournalDocView, type JournalModel } from '../ui/views';
import { DrawList, isCancel, isConfirmOrInteract, menuDir, panel, toastOverlay } from '../ui/widgets';

export class JournalScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private tab = 0;
  private cursor = 0;

  constructor() {
    super('Journal');
  }

  create(): void {
    this.tab = 0;
    this.cursor = 0;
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

  private docs(model: JournalModel, tab: number): JournalDocView[] {
    if (tab === 0) return model.notes;
    if (tab === 1) return model.frescoes;
    return [];
  }

  private onKey(code: string, session: Session): void {
    const model = journalModel(session.state, session.content, session.i18n);
    if (isCancel(code) || code === 'KeyJ') {
      session.closeScreen();
      return;
    }
    const dir = menuDir(code);
    if (dir === 'left' || dir === 'right') {
      if (this.tab !== 2) {
        this.tab = dir === 'left' ? 0 : 1;
        this.cursor = 0;
        audioOf(this).play('sfx_ui_move');
      }
    } else {
      const list = this.docs(model, this.tab);
      if (list.length > 0) {
        if (dir === 'up') this.cursor = (this.cursor - 1 + list.length) % list.length;
        else if (dir === 'down') this.cursor = (this.cursor + 1) % list.length;
        else if (isConfirmOrInteract(code)) {
          const doc = list[this.cursor];
          if (doc) {
            audioOf(this).play('sfx_ui_confirm');
            session.openJournalDoc(doc.id);
            return;
          }
        }
      }
    }
    if (this.scene.isActive()) this.redraw(session);
  }

  private redraw(session: Session): void {
    this.draw.clear();
    const g = this.draw.gfx();
    g.fillStyle(0x0e1116, 0.85);
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    panel(g, 10, 8, SCREEN_W - 20, SCREEN_H - 16, 0x1c232b, 0.98);
    const title = this.draw.text(20, 14, session.text('journal.title'), { size: 14, color: GOLD });
    void title;
    const model = journalModel(session.state, session.content, session.i18n);
    const truth = session.text('journal.truth', { n: model.truth });
    const truthFull = session.text('journal.truth_full', { n: model.truth });
    const truthText = this.draw.text(SCREEN_W - 20, 14, truth, { size: 8, color: GOLD });
    truthText.setOrigin(1, 0);
    this.draw.text(SCREEN_W - 20, 24, truthFull, { size: 8, color: MUTED }).setOrigin(1, 0);

    const tabs = [
      session.text('journal.notes', { n: model.notes.length }),
      session.text('journal.frescoes', { n: model.frescoes.length }),
      session.text('journal.cassettes', { n: model.cassettes.length }),
    ];
    tabs.forEach((label, index) => {
      const x = 20 + index * 120;
      const selected = index === this.tab;
      this.draw.text(x, 46, label, {
        size: 9,
        color: selected ? GOLD : index === 2 ? MUTED : INK,
        width: 112,
      });
      this.draw.zone(x, 42, 116, 18, () => {
        if (index === 2) return;
        this.tab = index;
        this.cursor = 0;
        this.redraw(session);
      });
    });
    g.lineStyle(1, 0x9aa394, 0.8);
    g.lineBetween(20, 60, SCREEN_W - 20, 60);

    if (this.tab === 2) {
      this.draw.text(SCREEN_W / 2, 116, session.text('journal.cassettes_stub'), {
        size: 10,
        color: MUTED,
        align: 'center',
        width: 360,
      }).setOrigin(0.5, 0);
      this.drawClose(session);
      return;
    }
    const list = this.docs(model, this.tab);
    if (list.length === 0) {
      const empty = model.totalFound === 0 ? session.text('journal.empty') : session.text('journal.empty_tab');
      this.draw.text(SCREEN_W / 2, 116, empty, {
        size: 10,
        color: MUTED,
        align: 'center',
        width: 360,
      }).setOrigin(0.5, 0);
      this.drawClose(session);
      return;
    }
    if (this.cursor >= list.length) this.cursor = 0;
    list.forEach((doc, index) => {
      const y = 72 + index * 22;
      const selected = index === this.cursor;
      this.draw.text(24, y, doc.title, { size: 10, color: selected ? GOLD : INK, width: 196 });
      this.draw.zone(20, y - 2, 204, 20, () => {
        this.cursor = index;
        session.openJournalDoc(doc.id);
      });
    });
    const selected = list[this.cursor];
    if (selected) {
      panel(g, 232, 68, SCREEN_W - 252, 164, 0x0e1116, 0.95);
      const imgX = 240;
      const imgY = 74;
      if (selected.kind === 'note') {
        if (this.textures.exists(selected.imageKey)) {
          const img = this.draw.image(imgX, imgY, selected.imageKey);
          img.setOrigin(0, 0);
          img.setDisplaySize(64, 80);
        }
        this.draw.text(imgX + 74, imgY, selected.title, { size: 9, color: GOLD, width: SCREEN_W - 252 - 86 });
        if (selected.truth) {
          this.draw.text(imgX + 74, imgY + 28, session.text('ui.truth_plus'), { size: 8, color: GOLD });
        }
        this.draw.text(imgX + 74, imgY + 42, session.text('journal.found'), { size: 8, color: MUTED });
      } else {
        if (this.textures.exists(selected.imageKey)) {
          const img = this.draw.image(imgX, imgY, selected.imageKey);
          img.setOrigin(0, 0);
          img.setDisplaySize(112, 63);
        }
        this.draw.text(imgX, imgY + 72, selected.title, { size: 9, color: GOLD, width: SCREEN_W - 260 });
        if (selected.truth) {
          this.draw.text(imgX, imgY + 96, session.text('ui.truth_plus'), { size: 8, color: GOLD });
        }
      }
      const openLabel = session.text('journal.open');
      const openText = this.draw.text(SCREEN_W - 24, 206, openLabel, { size: 10, color: GOLD });
      openText.setOrigin(1, 0);
      this.draw.zone(SCREEN_W - 100, 202, 82, 20, () => session.openJournalDoc(selected.id));
    }
    this.drawClose(session);
  }

  private drawClose(session: Session): void {
    const hint = session.peekHint();
    if (hint && hintById(hint.id)?.modes.includes('journal')) {
      this.draw.text(20, SCREEN_H - 24, hint.text, { size: 8, color: GOLD, width: 330 });
      session.ackHint(hint.id);
    }
    const close = this.draw.text(SCREEN_W - 20, SCREEN_H - 24, session.text('journal.close'), { size: 9, color: MUTED });
    close.setOrigin(1, 0);
    this.draw.zone(SCREEN_W - 100, SCREEN_H - 28, 84, 18, () => session.closeScreen());
    toastOverlay(this.draw, session.toastText, session.toastUntil);
  }
}
