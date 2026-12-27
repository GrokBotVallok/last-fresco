import Phaser from 'phaser';
import {
  CLOSE_H,
  CLOSE_HINT_OFFSET_Y,
  CLOSE_TEXT_INSET_X,
  CLOSE_TEXT_INSET_Y,
  DOC_BACKDROP_ALPHA,
  DOC_BACKDROP_FILL,
  DOC_BACKGROUND,
  DOC_BODY_BOTTOM_GAP,
  DOC_BODY_SIZE,
  DOC_BODY_TOP_GAP,
  DOC_CLOSE_SIZE,
  DOC_COLUMN_Y,
  DOC_FRESCO_FALLBACK_FILL,
  DOC_HINT_GAP,
  DOC_I18N,
  DOC_LABEL_SIZE,
  DOC_LINE_H,
  DOC_NOTE_FALLBACK_FILL,
  DOC_NOTE_TEXT_COLOR,
  DOC_PANEL_ALPHA,
  DOC_PANEL_FILL,
  DOC_PANEL_H,
  DOC_PANEL_W,
  DOC_PANEL_X,
  DOC_PANEL_Y,
  DOC_ROW_GAP,
  DOC_ROW_STEP,
  DOC_SCROLLBAR_FILL,
  DOC_TITLE_GAP,
  DOC_TITLE_MIN_H,
  DOC_TRUTH_BORDER_ALPHA,
  DOC_TRUTH_BORDER_COLOR,
  DOC_TRUTH_BORDER_EXTRA_H,
  DOC_TRUTH_BORDER_EXTRA_W,
  DOC_TRUTH_BORDER_PAD,
  DOC_TRUTH_BORDER_W,
  DOC_TRUTH_STEP,
  FRESCO_COLUMN_W,
  FRESCO_COLUMN_X,
  FRESCO_H,
  FRESCO_REVEALED_IMAGES,
  FRESCO_SCROLL_INSET_RIGHT,
  FRESCO_SCROLL_MIN_H,
  FRESCO_W,
  FRESCO_WRAP_CHARS,
  FRESCO_X,
  FRESCO_Y,
  NOTE_COLUMN_W,
  NOTE_COLUMN_X,
  NOTE_H,
  NOTE_MAX_LINES,
  NOTE_SCROLL_MIN_H,
  NOTE_SCROLL_TRACK_H,
  NOTE_SCROLL_X,
  NOTE_TEXT_W,
  NOTE_TEXT_X,
  NOTE_TEXT_Y,
  NOTE_W,
  NOTE_WRAP_CHARS,
  NOTE_X,
  NOTE_Y,
  SCROLLBAR_ALPHA,
  SCROLLBAR_W,
} from '../documentConfig';
import { sessionOf } from '../ui/registry';
import { hintById } from '../ui/tutorial';
import { GOLD, INK, MUTED, SCREEN_H, SCREEN_W } from '../ui/theme';
import { DrawList, isCancel, isConfirmOrInteract, menuDir, panel } from '../ui/widgets';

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
    this.cameras.main.setBackgroundColor(DOC_BACKGROUND);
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
    g.fillStyle(DOC_BACKDROP_FILL, DOC_BACKDROP_ALPHA);
    g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    panel(g, DOC_PANEL_X, DOC_PANEL_Y, DOC_PANEL_W, DOC_PANEL_H, DOC_PANEL_FILL, DOC_PANEL_ALPHA);
    const titleKey = note?.titleKey ?? doc.id;
    const typeKey = doc.kind === 'fresco' ? DOC_I18N.frescoType : DOC_I18N.noteType;
    const bodyKey = doc.kind === 'fresco' && doc.revealed && note?.revealedKey ? note.revealedKey : note?.bodyKey;
    const showTruth = doc.firstRead === true && note?.truth === 1;
    const added = session.state.notesFound.includes(doc.id);

    if (doc.kind !== 'fresco') {
      if (this.textures.exists(doc.id)) {
        const image = this.draw.image(NOTE_X, NOTE_Y, doc.id);
        image.setOrigin(0, 0);
        image.setDisplaySize(NOTE_W, NOTE_H);
      } else {
        panel(g, NOTE_X, NOTE_Y, NOTE_W, NOTE_H, DOC_NOTE_FALLBACK_FILL, 1);
      }
      const hint = session.peekHint();
      if (hint && hintById(hint.id)?.modes.includes('doc')) {
        this.draw.text(NOTE_X, NOTE_Y + NOTE_H + DOC_HINT_GAP, hint.text, {
          size: DOC_LABEL_SIZE,
          color: MUTED,
          width: NOTE_W,
        });
        session.ackHint(hint.id);
      }
      const body = bodyKey ? session.text(bodyKey) : '';
      const lines = wrapLines(body, NOTE_WRAP_CHARS);
      const maxLines = NOTE_MAX_LINES;
      this.maxScroll = Math.max(0, lines.length - maxLines);
      if (this.scroll > this.maxScroll) this.scroll = this.maxScroll;
      const visible = lines.slice(this.scroll, this.scroll + maxLines);
      visible.forEach((line, index) => {
        this.draw.text(NOTE_TEXT_X, NOTE_TEXT_Y + index * DOC_LINE_H, line, {
          size: DOC_BODY_SIZE,
          color: DOC_NOTE_TEXT_COLOR,
          width: NOTE_TEXT_W,
        });
      });
      if (this.maxScroll > 0) {
        const ratio = maxLines / lines.length;
        const top = NOTE_TEXT_Y + (this.scroll / lines.length) * NOTE_SCROLL_TRACK_H;
        g.fillStyle(DOC_SCROLLBAR_FILL, SCROLLBAR_ALPHA);
        g.fillRect(
          NOTE_SCROLL_X,
          top,
          SCROLLBAR_W,
          Math.max(NOTE_SCROLL_MIN_H, NOTE_SCROLL_TRACK_H * ratio),
        );
      }
      const closeY = NOTE_Y + NOTE_H - CLOSE_H;
      this.drawRightColumn(session, NOTE_COLUMN_X, DOC_COLUMN_Y, NOTE_COLUMN_W, titleKey, typeKey, doc.id, added, showTruth, closeY);
    } else {
      const revealedKey = doc.revealed ? FRESCO_REVEALED_IMAGES[doc.id] : undefined;
      const imageKey = revealedKey ?? doc.id;
      if (this.textures.exists(imageKey)) {
        const image = this.draw.image(FRESCO_X, FRESCO_Y, imageKey);
        image.setOrigin(0, 0);
        image.setDisplaySize(FRESCO_W, FRESCO_H);
      } else {
        panel(g, FRESCO_X, FRESCO_Y, FRESCO_W, FRESCO_H, DOC_FRESCO_FALLBACK_FILL, 1);
      }
      const x = FRESCO_COLUMN_X;
      const width = FRESCO_COLUMN_W;
      const title = this.draw.text(x, DOC_COLUMN_Y, session.text(titleKey), {
        size: DOC_LABEL_SIZE,
        color: GOLD,
        width,
      });
      let y = DOC_COLUMN_Y + Math.max(DOC_TITLE_MIN_H, title.height + DOC_TITLE_GAP);
      this.draw.text(x, y, session.text(typeKey), { size: DOC_LABEL_SIZE, color: MUTED });
      y += DOC_ROW_STEP;
      const captionKey = `${DOC_I18N.captionPrefix}${doc.id}${DOC_I18N.captionSuffix}`;
      const caption = session.text(captionKey);
      if (caption !== captionKey) {
        const cap = this.draw.text(x, y, caption, { size: DOC_LABEL_SIZE, color: MUTED, width });
        y += cap.height + DOC_ROW_GAP;
      }
      if (added) {
        const addedText = this.draw.text(x, y, session.text(DOC_I18N.added), {
          size: DOC_LABEL_SIZE,
          color: INK,
          width,
        });
        y += Math.max(DOC_ROW_STEP, addedText.height + DOC_ROW_GAP);
      }
      if (showTruth) {
        const badge = this.draw.text(x, y, session.text(DOC_I18N.truth), { size: DOC_LABEL_SIZE, color: GOLD });
        g.lineStyle(DOC_TRUTH_BORDER_W, DOC_TRUTH_BORDER_COLOR, DOC_TRUTH_BORDER_ALPHA);
        g.strokeRect(
          x - DOC_TRUTH_BORDER_PAD,
          y - DOC_TRUTH_BORDER_PAD,
          badge.width + DOC_TRUTH_BORDER_EXTRA_W,
          badge.height + DOC_TRUTH_BORDER_EXTRA_H,
        );
        y += DOC_TRUTH_STEP;
      }
      const hint = session.peekHint();
      if (hint && hintById(hint.id)?.modes.includes('doc')) {
        this.draw.text(FRESCO_X, FRESCO_Y + FRESCO_H + DOC_HINT_GAP, hint.text, {
          size: DOC_LABEL_SIZE,
          color: MUTED,
          width: FRESCO_W,
        });
        session.ackHint(hint.id);
      }
      const body = bodyKey ? session.text(bodyKey) : '';
      const lines = wrapLines(body, FRESCO_WRAP_CHARS);
      const startY = y + DOC_BODY_TOP_GAP;
      const closeY = FRESCO_Y + FRESCO_H - CLOSE_H;
      const maxLines = Math.max(1, Math.floor((closeY - DOC_BODY_BOTTOM_GAP - startY) / DOC_LINE_H));
      this.maxScroll = Math.max(0, lines.length - maxLines);
      if (this.scroll > this.maxScroll) this.scroll = this.maxScroll;
      const visible = lines.slice(this.scroll, this.scroll + maxLines);
      visible.forEach((line, index) => {
        this.draw.text(x, startY + index * DOC_LINE_H, line, { size: DOC_BODY_SIZE, color: INK, width });
      });
      if (this.maxScroll > 0) {
        g.fillStyle(DOC_SCROLLBAR_FILL, SCROLLBAR_ALPHA);
        const track = maxLines * DOC_LINE_H;
        const ratio = maxLines / lines.length;
        g.fillRect(
          x + width - FRESCO_SCROLL_INSET_RIGHT,
          startY + (this.scroll / lines.length) * track,
          SCROLLBAR_W,
          Math.max(FRESCO_SCROLL_MIN_H, track * ratio),
        );
      }
      this.drawCloseButton(session, x, closeY, width);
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
    closeY: number,
  ): void {
    const title = this.draw.text(x, y, session.text(titleKey), { size: DOC_LABEL_SIZE, color: GOLD, width });
    let cursor = y + Math.max(DOC_TITLE_MIN_H, title.height + DOC_TITLE_GAP);
    this.draw.text(x, cursor, session.text(typeKey), { size: DOC_LABEL_SIZE, color: MUTED });
    cursor += DOC_ROW_STEP;
    const captionKey = `${DOC_I18N.captionPrefix}${docId}${DOC_I18N.captionSuffix}`;
    const captionText = session.text(captionKey);
    if (captionText !== captionKey) {
      const capText = this.draw.text(x, cursor, captionText, { size: DOC_LABEL_SIZE, color: MUTED, width });
      cursor += capText.height + DOC_ROW_GAP;
    }
    if (added) {
      const addedText = this.draw.text(x, cursor, session.text(DOC_I18N.added), {
        size: DOC_LABEL_SIZE,
        color: INK,
        width,
      });
      cursor += Math.max(DOC_ROW_STEP, addedText.height + DOC_ROW_GAP);
    }
    if (showTruth) {
      const g = this.draw.gfx();
      const badge = this.draw.text(x, cursor, session.text(DOC_I18N.truth), { size: DOC_LABEL_SIZE, color: GOLD });
      g.lineStyle(DOC_TRUTH_BORDER_W, DOC_TRUTH_BORDER_COLOR, DOC_TRUTH_BORDER_ALPHA);
      g.strokeRect(
        x - DOC_TRUTH_BORDER_PAD,
        cursor - DOC_TRUTH_BORDER_PAD,
        badge.width + DOC_TRUTH_BORDER_EXTRA_W,
        badge.height + DOC_TRUTH_BORDER_EXTRA_H,
      );
    }
    this.drawCloseButton(session, x, closeY, width);
  }

  private drawCloseButton(session: ReturnType<typeof sessionOf>, x: number, y: number, width: number): void {
    const g = this.draw.gfx();
    panel(g, x, y, width, CLOSE_H, DOC_PANEL_FILL, 1);
    this.draw.text(x + CLOSE_TEXT_INSET_X, y + CLOSE_TEXT_INSET_Y, session.text(DOC_I18N.close), {
      size: DOC_CLOSE_SIZE,
      color: GOLD,
    });
    this.draw.text(x, y + CLOSE_HINT_OFFSET_Y, session.text(DOC_I18N.applyHint), {
      size: DOC_LABEL_SIZE,
      color: MUTED,
      width,
    });
    this.draw.zone(x, y, width, CLOSE_H, () => session.completeDoc());
  }
}
