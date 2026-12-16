import Phaser from 'phaser';
import { activeGroup, heroById } from '../core/state';
import { carriedItems } from '../systems/InventorySystem';
import { sessionOf } from '../ui/registry';
import { GOLD, INK, MUTED } from '../ui/theme';
import { DrawList, isConfirm, panel } from '../ui/widgets';

export class DocumentScene extends Phaser.Scene {
  private draw = new DrawList(this);

  constructor() {
    super('Document');
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#100c0a');
    const session = sessionOf(this);
    const doc = session.doc;
    if (!doc) {
      this.scene.stop();
      return;
    }
    const close = () => session.completeDoc();
    session.docKey = (code) => {
      if (isConfirm(code) || code === 'Escape' || code === 'KeyE') close();
    };
    this.events.once('shutdown', () => {
      session.docKey = null;
      this.draw.clear();
    });
    const g = this.draw.gfx();
    g.fillStyle(0x100c0a, 1);
    g.fillRect(0, 0, 480, 320);
    panel(g, 8, 8, 300, 304, 0x1a1410, 1);
    panel(g, 316, 8, 156, 304, 0x140e0c, 1);
    const note = session.content.notes.find((entry) => entry.id === doc.id);
    const title = note ? session.text(note.titleKey) : doc.id;
    this.draw.text(20, 16, title, { size: 16, color: GOLD, width: 276 });
    if (doc.kind === 'fresco') {
      const key = doc.revealed ? `${doc.id}_revealed` : doc.id;
      if (this.textures.exists(key)) {
        const image = this.draw.image(24, 42, key);
        image.setOrigin(0, 0);
        image.setDisplaySize(192, 128);
      }
    } else if (doc.kind === 'note' && note?.image) {
      const key = this.textures.exists(doc.id) ? doc.id : note.image;
      if (this.textures.exists(key)) {
        const image = this.draw.image(20, 44, key);
        image.setOrigin(0, 0);
        image.setDisplaySize(140, 175);
      }
    }
    const bodyKey = doc.kind === 'fresco' && doc.revealed && note?.revealedKey ? note.revealedKey : note?.bodyKey;
    const top = doc.kind === 'fresco' ? 180 : 44;
    const bodyX = doc.kind === 'note' ? 168 : 20;
    const bodyWidth = doc.kind === 'note' ? 132 : 276;
    if (bodyKey) this.draw.text(bodyX, top, session.text(bodyKey), { size: 13, color: INK, width: bodyWidth });
    this.draw.text(328, 16, session.text('ui.inventory'), { size: 14, color: GOLD });
    const group = activeGroup(session.state);
    let y = 42;
    if (group) {
      for (const heroId of group.members) {
        const hero = heroById(session.state, heroId);
        for (const itemId of carriedItems(hero)) {
          const def = session.content.items.find((item) => item.id === itemId);
          const icon = this.draw.image(338, y + 8, 'icons', def?.icon ?? 0);
          icon.setOrigin(0, 0.5);
          this.draw.text(358, y, session.itemName(itemId), { size: 11, color: INK, width: 100 });
          y += 22;
          if (y > 270) break;
        }
      }
    }
    this.draw.text(328, 286, session.text('ui.close'), { size: 13, color: MUTED });
    this.draw.zone(316, 278, 156, 28, close);
    this.draw.zone(8, 8, 300, 304, close);
  }
}
