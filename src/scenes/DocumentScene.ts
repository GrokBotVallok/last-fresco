import Phaser from 'phaser';
import { sessionOf } from '../ui/registry';
import { hintById } from '../ui/tutorial';
import { GOLD, INK, MUTED, SCREEN_H, SCREEN_W } from '../ui/theme';
import { DrawList, isCancel, isConfirmOrInteract, menuDir, panel } from '../ui/widgets';

const NOTE_W = 160;
const NOTE_H = 200;
const FRESCO_W = SCREEN_W - 160;
const FRESCO_H = 180;

function wrapLines(text: string, maxChars: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    if (paragraph.length === 0) {
      lines.push('');
      continue;
    }
    const words = paragraph.split(/\s+/);
    let line = '';
    for (const word of words) {
      const candidate = line.length === 0 ? word : `${line} ${word}`;
      if (candidate.length <= maxChars) {
        line = candidate;
      } else {
        if (line.length > 0) lines.push(line);
        line = word;
      }
    }
    if (line.length > 0) lines.push(line);
  }
  return lines;
}

export class DocumentScene extends Phaser.Scene {
  private draw = new DrawList(this);
  private scroll = 0;
  private maxScroll = 0;

  constructor() {
    super('Document');
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#0e1116');
    this.scroll = 0;
    this.maxScroll = 0;
    const session = sessionOf(this);
    const doc = session.doc;
    if (!doc) {
      this.scene.stop();
      return;
    }
    const close = () => session.completeDoc();
    session.docKey = (code) => {
      if (isConfirmOrInteract(code) || isCancel(code)) close();
      else {
        const dir = menuDir(code);
        if (dir === 'up' && this.scroll > 0) {
          this.scroll -= 1;
          this.redraw();
        } else if (dir === 'down' && this.scroll < this.maxScroll) {
          this.scroll += 1;
          this.redraw();
        }
      }
    };
    this.events.once('shutdown', () => {
      session.docKey = null;
      this.draw.clear();
    });
    this.redraw();
  }

  private redraw(): void {
    this.draw.clear();
    const session = sessionOf(this);
    const doc = session.doc;
    if (!doc) return;
    const note = session.content.notes.find((entry) => entry.id === doc.id);
    const g = this.draw.gfx();
    g.fillStyle(0x0e1116, 0.72);
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    panel(g, 8, 12, SCREEN_W - 16, SCREEN_H - 24, 0x1c232b, 0.98);
    const titleKey = note?.titleKey ?? doc.id;
    const typeKey = doc.kind === 'fresco' ? 'ui.document_fresco' : 'ui.document_note';
    const bodyKey = doc.kind === 'fresco' && doc.revealed && note?.revealedKey ? note.revealedKey : note?.bodyKey;
    const showTruth = doc.firstRead === true && note?.truth === 1;
    const added = session.state.notesFound.includes(doc.id);

    if (doc.kind === 'note') {
      if (this.textures.exists(doc.id)) {
        const image = this.draw.image(20, 30, doc.id);
        image.setOrigin(0, 0);
        image.setDisplaySize(NOTE_W, NOTE_H);
      } else {
        panel(g, 20, 30, NOTE_W, NOTE_H, 0xe6dcc4, 1);
      }
      const hint = session.peekHint();
      if (hint && hintById(hint.id)?.modes.includes('doc')) {
        this.draw.text(196, 246, hint.text, { size: 8, color: MUTED, width: 260 });
        session.ackHint(hint.id);
      }
      const body = bodyKey ? session.text(bodyKey) : '';
      const lines = wrapLines(body, 22);
      const maxLines = 12;
      this.maxScroll = Math.max(0, lines.length - maxLines);
      if (this.scroll > this.maxScroll) this.scroll = this.maxScroll;
      const visible = lines.slice(this.scroll, this.scroll + maxLines);
      visible.forEach((line, index) => {
        this.draw.text(36, 46 + index * 12, line, {
          size: 10,
          color: '#2a211c',
          width: NOTE_W - 32,
        });
      });
      if (this.maxScroll > 0) {
        const ratio = maxLines / lines.length;
        const top = 46 + (this.scroll / lines.length) * (NOTE_H - 36);
        g.fillStyle(0x9aa394, 0.8);
        g.fillRect(20 + NOTE_W - 6, top, 2, Math.max(12, (NOTE_H - 36) * ratio));
      }
      const x = 196;
      this.drawRightColumn(session, x, 24, 456 - x, titleKey, typeKey, doc.id, added, showTruth);
    } else {
      const imageKey = doc.revealed && doc.id === 'fresco_02' ? 'fresco_02_revealed' : doc.id;
      if (this.textures.exists(imageKey)) {
        const image = this.draw.image(20, 42, imageKey);
        image.setOrigin(0, 0);
        image.setDisplaySize(FRESCO_W, FRESCO_H);
      } else {
        panel(g, 20, 42, FRESCO_W, FRESCO_H, 0x2a211c, 1);
      }
      const x = 348;
      const width = 456 - x;
      const title = this.draw.text(x, 24, session.text(titleKey), { size: 8, color: GOLD, width });
      let y = 24 + Math.max(24, title.height + 6);
      this.draw.text(x, y, session.text(typeKey), { size: 8, color: MUTED });
      y += 12;
      const captionKey = `note.${doc.id}.caption`;
      const caption = session.text(captionKey);
      if (caption !== captionKey) {
        const cap = this.draw.text(x, y, caption, { size: 8, color: MUTED, width });
        y += cap.height + 4;
      }
      if (added) {
        this.draw.text(x, y, session.text('ui.document_added'), { size: 8, color: INK, width });
        y += 12;
      }
      if (showTruth) {
        const badge = this.draw.text(x, y, session.text('ui.truth_plus'), { size: 8, color: GOLD });
        g.lineStyle(1, 0xd9b36a, 0.9);
        g.strokeRect(x - 2, y - 2, badge.width + 8, badge.height + 4);
        y += 16;
      }
      const hint = session.peekHint();
      if (hint && hintById(hint.id)?.modes.includes('doc')) {
        this.draw.text(20, 246, hint.text, { size: 8, color: MUTED, width: SCREEN_W - 40 });
        session.ackHint(hint.id);
      }
      const body = bodyKey ? session.text(bodyKey) : '';
      const lines = wrapLines(body, 16);
      const startY = y + 2;
      const maxLines = 9;
      this.maxScroll = Math.max(0, lines.length - maxLines);
      if (this.scroll > this.maxScroll) this.scroll = this.maxScroll;
      const visible = lines.slice(this.scroll, this.scroll + maxLines);
      visible.forEach((line, index) => {
        this.draw.text(x, startY + index * 12, line, { size: 10, color: INK, width });
      });
      if (this.maxScroll > 0) {
        g.fillStyle(0x9aa394, 0.8);
        const track = maxLines * 12;
        const ratio = maxLines / lines.length;
        g.fillRect(x + width - 4, startY + (this.scroll / lines.length) * track, 2, Math.max(10, track * ratio));
      }
      this.drawCloseButton(session, x, 228, width);
    }
  }

  private drawRightColumn(
    session: ReturnType<typeof sessionOf>,
    x: number,
    y: number,
    width: number,
    titleKey: string,
    typeKey: string,
    docId: string,
    added: boolean,
    showTruth: boolean,
  ): void {
    const title = this.draw.text(x, y, session.text(titleKey), { size: 8, color: GOLD, width });
    let cursor = y + Math.max(24, title.height + 6);
    this.draw.text(x, cursor, session.text(typeKey), { size: 8, color: MUTED });
    cursor += 12;
    const captionKey = `note.${docId}.caption`;
    const captionText = session.text(captionKey);
    if (captionText !== captionKey) {
      const capText = this.draw.text(x, cursor, captionText, { size: 8, color: MUTED, width });
      cursor += capText.height + 4;
    }
    if (added) {
      this.draw.text(x, cursor, session.text('ui.document_added'), { size: 8, color: INK, width });
      cursor += 12;
    }
    if (showTruth) {
      const g = this.draw.gfx();
      const badge = this.draw.text(x, cursor, session.text('ui.truth_plus'), { size: 8, color: GOLD });
      g.lineStyle(1, 0xd9b36a, 0.9);
      g.strokeRect(x - 2, cursor - 2, badge.width + 8, badge.height + 4);
    }
    this.drawCloseButton(session, x, 228, width);
  }

  private drawCloseButton(session: ReturnType<typeof sessionOf>, x: number, y: number, width: number): void {
    const g = this.draw.gfx();
    panel(g, x, y, width, 22, 0x1c232b, 1);
    this.draw.text(x + 6, y + 6, session.text('ui.close'), { size: 9, color: GOLD });
    this.draw.text(x, y + 26, session.text('ui.apply_hint'), { size: 8, color: MUTED, width });
    this.draw.zone(x, y, width, 22, () => session.completeDoc());
  }
}
