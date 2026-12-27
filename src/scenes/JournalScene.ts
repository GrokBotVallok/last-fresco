import Phaser from 'phaser';
import type { Session } from '../core/Session';
import { JOURNAL_LAYOUT as L } from '../ui/modalLayout';
import { audioOf, sessionOf } from '../ui/registry';
import {
  GOLD,
  HINT_FILL,
  INK,
  LINE_FILL,
  MUTED,
  SCREEN_H,
  SCREEN_W,
  STRIP_FILL,
  STRIP_FILL_CSS,
} from '../ui/theme';
import { hintById } from '../ui/tutorial';
import { journalCassettesEnabled, journalModel, type JournalDocView, type JournalModel } from '../ui/views';
import { HoverCursor, hoverMarker, paintHoverChrome } from '../ui/hover';
import { DrawList, isCancel, isConfirmOrInteract, menuDir, panel, toastOverlay } from '../ui/widgets';

export class JournalScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private tab = 0;
  private cursor = 0;
  private playerId: string | null = null;
  private hover = new HoverCursor();

  constructor() {
    super('Journal');
  }

  create(): void {
    this.tab = 0;
    this.cursor = 0;
    this.playerId = null;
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

  private docs(model: JournalModel, tab: number): JournalDocView[] {
    if (tab === 0) return model.notes;
    if (tab === 1) return model.frescoes;
    if (tab === L.cassetteTab) return model.cassettes;
    return [];
  }

  private cassetteTabOpen(session: Session): boolean {
    return journalCassettesEnabled(session.content.manifest.mode);
  }

  private onKey(code: string, session: Session): void {
    const model = journalModel(session.state, session.content, session.i18n);
    if (this.playerId && (isCancel(code) || isConfirmOrInteract(code) || code === 'KeyJ')) {
      this.playerId = null;
      this.redraw(session);
      return;
    }
    if (isCancel(code) || code === 'KeyJ') {
      session.closeScreen();
      return;
    }
    const dir = menuDir(code);
    const lastTab = this.cassetteTabOpen(session) ? L.cassetteTab : 1;
    if (dir === 'left' || dir === 'right') {
      if (this.cassetteTabOpen(session)) {
        this.tab = dir === 'left' ? (this.tab + lastTab) % (lastTab + 1) : (this.tab + 1) % (lastTab + 1);
      } else if (this.tab !== L.stubTab) {
        this.tab = dir === 'left' ? 0 : 1;
      }
      this.cursor = 0;
      audioOf(this).play('sfx_ui_move');
    } else {
      const list = this.docs(model, this.tab);
      if (list.length > 0) {
        if (dir === 'up') this.cursor = (this.cursor - 1 + list.length) % list.length;
        else if (dir === 'down') this.cursor = (this.cursor + 1) % list.length;
        else if (isConfirmOrInteract(code)) {
          const doc = list[this.cursor];
          if (doc) {
            audioOf(this).play('sfx_ui_confirm');
            if (doc.kind === 'cassette') this.listenCassette(session, doc.id);
            else session.openJournalDoc(doc.id);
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
    g.fillStyle(STRIP_FILL, L.backdropAlpha);
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    panel(g, L.panel.x, L.panel.y, L.panel.width, L.panel.height, HINT_FILL, L.panel.alpha);
    this.draw.text(L.title.x, L.title.y, session.text('journal.title'), {
      size: L.title.size,
      color: GOLD,
    });
    const model = journalModel(session.state, session.content, session.i18n);
    const full = session.content.manifest.mode === 'full';
    const truth = session.text(full ? 'journal.truth_max' : 'journal.truth', { n: model.truth });
    const truthText = this.draw.text(SCREEN_W - L.truth.right, L.truth.y, truth, {
      size: L.truth.size,
      color: GOLD,
    });
    truthText.setOrigin(1, 0);
    if (!full) {
      this.draw.text(SCREEN_W - L.truthFull.right, L.truthFull.y, session.text('journal.truth_full', { n: model.truth }), {
        size: L.truthFull.size,
        color: MUTED,
      }).setOrigin(1, 0);
    }

    const tabs = [
      session.text('journal.notes', { n: model.notes.length }),
      session.text('journal.frescoes', { n: model.frescoes.length }),
      session.text('journal.cassettes', { n: model.cassettes.length }),
    ];
    tabs.forEach((label, index) => {
      const x = L.tabs.startX + index * L.tabs.stepX;
      const selected = index === this.tab;
      this.draw.text(x, L.tabs.textY, label, {
        size: L.tabs.size,
        color: selected ? GOLD : index === L.stubTab && !this.cassetteTabOpen(session) ? MUTED : INK,
        width: L.tabs.width,
      });
      paintHoverChrome(g, x, L.tabs.zoneY, L.tabs.zoneWidth, L.tabs.zoneHeight, this.hover.index === index);
      this.draw.zone(
        x,
        L.tabs.zoneY,
        L.tabs.zoneWidth,
        L.tabs.zoneHeight,
        () => {
          if (index === L.stubTab && !this.cassetteTabOpen(session)) return;
          this.tab = index;
          this.cursor = 0;
          this.redraw(session);
        },
        this.hover.bind(index, () => this.redraw(session)),
      );
    });
    g.lineStyle(L.divider.width, LINE_FILL, L.divider.alpha);
    g.lineBetween(L.divider.x1, L.divider.y, L.divider.x2, L.divider.y);

    if (this.playerId) {
      this.drawPlayer(session);
      this.drawClose(session);
      return;
    }
    if (this.tab === L.stubTab && !this.cassetteTabOpen(session)) {
      this.draw.text(L.stub.x, L.stub.y, session.text('journal.cassettes_stub'), {
        size: L.stub.size,
        color: MUTED,
        align: 'center',
        width: L.stub.width,
      }).setOrigin(0.5, 0);
      this.drawClose(session);
      return;
    }
    const list = this.docs(model, this.tab);
    if (list.length === 0) {
      const empty = model.totalFound === 0 ? session.text('journal.empty') : session.text('journal.empty_tab');
      this.draw.text(L.stub.x, L.stub.y, empty, {
        size: L.stub.size,
        color: MUTED,
        align: 'center',
        width: L.stub.width,
      }).setOrigin(0.5, 0);
      this.drawClose(session);
      return;
    }
    if (this.cursor >= list.length) this.cursor = 0;
    list.forEach((doc, index) => {
      const y = L.list.startY + index * L.list.stepY;
      const selected = index === this.cursor;
      const hovered = this.hover.index === 100 + index;
      paintHoverChrome(g, L.list.zoneX, y - L.list.zonePadY, L.list.zoneWidth, L.list.zoneHeight, hovered);
      this.draw.text(L.list.textX, y, `${hoverMarker(hovered, session.settings.contrastFocus)}${doc.title}`, {
        size: L.list.size,
        color: selected ? GOLD : INK,
        width: L.list.width,
      });
      this.draw.zone(
        L.list.zoneX,
        y - L.list.zonePadY,
        L.list.zoneWidth,
        L.list.zoneHeight,
        () => {
          this.cursor = index;
          session.openJournalDoc(doc.id);
        },
        this.hover.bind(100 + index, () => this.redraw(session)),
      );
    });
    const selected = list[this.cursor];
    if (selected) {
      const d = L.detail;
      panel(g, d.panelX, d.panelY, d.panelWidth, d.panelHeight, STRIP_FILL, d.panelAlpha);
      if (selected.kind === 'note') {
        if (this.textures.exists(selected.imageKey)) {
          const img = this.draw.image(d.imageX, d.imageY, selected.imageKey);
          img.setOrigin(0, 0);
          img.setDisplaySize(d.noteImageWidth, d.noteImageHeight);
        }
        this.draw.text(
          d.imageX + d.noteTextOffsetX,
          d.imageY,
          selected.title,
          { size: d.titleSize, color: GOLD, width: d.noteTitleWidth },
        );
        if (selected.truth) {
          this.draw.text(
            d.imageX + d.noteTextOffsetX,
            d.imageY + d.truthOffsetY,
            session.text('ui.truth_plus'),
            { size: d.metaSize, color: GOLD },
          );
        }
        this.draw.text(
          d.imageX + d.noteTextOffsetX,
          d.imageY + d.foundOffsetY,
          session.text('journal.found'),
          { size: d.metaSize, color: MUTED },
        );
      } else if (selected.kind === 'cassette') {
        if (this.textures.exists(selected.imageKey)) {
          const img = this.draw.image(d.imageX, d.imageY, selected.imageKey);
          img.setOrigin(0, 0);
          img.setDisplaySize(d.cassetteImageWidth, d.cassetteImageHeight);
        }
        this.draw.text(d.imageX + d.noteTextOffsetX, d.imageY + d.cassetteTitleOffsetY, selected.title, {
          size: d.titleSize,
          color: GOLD,
          width: d.cassetteBodyWidth,
        });
        this.draw.text(
          d.imageX + d.noteTextOffsetX,
          d.imageY + d.cassetteBodyOffsetY,
          session.text(selected.heard ? 'journal.heard' : 'journal.unheard'),
          { size: d.metaSize, color: selected.heard ? GOLD : MUTED },
        );
        if (selected.truth) {
          this.draw.text(
            d.imageX + d.noteTextOffsetX,
            d.imageY + d.foundOffsetY,
            session.text('ui.truth_plus'),
            { size: d.metaSize, color: GOLD },
          );
        }
      } else {
        if (this.textures.exists(selected.imageKey)) {
          const img = this.draw.image(d.imageX, d.imageY, selected.imageKey);
          img.setOrigin(0, 0);
          img.setDisplaySize(d.frescoImageWidth, d.frescoImageHeight);
        }
        this.draw.text(d.imageX, d.imageY + d.frescoTitleOffsetY, selected.title, {
          size: d.titleSize,
          color: GOLD,
          width: d.frescoTitleWidth,
        });
        if (selected.truth) {
          this.draw.text(
            d.imageX,
            d.imageY + d.frescoTruthOffsetY,
            session.text('ui.truth_plus'),
            { size: d.metaSize, color: GOLD },
          );
        }
      }
      const cassette = selected.kind === 'cassette';
      const openLabel = session.text(cassette ? 'journal.listen' : 'journal.open');
      const openText = this.draw.text(SCREEN_W - (cassette ? d.listenRight : d.openRight), cassette ? d.listenY : d.openY, openLabel, {
        size: cassette ? d.listenSize : d.openSize,
        color: GOLD,
      });
      openText.setOrigin(1, 0);
      this.draw.zone(
        cassette ? d.listenZoneX : d.openZoneX,
        cassette ? d.listenZoneY : d.openZoneY,
        cassette ? d.listenZoneWidth : d.openZoneWidth,
        cassette ? d.listenZoneHeight : d.openZoneHeight,
        () => (cassette ? this.listenCassette(session, selected.id) : session.openJournalDoc(selected.id)),
      );
    }
    this.drawClose(session);
  }

  private listenCassette(session: Session, id: string): void {
    if (!session.listenJournalCassette(id)) {
      this.redraw(session);
      return;
    }
    this.playerId = id;
    this.redraw(session);
  }

  private drawPlayer(session: Session): void {
    const note = session.content.notes.find((entry) => entry.id === this.playerId);
    const d = L.detail;
    this.draw.text(d.imageX, d.imageY, session.text('journal.transcript'), {
      size: d.titleSize,
      color: GOLD,
    });
    this.draw.text(d.imageX, d.imageY + d.cassetteBodyOffsetY, note ? session.text(note.bodyKey) : '', {
      size: L.list.size,
      color: INK,
      width: L.panel.width - d.imageX,
    });
    this.draw.text(d.imageX, d.imageY + d.foundOffsetY + d.cassetteBodyOffsetY, session.text('journal.heard'), {
      size: d.metaSize,
      color: GOLD,
    });
  }

  private drawClose(session: Session): void {
    const f = L.footer;
    const hint = session.peekHint();
    if (hint && hintById(hint.id)?.modes.includes('journal')) {
      this.draw.text(f.hintX, f.y, hint.text, {
        size: f.hintSize,
        color: GOLD,
        width: f.hintWidth,
      });
      session.ackHint(hint.id);
    }
    const close = this.draw.text(SCREEN_W - f.closeRight, f.y, session.text('journal.close'), {
      size: f.closeSize,
      color: MUTED,
    });
    close.setOrigin(1, 0);
    this.draw.zone(f.closeZoneX, f.closeZoneY, f.closeZoneWidth, f.closeZoneHeight, () =>
      session.closeScreen(),
    );
    toastOverlay(this.draw, session.toastText, session.toastUntil);
  }
}
