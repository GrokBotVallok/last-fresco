import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve('public');
const W = 24;
const H = 16;

function hash(x, y, s = 0) {
  let n = (x * 374761393 + y * 668265263 + s * 1274126177) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function pngBuffer(img) {
  const stride = img.w * 4;
  const raw = Buffer.alloc((stride + 1) * img.h);
  for (let y = 0; y < img.h; y += 1) {
    raw[y * (stride + 1)] = 0;
    img.data.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(img.w, 0);
  ihdr.writeUInt32BE(img.h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

function rgba(hex, a = 255) {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
}

class Img {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.data = Buffer.alloc(w * h * 4);
  }

  px(x, y, color) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const c = typeof color === 'string' ? rgba(color) : color;
    const i = (y * this.w + x) * 4;
    const srcA = c[3] / 255;
    if (srcA >= 1 || this.data[i + 3] === 0) {
      this.data[i] = c[0];
      this.data[i + 1] = c[1];
      this.data[i + 2] = c[2];
      this.data[i + 3] = c[3];
      return;
    }
    const dstA = this.data[i + 3] / 255;
    const outA = srcA + dstA * (1 - srcA);
    this.data[i] = Math.round((c[0] * srcA + this.data[i] * dstA * (1 - srcA)) / outA);
    this.data[i + 1] = Math.round((c[1] * srcA + this.data[i + 1] * dstA * (1 - srcA)) / outA);
    this.data[i + 2] = Math.round((c[2] * srcA + this.data[i + 2] * dstA * (1 - srcA)) / outA);
    this.data[i + 3] = Math.round(outA * 255);
  }

  rect(x, y, w, h, color) {
    for (let yy = 0; yy < h; yy += 1) for (let xx = 0; xx < w; xx += 1) this.px(x + xx, y + yy, color);
  }

  save(file) {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, pngBuffer(this));
  }
}

function tile(id, draw) {
  const img = tiles;
  const ox = (id % 8) * 16;
  const oy = Math.floor(id / 8) * 16;
  draw(ox, oy);
}

const tiles = new Img(128, 64);

function tealFloor(ox, oy, mode) {
  tiles.rect(ox, oy, 16, 16, '#1b6862');
  tiles.rect(ox, oy, 16, 1, '#0e3f3c');
  tiles.rect(ox, oy, 1, 16, '#0e3f3c');
  tiles.rect(ox + 15, oy, 1, 16, '#248078');
  for (let y = 2; y < 15; y += 1) {
    for (let x = 2; x < 15; x += 1) {
      const n = hash(ox + x, oy + y, mode + 4);
      if (n > 0.78) tiles.px(ox + x, oy + y, n > 0.9 ? '#145650' : '#2a7d76');
    }
  }
  if (mode === 1) {
    const crack = '#d9c7a2';
    for (const [x, y] of [[3, 8], [4, 8], [5, 9], [6, 9], [7, 8], [8, 7], [9, 7]]) tiles.px(ox + x, oy + y, crack);
  }
  if (mode === 2) {
    tiles.rect(ox + 5, oy + 6, 4, 3, '#6d4a3a');
    tiles.px(ox + 4, oy + 7, '#8a6248');
    tiles.px(ox + 9, oy + 8, '#4a3028');
  }
}

function woodFloor(ox, oy, dark) {
  const base = dark ? '#3a2618' : '#5a3b24';
  tiles.rect(ox, oy, 16, 16, base);
  for (let x = 0; x < 16; x += 4) tiles.rect(ox + x, oy, 1, 16, '#2a1a10');
  tiles.rect(ox, oy + 15, 16, 1, '#6b4a2e');
}

tile(0, (x, y) => tealFloor(x, y, 0));
tile(1, (x, y) => tealFloor(x, y, 1));
tile(2, (x, y) => tealFloor(x, y, 2));
tile(3, (x, y) => woodFloor(x, y, false));
tile(4, (x, y) => woodFloor(x, y, true));
tile(5, (x, y) => {
  tiles.rect(x, y, 16, 16, '#6e2a2e');
  tiles.rect(x + 1, y + 1, 14, 14, '#8a3a36');
  tiles.rect(x + 2, y + 2, 12, 1, '#d7b15a');
  tiles.rect(x + 2, y + 13, 12, 1, '#d7b15a');
  tiles.rect(x + 2, y + 2, 1, 12, '#d7b15a');
  tiles.rect(x + 13, y + 2, 1, 12, '#d7b15a');
});
tile(6, (x, y) => {
  tiles.rect(x, y, 16, 16, '#5c4a3e');
  tiles.rect(x, y, 16, 3, '#32241e');
  tiles.rect(x, y + 3, 16, 1, '#8a7262');
  tiles.rect(x + 2, y + 7, 3, 2, '#7d6758');
  tiles.px(x + 11, y + 10, '#2a201a');
  tiles.px(x + 12, y + 10, '#2a201a');
  tiles.px(x + 12, y + 11, '#2a201a');
  tiles.px(x + 6, y + 13, '#cbb59a');
});
tile(7, (x, y) => {
  tiles.rect(x, y, 16, 16, '#4e3f36');
  tiles.rect(x, y, 16, 3, '#2c201b');
  tiles.rect(x + 8, y + 6, 5, 4, '#6a5648');
  tiles.px(x + 3, y + 12, '#1c1410');
  tiles.px(x + 4, y + 12, '#1c1410');
});
tile(8, (x, y) => {
  tiles.rect(x, y, 16, 16, '#5c4a3e');
  tiles.rect(x, y, 16, 3, '#32241e');
  tiles.rect(x + 3, y + 5, 10, 8, '#142026');
  tiles.rect(x + 7, y + 5, 1, 8, '#6a5848');
  tiles.rect(x + 3, y + 8, 10, 1, '#6a5848');
  tiles.px(x + 5, y + 6, '#d7e2ea');
});
tile(9, (x, y) => {
  tiles.rect(x, y, 16, 16, '#1b6862');
  tiles.rect(x + 3, y + 2, 10, 12, '#6a6258');
  tiles.rect(x + 4, y + 3, 2, 10, '#8a8278');
  tiles.rect(x + 2, y + 13, 12, 2, '#3a322c');
});
tile(10, (x, y) => {
  tiles.rect(x, y, 16, 16, '#5a3b24');
  tiles.rect(x + 2, y + 3, 12, 8, '#7a5232');
  tiles.rect(x + 2, y + 3, 12, 1, '#c4a15a');
  tiles.px(x + 3, y + 12, '#2a1a10');
  tiles.px(x + 12, y + 12, '#2a1a10');
});
tile(11, (x, y) => {
  tiles.rect(x, y, 16, 16, '#3a2618');
  const books = ['#8a3030', '#2a4060', '#6a5a28', '#1f5a48', '#704060', '#8a3030'];
  for (let i = 0; i < 6; i += 1) tiles.rect(x + 2 + i * 2, y + 2, 2, 5, books[i]);
  for (let i = 0; i < 6; i += 1) tiles.rect(x + 2 + i * 2, y + 9, 2, 5, books[5 - i]);
});
tile(12, (x, y) => {
  tiles.rect(x, y, 16, 16, '#4a301c');
  tiles.rect(x + 2, y + 1, 5, 14, '#6b4428');
  tiles.rect(x + 9, y + 1, 5, 14, '#6b4428');
  tiles.rect(x + 7, y + 1, 2, 14, '#1a120e');
  tiles.px(x + 6, y + 8, '#e2b14a');
  tiles.px(x + 10, y + 8, '#e2b14a');
});
tile(13, (x, y) => {
  tiles.rect(x, y, 16, 16, '#1a1412');
  tiles.rect(x + 2, y + 1, 5, 14, '#2c241e');
  tiles.rect(x + 9, y + 2, 5, 12, '#241c18');
  tiles.px(x + 4, y + 6, '#e07030');
  tiles.px(x + 11, y + 10, '#a84820');
  tiles.px(x + 7, y + 4, '#3a3028');
});
tile(15, (x, y) => {
  tiles.rect(x, y, 16, 16, '#2a241e');
  for (let i = 0; i < 4; i += 1) {
    tiles.rect(x + 1, y + 1 + i * 4, 14 - i, 3, i % 2 ? '#6a5438' : '#8a6a44');
  }
  tiles.px(x + 12, y + 2, '#e8d2a0');
});
tile(16, (x, y) => {
  tiles.rect(x, y, 16, 16, '#5c4a3e');
  tiles.rect(x + 2, y + 3, 12, 11, '#d7c4a4');
  tiles.rect(x + 3, y + 4, 4, 6, '#6a3038');
  tiles.rect(x + 8, y + 4, 5, 6, '#3a4a58');
  tiles.rect(x + 6, y + 8, 4, 4, '#c4a15a');
  tiles.px(x + 5, y + 6, '#1a120e');
});
tile(17, (x, y) => {
  tiles.rect(x, y, 16, 16, '#1b6862');
  tiles.rect(x + 4, y + 10, 8, 4, '#4a4038');
  tiles.rect(x + 6, y + 4, 4, 6, '#d9d0c4');
  tiles.rect(x + 5, y + 2, 6, 3, '#efe8dc');
  tiles.px(x + 6, y + 3, '#1a120e');
  tiles.px(x + 9, y + 3, '#1a120e');
});
tile(18, (x, y) => {
  tiles.rect(x, y, 16, 16, '#6a382e');
  for (let row = 0; row < 4; row += 1) {
    const shift = row % 2 ? 4 : 0;
    for (let col = -1; col < 4; col += 1) tiles.rect(x + shift + col * 8, y + row * 4, 7, 3, '#7a4638');
  }
});
tile(19, (x, y) => {
  tiles.rect(x, y, 16, 16, '#1b6862');
  tiles.rect(x + 2, y + 8, 6, 5, '#6a6258');
  tiles.rect(x + 7, y + 5, 5, 7, '#4a4440');
  tiles.rect(x + 4, y + 10, 8, 3, '#2e2a26');
  tiles.px(x + 9, y + 7, '#d7c4a4');
});
tile(20, (x, y) => tealFloor(x, y, 3));
tile(21, (x, y) => tealFloor(x, y, 5));

tiles.save(path.join(root, 'tilesets/mansion.png'));

function person(img, ox, oy, pal, dir) {
  const { skin, hair, coat, trim, pants, shoe, mark } = pal;
  const put = (x, y, c) => img.px(ox + x, oy + y, c);
  const box = (x, y, w, h, c) => {
    for (let yy = 0; yy < h; yy += 1) for (let xx = 0; xx < w; xx += 1) put(x + xx, y + yy, c);
  };
  if (dir === 's' || dir === 'n') {
    box(5, 2, 6, 3, hair);
    if (dir === 's') box(5, 5, 6, 4, skin);
    else box(5, 4, 6, 5, hair);
    if (dir === 's') {
      put(6, 6, '#1a120e');
      put(9, 6, '#1a120e');
      put(7, 8, '#b56a5c');
    }
    box(4, 9, 8, 8, coat);
    if (mark === 'tie') box(7, 10, 2, 5, trim);
    if (mark === 'cross') {
      box(7, 11, 2, 3, trim);
      put(6, 12, trim);
      put(9, 12, trim);
    }
    if (mark === 'camera') {
      box(10, 10, 4, 3, '#161616');
      put(11, 11, '#9bb');
    }
    if (mark === 'can') box(1, 10, 3, 5, '#8a9094');
    if (mark === 'key') put(3, 12, trim);
    box(5, 17, 2, 4, pants);
    box(9, 17, 2, 4, pants);
    box(5, 21, 2, 2, shoe);
    box(9, 21, 2, 2, shoe);
    if (dir === 'n' && mark === 'camera') box(10, 10, 4, 3, '#161616');
    if (dir === 'n' && mark === 'can') box(6, 10, 4, 5, '#8a9094');
  } else {
    const flip = dir === 'e';
    const p = (x, y, c) => put(flip ? 15 - x : x, y, c);
    const b = (x, y, w, h, c) => {
      for (let yy = 0; yy < h; yy += 1) for (let xx = 0; xx < w; xx += 1) p(x + xx, y + yy, c);
    };
    b(5, 2, 5, 3, hair);
    b(5, 5, 5, 4, skin);
    p(8, 6, '#1a120e');
    b(4, 9, 7, 8, coat);
    if (mark === 'tie') b(6, 10, 2, 4, trim);
    if (mark === 'cross') {
      b(6, 11, 2, 3, trim);
      p(5, 12, trim);
    }
    if (mark === 'camera') b(8, 10, 4, 3, '#161616');
    if (mark === 'can') b(2, 11, 3, 4, '#8a9094');
    b(6, 17, 3, 4, pants);
    b(6, 21, 3, 2, shoe);
    b(3, 12, 2, 5, skin);
  }
}

const heroes = new Img(64, 120);
const pals = [
  { skin: '#e0b394', hair: '#1a120e', coat: '#2a3038', trim: '#c4a15a', pants: '#1c2026', shoe: '#111', mark: 'tie' },
  { skin: '#e7c2a4', hair: '#3a2418', coat: '#6a7344', trim: '#d7d2c4', pants: '#3e3428', shoe: '#24180f', mark: 'can' },
  { skin: '#f0c8ad', hair: '#1b1b1b', coat: '#f4f0e6', trim: '#9c2b2b', pants: '#f4f0e6', shoe: '#f7f7f7', mark: 'cross' },
  { skin: '#d7a884', hair: '#241610', coat: '#4d5a3a', trim: '#c8c2b4', pants: '#2c241c', shoe: '#16120e', mark: 'camera' },
  { skin: '#efc3a6', hair: '#5a331f', coat: '#7a4e3a', trim: '#e2b14a', pants: '#3a2a24', shoe: '#1a120e', mark: 'key' },
];
for (let i = 0; i < pals.length; i += 1) {
  person(heroes, 0, i * 24, pals[i], 's');
  person(heroes, 16, i * 24, pals[i], 'w');
  person(heroes, 32, i * 24, pals[i], 'e');
  person(heroes, 48, i * 24, pals[i], 'n');
}
heroes.save(path.join(root, 'art/sprites/heroes.png'));

function portrait(img, ox, pal) {
  img.rect(ox, 0, 32, 40, '#1a1412');
  img.rect(ox + 6, 16, 20, 18, pal.coat);
  img.rect(ox + 8, 6, 16, 16, pal.skin);
  img.rect(ox + 7, 4, 18, 6, pal.hair);
  img.rect(ox + 8, 2, 16, 4, pal.hair);
  img.px(ox + 12, 13, '#1a120e');
  img.px(ox + 19, 13, '#1a120e');
  img.rect(ox + 14, 16, 4, 1, '#a85a52');
  if (pal.mark === 'cross') {
    img.rect(ox + 15, 24, 2, 4, pal.trim);
    img.px(ox + 14, 25, pal.trim);
    img.px(ox + 17, 25, pal.trim);
  }
  if (pal.mark === 'tie') img.rect(ox + 15, 22, 2, 6, pal.trim);
  if (pal.mark === 'camera') img.rect(ox + 20, 22, 6, 5, '#161616');
  if (pal.mark === 'can') img.rect(ox + 4, 22, 4, 8, '#8a9094');
  if (pal.mark === 'key') img.px(ox + 8, 26, pal.trim);
}

const portraits = new Img(160, 40);
pals.forEach((pal, i) => portrait(portraits, i * 32, pal));
portraits.save(path.join(root, 'art/portraits.png'));

const icons = new Img(96, 16);
function icon(i, draw) {
  draw(i * 16, 0);
}
icon(0, (x, y) => {
  icons.rect(x + 7, y + 2, 3, 4, '#c0c4c8');
  icons.rect(x + 6, y + 6, 5, 7, '#9aa0a6');
  icons.px(x + 8, y + 1, '#e07030');
  icons.px(x + 8, y + 2, '#ffd090');
});
icon(1, (x, y) => {
  icons.rect(x + 2, y + 4, 12, 8, '#f4f0e6');
  icons.rect(x + 6, y + 6, 4, 4, '#9c2b2b');
  icons.rect(x + 7, y + 5, 2, 6, '#9c2b2b');
});
icon(2, (x, y) => {
  icons.rect(x + 2, y + 5, 10, 7, '#2a2a2a');
  icons.rect(x + 10, y + 7, 4, 3, '#3a3a3a');
  icons.rect(x + 4, y + 7, 4, 4, '#88a');
  icons.px(x + 5, y + 8, '#def');
});
icon(3, (x, y) => {
  icons.rect(x + 3, y + 8, 10, 2, '#c4a15a');
  icons.rect(x + 11, y + 6, 2, 2, '#c4a15a');
  icons.rect(x + 11, y + 10, 2, 2, '#c4a15a');
  icons.px(x + 4, y + 7, '#e2b14a');
});
icon(4, (x, y) => {
  icons.rect(x + 3, y + 3, 6, 10, '#8a9094');
  icons.rect(x + 8, y + 6, 5, 3, '#5c6468');
  icons.rect(x + 4, y + 4, 4, 3, '#d0d4d8');
  icons.px(x + 12, y + 7, '#e07030');
});
icon(5, (x, y) => {
  icons.rect(x + 3, y + 3, 10, 10, '#f7f3ea');
  icons.rect(x + 7, y + 4, 2, 8, '#d0c8b8');
  icons.px(x + 5, y + 6, '#e8d8d0');
});
icons.save(path.join(root, 'art/icons.png'));

function monster(w, h, draw, file) {
  const img = new Img(w, h);
  draw(img);
  img.save(path.join(root, 'art/sprites', file));
}

monster(48, 40, (img) => {
  img.rect(8, 16, 32, 16, '#2a2422');
  img.rect(12, 10, 24, 14, '#3a3028');
  img.rect(6, 20, 10, 8, '#241e1c');
  img.px(18, 16, '#e07030');
  img.px(28, 16, '#e07030');
  img.px(22, 22, '#ffb060');
  img.rect(16, 28, 16, 6, '#1a1614');
}, 'soot.png');

monster(40, 48, (img) => {
  img.rect(16, 4, 8, 36, '#d7e4ea');
  img.rect(8, 14, 24, 8, '#c5d4dc');
  img.rect(12, 8, 6, 20, '#9fb4c0');
  img.rect(22, 18, 8, 16, '#eef6f8');
  img.px(18, 20, '#1a120e');
  img.px(24, 28, '#8aa');
}, 'shard.png');

monster(48, 56, (img) => {
  for (let y = 6; y < 50; y += 1) {
    const x = 20 + Math.round(Math.sin(y * 0.45) * 6);
    img.px(x, y, rgba('#d5e4e2', 180));
    img.px(x + 1, y, rgba('#f4fffc', 120));
    img.px(x - 4, y + 1, rgba('#9bb', 90));
  }
  img.px(22, 16, rgba('#1a120e', 200));
  img.px(28, 16, rgba('#1a120e', 200));
}, 'draft.png');

monster(64, 96, (img) => {
  img.rect(20, 10, 24, 18, '#d9cbb6');
  img.rect(16, 28, 32, 40, '#cbbba4');
  img.rect(18, 68, 10, 22, '#b7a890');
  img.rect(36, 68, 10, 22, '#b7a890');
  for (let y = 20; y < 80; y += 6) img.rect(22, y, 20, 1, '#7a4034');
  img.rect(26, 16, 12, 6, '#2a2420');
  img.px(29, 18, '#e8d8c0');
  img.px(34, 18, '#e8d8c0');
  img.rect(28, 36, 8, 10, '#6a382e');
  img.px(40, 40, '#e2b14a');
}, 'walled.png');

monster(16, 16, (img) => {
  img.px(4, 10, '#d7e6ea');
  img.px(5, 9, '#eef8f8');
  img.px(8, 11, '#c5d4dc');
  img.px(9, 10, '#f4ffff');
  img.px(11, 12, '#9bb');
  img.px(6, 13, '#d7e6ea');
  img.px(12, 8, '#eef8f8');
}, 'glass.png');

function fresco(revealed, gallery) {
  const img = new Img(192, 128);
  img.rect(0, 0, 192, 128, '#3a2c26');
  img.rect(6, 6, 180, 116, '#6a5346');
  img.rect(10, 10, 172, 108, '#e6d3b4');
  for (let i = 0; i < 80; i += 1) {
    const x = 12 + Math.floor(hash(i, 2, revealed ? 9 : 3) * 168);
    const y = 12 + Math.floor(hash(i, 5, 4) * 100);
    img.px(x, y, '#c3ad8e');
  }
  if (!gallery) {
    img.rect(28, 36, 28, 40, '#6a3038');
    img.rect(34, 28, 16, 14, '#3a2418');
    img.rect(36, 40, 12, 12, '#e0b394');
    img.px(39, 44, '#1a120e');
    img.px(45, 44, '#1a120e');
    img.rect(78, 48, 30, 34, '#d7c4a4');
    img.rect(84, 36, 18, 16, '#efe8dc');
    img.rect(86, 30, 14, 10, '#f4f0e6');
    img.rect(118, 34, 36, 46, '#6a5340');
    img.rect(126, 24, 20, 16, '#4a301c');
    img.rect(128, 38, 16, 12, '#d7a884');
    img.px(132, 42, '#1a120e');
    img.px(140, 42, '#1a120e');
  } else {
    img.rect(30, 28, 130, 70, '#cbb89a');
    img.rect(48, 40, 40, 40, '#6a3038');
    img.rect(96, 36, 46, 48, '#3a4a58');
  }
  img.rect(14, 14, 40, 2, '#8a7050');
  img.rect(140, 100, 30, 2, '#8a7050');
  if (revealed) {
    img.rect(70, 24, 28, 70, '#2a241e');
    img.rect(74, 40, 8, 16, '#e6d3b4');
    img.px(76, 44, '#1a120e');
    for (let i = 0; i < 18; i += 1) {
      img.px(20 + i * 8, 20 + (i % 3) * 2, '#e2b14a');
      img.px(24 + i * 7, 100 - (i % 4), '#e2b14a');
    }
    img.rect(18, 108, 70, 2, '#6a382e');
  }
  return img;
}

fresco(false, false).save(path.join(root, 'art/frescoes/hall.png'));
fresco(true, false).save(path.join(root, 'art/frescoes/hall_revealed.png'));
fresco(false, true).save(path.join(root, 'art/frescoes/gallery.png'));
fresco(true, true).save(path.join(root, 'art/frescoes/gallery_revealed.png'));

const WALK = new Set(['.', ',', ';', 'w', 'r', 'd', 'x', 'u']);
const GROUND = { '.': 0, ',': 1, ';': 2, w: 3, r: 5, d: 12, x: 13, u: 15 };
const WALL = { '#': 6, W: 8, F: 16, P: 9, T: 10, B: 11, S: 17, R: 19, '=': 18 };

function blank(floorChar) {
  const rows = [];
  for (let y = 0; y < H; y += 1) {
    const row = [];
    for (let x = 0; x < W; x += 1) {
      const border = x === 0 || y === 0 || x === W - 1 || y === H - 1;
      row.push(border ? '#' : floorChar);
    }
    rows.push(row);
  }
  return rows;
}

function crack(rows, seed) {
  for (let y = 1; y < H - 1; y += 1) {
    for (let x = 1; x < W - 1; x += 1) {
      if (rows[y][x] !== '.' && rows[y][x] !== 'w') continue;
      const n = hash(x, y, seed);
      if (rows[y][x] === '.' && n > 0.9) rows[y][x] = ',';
      else if (rows[y][x] === '.' && n > 0.84) rows[y][x] = ';';
    }
  }
}

function reach(rows, blocks, from) {
  const seen = new Set();
  const queue = [from];
  while (queue.length) {
    const [x, y] = queue.pop();
    const key = `${x},${y}`;
    if (seen.has(key)) continue;
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    if (!WALK.has(rows[y][x])) continue;
    if (blocks.has(key)) continue;
    seen.add(key);
    queue.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  return seen;
}

function makeObject(id, name, type, x, y, extra = {}) {
  const properties = [
    { name: 'tileX', type: 'int', value: x },
    { name: 'tileY', type: 'int', value: y },
  ];
  if (extra.untilFlag) properties.push({ name: 'untilFlag', type: 'string', value: extra.untilFlag });
  if (extra.trigger) properties.push({ name: 'trigger', type: 'string', value: extra.trigger });
  return {
    id,
    name,
    type,
    x: x * 16,
    y: y * 16,
    width: 16,
    height: 16,
    rotation: 0,
    visible: true,
    properties,
  };
}

function buildMap(spec) {
  const rows = blank(spec.floor);
  for (const door of spec.doors) rows[door.y][door.x] = door.ch;
  for (const cell of spec.cells) rows[cell.y][cell.x] = cell.ch;
  if (spec.floor === '.') crack(rows, spec.seed);
  for (let x = 1; x < W - 1; x += 3) {
    if (rows[0][x] === '#') rows[0][x] = 'W';
    if (rows[H - 1][x] === '#' && hash(x, 3, spec.seed) > 0.4) rows[H - 1][x] = 'W';
  }
  const blocks = new Set(spec.objects.filter((o) => o.untilFlag).map((o) => `${o.x},${o.y}`));
  const spawns = spec.objects.filter((o) => o.type === 'spawn');
  const origin = spawns[0];
  const open = reach(rows, new Set(), [origin.x, origin.y]);
  const closed = reach(rows, blocks, [origin.x, origin.y]);
  for (const spawn of spawns) {
    const key = `${spawn.x},${spawn.y}`;
    if (!closed.has(key)) throw new Error(`${spec.id} spawn ${spawn.name} unreachable (${key})`);
  }
  for (const obj of spec.objects) {
    if (obj.trigger === 'step' && !closed.has(`${obj.x},${obj.y}`)) {
      throw new Error(`${spec.id} step ${obj.name} unreachable`);
    }
    if (obj.type === 'exit' && !open.has(`${obj.x},${obj.y}`)) throw new Error(`${spec.id} exit ${obj.name} not open`);
  }
  const under = spec.floor === 'w' ? 3 : 0;
  const ground = [];
  const walls = [];
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const ch = rows[y][x];
      let gid = GROUND[ch];
      if (gid == null) gid = under;
      if (ch === '#' && hash(x, y, 11) > 0.72) {
        walls.push(8);
      } else {
        const wall = WALL[ch] ?? 0;
        walls.push(wall === 0 ? 0 : wall + 1);
      }
      if (ch === '#' && hash(x, y, 11) > 0.72) {
        /* window already pushed */
      }
      ground.push(gid + 1);
    }
  }
  // The window branch above pushes walls inside the loop incorrectly when combined.
  // Rebuild walls cleanly.
  walls.length = 0;
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const ch = rows[y][x];
      let wall = WALL[ch] ?? 0;
      if (ch === '#' && hash(x, y, 11) > 0.78) wall = 7;
      walls.push(wall === 0 ? 0 : wall + 1);
    }
  }
  const objects = spec.objects.map((obj, index) =>
    makeObject(index + 1, obj.name, obj.type, obj.x, obj.y, obj),
  );
  const collide = [6, 7, 8, 9, 10, 11, 16, 17, 18, 19];
  const map = {
    compressionlevel: -1,
    width: W,
    height: H,
    tilewidth: 16,
    tileheight: 16,
    infinite: false,
    orientation: 'orthogonal',
    renderorder: 'right-down',
    tiledversion: '1.10.2',
    type: 'map',
    version: '1.10',
    nextlayerid: 4,
    nextobjectid: objects.length + 1,
    layers: [
      { id: 1, name: 'ground', type: 'tilelayer', width: W, height: H, x: 0, y: 0, opacity: 1, visible: true, data: ground },
      { id: 2, name: 'walls', type: 'tilelayer', width: W, height: H, x: 0, y: 0, opacity: 1, visible: true, data: walls },
      {
        id: 3,
        name: 'objects',
        type: 'objectgroup',
        draworder: 'topdown',
        opacity: 1,
        visible: true,
        x: 0,
        y: 0,
        objects,
      },
    ],
    tilesets: [
      {
        firstgid: 1,
        name: 'mansion',
        tilewidth: 16,
        tileheight: 16,
        tilecount: 32,
        columns: 8,
        image: '../tilesets/mansion.png',
        imagewidth: 128,
        imageheight: 64,
        margin: 0,
        spacing: 0,
        tiles: collide.map((id) => ({ id, properties: [{ name: 'collides', type: 'bool', value: true }] })),
      },
    ],
  };
  writeFileSync(path.join(root, 'maps', `${spec.id}.tmj`), JSON.stringify(map));
}

const o = (name, type, x, y, extra = {}) => ({ name, type, x, y, ...extra });

mkdirSync(path.join(root, 'maps'), { recursive: true });

buildMap({
  id: 'hall',
  floor: '.',
  seed: 1,
  doors: [
    { x: 12, y: 0, ch: 'x' },
    { x: 23, y: 10, ch: 'd' },
  ],
  cells: [
    { x: 3, y: 0, ch: 'F' },
    { x: 4, y: 0, ch: 'F' },
    { x: 5, y: 0, ch: 'F' },
    { x: 18, y: 12, ch: 'S' },
    { x: 9, y: 7, ch: 'r' },
    { x: 10, y: 7, ch: 'r' },
    { x: 11, y: 7, ch: 'r' },
    { x: 12, y: 7, ch: 'r' },
    { x: 9, y: 8, ch: 'r' },
    { x: 10, y: 8, ch: 'r' },
    { x: 11, y: 8, ch: 'r' },
    { x: 12, y: 8, ch: 'r' },
  ],
  objects: [
    o('party', 'spawn', 11, 8),
    o('party_b', 'spawn', 14, 8),
    o('from_gallery', 'spawn', 12, 2),
    o('from_corridor', 'spawn', 21, 10),
    o('burnt_door', 'exit', 12, 0, { untilFlag: 'hall_door_open' }),
    o('door_e', 'exit', 23, 10),
    o('fresco_hall', 'interact', 4, 0),
    o('glass', 'interact', 4, 10, { untilFlag: 'hall_glass_cleared' }),
    o('save_hall', 'interact', 18, 12),
  ],
});

buildMap({
  id: 'corridor',
  floor: 'w',
  seed: 2,
  doors: [
    { x: 0, y: 8, ch: 'd' },
    { x: 12, y: 0, ch: 'd' },
  ],
  cells: [
    { x: 7, y: 5, ch: 'T' },
    { x: 16, y: 4, ch: 'B' },
    { x: 17, y: 4, ch: 'B' },
    { x: 18, y: 4, ch: 'B' },
    { x: 19, y: 4, ch: 'B' },
  ],
  objects: [
    o('from_hall', 'spawn', 2, 8),
    o('from_study', 'spawn', 12, 2),
    o('door_w', 'exit', 0, 8),
    o('door_n', 'exit', 12, 0, { untilFlag: 'study_door_open' }),
    o('note_corridor', 'interact', 7, 5),
  ],
});

buildMap({
  id: 'gallery',
  floor: '.',
  seed: 3,
  doors: [{ x: 12, y: 15, ch: 'd' }],
  cells: [
    { x: 5, y: 0, ch: 'F' },
    { x: 6, y: 0, ch: 'F' },
    { x: 7, y: 0, ch: 'F' },
    { x: 7, y: 5, ch: 'P' },
    { x: 16, y: 5, ch: 'P' },
    { x: 4, y: 11, ch: 'R' },
    { x: 19, y: 10, ch: 'R' },
    { x: 12, y: 7, ch: ';' },
  ],
  objects: [
    o('from_hall', 'spawn', 12, 13),
    o('door_s', 'exit', 12, 15),
    o('fresco_gallery', 'interact', 6, 0),
    o('chandelier', 'step', 12, 7, { trigger: 'step' }),
  ],
});

buildMap({
  id: 'study',
  floor: 'w',
  seed: 4,
  doors: [
    { x: 12, y: 15, ch: 'd' },
    { x: 23, y: 8, ch: 'd' },
  ],
  cells: [
    { x: 5, y: 4, ch: 'T' },
    { x: 3, y: 2, ch: 'B' },
    { x: 4, y: 2, ch: 'B' },
    { x: 5, y: 2, ch: 'B' },
    { x: 6, y: 2, ch: 'B' },
    { x: 16, y: 11, ch: 'S' },
  ],
  objects: [
    o('from_corridor', 'spawn', 12, 13),
    o('from_atelier', 'spawn', 21, 8),
    o('door_s', 'exit', 12, 15),
    o('door_e', 'exit', 23, 8, { untilFlag: 'fresco_truth_seen' }),
    o('ledger', 'interact', 5, 4),
    o('save_study', 'interact', 16, 11),
  ],
});

buildMap({
  id: 'atelier',
  floor: '.',
  seed: 5,
  doors: [{ x: 0, y: 8, ch: 'd' }],
  cells: [
    { x: 8, y: 4, ch: 'P' },
    { x: 8, y: 12, ch: 'P' },
    { x: 18, y: 4, ch: 'u' },
    { x: 12, y: 8, ch: ';' },
    { x: 4, y: 3, ch: 'T' },
  ],
  objects: [
    o('from_study', 'spawn', 2, 8),
    o('before_exit', 'spawn', 18, 5),
    o('door_w', 'exit', 0, 8),
    o('boss_mark', 'interact', 12, 8),
    o('exit_stairs', 'interact', 18, 4),
  ],
});

function wav(samples, rate = 22050) {
  const dataSize = samples.length * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE((s * 32767) | 0, 44 + i * 2);
  }
  return buf;
}

function tone(seconds, voices, rate = 22050) {
  const n = Math.floor(seconds * rate);
  const out = new Float32Array(n);
  for (const voice of voices) {
    for (let i = 0; i < n; i += 1) {
      const t = i / rate;
      const local = t % voice.every;
      if (local < voice.from || local > voice.to) continue;
      const env = Math.sin((Math.PI * (local - voice.from)) / (voice.to - voice.from));
      out[i] += Math.sin(2 * Math.PI * voice.freq * t) * voice.gain * env;
    }
  }
  for (let i = 0; i < n; i += 1) out[i] = Math.tanh(out[i]);
  return out;
}

function burst(seconds, freq, rate = 22050) {
  const n = Math.floor(seconds * rate);
  const out = new Float32Array(n);
  let acc = 1;
  for (let i = 0; i < n; i += 1) {
    acc = (Math.imul(acc, 1664525) + 1013904223) >>> 0;
    const noise = (acc / 4294967296) * 2 - 1;
    const env = 1 - i / n;
    out[i] = Math.sin(2 * Math.PI * freq * (i / rate)) * env * 0.4 + noise * env * 0.15;
  }
  return out;
}

mkdirSync(path.join(root, 'audio'), { recursive: true });
writeFileSync(
  path.join(root, 'audio/explore.wav'),
  wav(
    tone(8, [
      { freq: 110, gain: 0.18, every: 8, from: 0, to: 8 },
      { freq: 164.81, gain: 0.08, every: 8, from: 0, to: 8 },
      { freq: 220, gain: 0.12, every: 4, from: 0.2, to: 1.4 },
      { freq: 196, gain: 0.1, every: 4, from: 1.6, to: 2.6 },
      { freq: 174.61, gain: 0.1, every: 4, from: 2.8, to: 3.6 },
    ]),
  ),
);
writeFileSync(
  path.join(root, 'audio/battle.wav'),
  wav(
    tone(4, [
      { freq: 73.42, gain: 0.22, every: 1, from: 0, to: 0.45 },
      { freq: 110, gain: 0.12, every: 2, from: 0.5, to: 1.4 },
      { freq: 155.56, gain: 0.08, every: 2, from: 1.2, to: 1.9 },
    ]),
  ),
);
writeFileSync(path.join(root, 'audio/hit.wav'), wav(burst(0.18, 140)));
writeFileSync(path.join(root, 'audio/heal.wav'), wav(tone(0.35, [{ freq: 523.25, gain: 0.25, every: 1, from: 0, to: 0.35 }])));
writeFileSync(path.join(root, 'audio/ui.wav'), wav(tone(0.12, [{ freq: 880, gain: 0.2, every: 1, from: 0, to: 0.12 }])));

console.log('assets written');
