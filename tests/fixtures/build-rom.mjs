// SPDX-License-Identifier: CC0-1.0
// Pulse: a self-contained Game Boy cartridge with original graphics and sound.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';

const glyphs = {
  P: [30, 17, 17, 30, 16, 16, 16], U: [17, 17, 17, 17, 17, 17, 14],
  L: [16, 16, 16, 16, 16, 16, 31], S: [15, 16, 16, 14, 1, 1, 30],
  E: [31, 16, 16, 30, 16, 16, 31], A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30], T: [31, 4, 4, 4, 4, 4, 4],
  '>': [4, 2, 1, 31, 1, 2, 4], '<': [4, 8, 16, 31, 16, 8, 4],
  '^': [4, 14, 21, 4, 4, 4, 4], v: [4, 4, 4, 4, 21, 14, 4],
};

function artwork() {
  const rows = Array.from({ length: 144 }, () => new Uint8Array(160).fill(3));
  function rect(x, y, w, h, shade) {
    for (let i = y; i < y + h; i++) rows[i].fill(shade, x, x + w);
  }
  function glyph(char, x, y, scale, shade) {
    glyphs[char].forEach((bits, row) => {
      for (let col = 0; col < 5; col++) {
        if (bits & (16 >> col)) rect(x + scale * col, y + scale * row, scale, scale, shade);
      }
    });
  }

  // Stars, lettering and twilight.
  for (const [x, y] of [[7, 21], [23, 9], [40, 26], [116, 10], [142, 20], [128, 31]]) {
    rect(x - 2, y, 5, 1, 1);
    rect(x, y - 2, 1, 5, 1);
    rows[y][x] = 0;
  }
  for (let i = 0; i < 17; i++) rows[3 + i * 19 % 34][i * 41 % 160] = 1;
  [...'PULSE'].forEach((char, index) => {
    glyph(char, 52 + index * 12, 14, 2, 2);
    glyph(char, 51 + index * 12, 11, 2, 0);
  });
  rect(0, 40, 160, 56, 2);
  for (let x = 0; x < 160; x += 4) {
    rows[36][x] = 2;
    rows[38][x + 2] = 2;
    rows[40][x] = 3;
    rows[42][x + 2] = 3;
  }
  for (const [x, y] of [[3, 54], [44, 49], [103, 55], [132, 47]]) {
    rect(x, y, 22, 2, 1);
    rect(x + 5, y - 2, 12, 2, 1);
    rect(x + 7, y - 4, 6, 2, 1);
  }

  // Snow-covered mountains, water, and both shores.
  for (const [peak, top] of [[82, 61], [28, 54], [132, 57]]) {
    for (let x = 0; x < 160; x++) {
      const y = top + Math.abs(x - peak);
      if (y >= 96) continue;
      rect(x, y, 1, 96 - y, x < peak ? 1 : 3);
      const snow = Math.min(96, top + 8 + Math.abs(x % 10 - 5)) - y;
      if (snow > 0) rect(x, y, 1, snow, x < peak ? 0 : 1);
    }
  }
  rect(0, 96, 160, 16, 2);
  for (let i = 0; i < 15; i++) {
    rect(28 + i * 41 % 94, 97 + i * 5 % 14, 4 + i % 9, 1, i % 3 ? 1 : 0);
  }
  for (let i = 0; i < 28; i++) {
    const top = 88 + Math.floor(i / 3);
    rect(i, top, 1, 112 - top, 3);
    rect(159 - i, top, 1, 112 - top, 3);
  }
  for (const [x, y] of [[6, 70], [17, 79], [146, 77], [154, 68]]) {
    rect(x, y, 1, 96 - y, 3);
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 5; j++) rect(x - j, y + i * 4 + j, 2 * j + 1, 1, 3);
    }
  }
  const keyColumns = [7, 1, 3, 5, 12, 14, 16, 18];
  [...'><^vABST'].forEach((char, index) => glyph(char, 8 * keyColumns[index] + 1, 128, 1, 1));
  rect(79, 120, 2, 16, 2);

  // One copy of each unique 8x8, two-bit tile. The hardware expects bitplanes.
  const tiles = [];
  function addTile(pixel) {
    const bytes = Array(16).fill(0);
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const shade = pixel(x, y);
        bytes[y * 2] |= (shade & 1) << (7 - x);
        bytes[y * 2 + 1] |= (shade >> 1) << (7 - x);
      }
    }
    const match = tiles.findIndex(tile => tile.every((value, i) => value === bytes[i]));
    return match < 0 ? tiles.push(bytes) - 1 : match;
  }
  const map = new Uint8Array(32 * 18);
  const attributes = new Uint8Array(map.length);
  for (let y = 0; y < 18; y++) {
    for (let x = 0; x < 20; x++) {
      map[y * 32 + x] = addTile((dx, dy) => rows[y * 8 + dy][x * 8 + dx]);
      attributes[y * 32 + x] = y < 7 ? 0 : y < 12 ? 1 : y < 14 ? 2 : 3;
    }
  }
  const lights = [2, 0].map(shade => addTile((x, y) => x > 0 && x < 7 && y > 1 && y < 6 ? shade : 3));
  const sprites = new Uint8Array(160);
  const widths = [4, 6, 8, 9, 10, 10, 11, 11, 11, 11, 11, 11, 10, 10, 9, 8, 7, 6, 5, 4, 4];
  function balloon(x, y) {
    const d = Math.abs(x - 11.5);
    if (y < widths.length) {
      const radius = widths[y];
      if (d >= radius) return 0;
      if (d >= radius - 1 || y === 0 || y === 20) return 3;
      return d < radius / 3 || d > radius * 0.75 ? 2 : 1;
    }
    if (y < 25) return d === 2.5 ? 3 : 0;
    if (y <= 30 && d < 4) return y === 25 || y === 30 || d > 3 ? 3 : 2;
    return 0;
  }
  for (let i = 0; i < 12; i++) {
    sprites[i * 4 + 2] = addTile((x, y) => balloon(x + (i % 3) * 8, y + Math.floor(i / 3) * 8));
  }
  assert(tiles.length <= 256, 'Too many tiles');
  return { tiles: tiles.flat(), map, attributes, sprites, keyColumns, lights };
}

function build(color) {
  const rom = Buffer.alloc(32768);
  const art = artwork();
  rom.set([0, 0xc3, 0x50, 0x01], 0x100); // NOP, JP $0150. No boot logo.
  rom.write(color ? 'PULSE CGB' : 'PULSE DMG', 0x134);
  rom[0x143] = color ? 0xc0 : 0;
  rom.set([3, 0, 2, 1], 0x147); // MBC1 + RAM + battery, 32 KiB ROM, 8 KiB SRAM.

  // Tiny LR35902 emitter. The program and its data fit in the fixed ROM bank.
  let pc = 0x150, cursor = 0x1000;
  const emit = (...bytes) => { rom.set(bytes, pc); pc += bytes.length; };
  const word = value => [value & 255, value >> 8];
  const load = address => emit(0xfa, ...word(address));
  const store = address => emit(0xea, ...word(address));
  const write = (address, value) => { emit(0x3e, value); store(address); };
  const io = (port, value) => emit(0x3e, value, 0xe0, port);
  function until(opcode, address) {
    const offset = address - pc - 2;
    assert(offset >= -128 && offset <= 127);
    emit(opcode, offset & 255);
  }
  function data(bytes) {
    const start = cursor;
    rom.set(bytes, start);
    cursor += bytes.length;
    return start;
  }
  function copy(bytes, address, port = false) {
    emit(0x21, ...word(data(bytes)), 0x11, ...word(address), 0x01, ...word(bytes.length));
    const loop = pc;
    emit(0x2a, 0x12); // LD A,[HL+], LD [DE],A
    if (!port) emit(0x13);
    emit(0x0b, 0x78, 0xb1); // DEC BC, LD A,B, OR C
    until(0x20, loop);
  }
  const colors = values => values.flatMap(rgb =>
    word(((rgb >> 19) & 31) | ((rgb >> 6) & 992) | ((rgb << 7) & 31744)));
  const prev = 0xc000, frame = 0xc001, posX = 0xc002, posY = 0xc003;
  emit(0xf3, 0x31, 0xfe, 0xff); // DI, LD SP,$fffe
  emit(0xf0, 0x40, 0xcb, 0x7f, 0x28, 6); // Skip LY wait when LCD is already off.
  emit(0xf0, 0x44, 0xfe, 144, 0x38, 0xfa);
  io(0x40, 0);
  io(0x42, 0);
  io(0x43, 0);
  io(0x47, 0xe4);
  io(0x48, 0xd0);
  if (color) {
    io(0x68, 0x80);
    copy(colors([
      0xffdf80, 0xffc7ba, 0x815bba, 0x201c4d,
      0xfff0cc, 0xd09dd8, 0x815bba, 0x261d54,
      0xffdf80, 0x64e2d5, 0x3477ad, 0x261d54,
      0x50ffab, 0xe9ebff, 0x544e80, 0x201c4d,
    ]), 0xff69, true);
    io(0x6a, 0x80);
    copy(colors([0, 0xfff2c9, 0xff5e43, 0x191731]), 0xff6b, true);
    io(0x4f, 1);
    copy(art.attributes, 0x9800);
    io(0x4f, 0);
  }
  copy(art.tiles, 0x8000);
  copy(art.map, 0x9800);
  copy(art.sprites, 0xfe00);
  write(0, 10); // Enable MBC1 external RAM.
  load(0xa000);
  emit(0xfe, 0x50, 0x28, 15);
  write(0xa000, 0x50);
  write(0xa001, 0);
  write(0xa002, 0);
  write(prev, 0);
  write(frame, 0);
  write(posX, 76);
  write(posY, 55);

  // Square wave, 50% duty, both speakers, 131072 / (2048 - 1750) Hz.
  io(0x26, 0);
  io(0x26, 0x80);
  io(0x24, 0x44);
  io(0x25, 0x11);
  io(0x10, 0);
  io(0x11, 0x80);
  io(0x12, 0x40);
  io(0x13, 0xd6);
  io(0x14, 0x86);
  io(0x40, 0x93);

  const tick = pc;
  emit(0xf0, 0x44, 0xfe, 144, 0x30, 0xfa); // Leave the previous VBlank.
  emit(0xf0, 0x44, 0xfe, 144, 0x38, 0xfa); // Wait for the next one.
  for (const group of [0x20, 0x10]) {
    io(0x00, group);
    emit(0xf0, 0, 0xf0, 0, 0xf0, 0, 0x2f, 0xe6, 15);
    if (group === 0x20) emit(0x47); // LD B,A
    else emit(0xcb, 0x37, 0xb0, 0x47); // SWAP A, OR B, LD B,A
  }
  io(0, 0x30);
  load(prev);
  emit(0x2f, 0xa0, 0x28, 4, 0x21, 1, 0xa0, 0x34); // Count rising edges once per frame.
  emit(0x78);
  store(prev);
  emit(0xb7, 0x28, 3);
  store(0xa002);
  art.keyColumns.forEach((column, i) => {
    emit(0xcb, 0x40 + i * 8, 0x3e, art.lights[0], 0x28, 2, 0x3e, art.lights[1]);
    store(0x9800 + 15 * 32 + column);
  });
  for (const [i, address, limit, op] of [
    [0, posX, 144, 0x34], [1, posX, 8, 0x35], [2, posY, 20, 0x35], [3, posY, 91, 0x34],
  ]) {
    emit(0xcb, 0x40 + i * 8, 0x28, 9, 0x21, ...word(address), 0x7e, 0xfe, limit, 0x28, 1, op);
  }
  const wave = data(Array.from({ length: 128 }, (_, i) => 4 + Math.round(4 * Math.sin(i * Math.PI / 64))));
  load(frame);
  emit(0x3c, 0xe6, 127);
  store(frame);
  emit(0x5f, 0x16, 0, 0x21, ...word(wave), 0x19, 0x46); // B = wave[frame]
  load(posY);
  emit(0x80, 0x47); // B = Y + wave[frame]
  load(posX);
  emit(0x4f, 0x21, 0, 0xfe);
  for (let i = 0; i < 12; i++) {
    emit(0x78, 0xc6, Math.floor(i / 3) * 8, 0x22, 0x79, 0xc6, (i % 3) * 8, 0x22, 0x23, 0x23);
  }
  emit(0xc3, ...word(tick));
  assert(pc < 0x1000 && cursor < 0x4000);
  rom[0x14d] = rom.subarray(0x134, 0x14d).reduce((sum, byte) => sum - byte - 1, 0);
  rom.writeUInt16BE(rom.reduce((sum, byte) => sum + byte, 0) & 65535, 0x14e);
  return rom;
}

writeFileSync(new URL('pulse.gb', import.meta.url), build(false));
writeFileSync(new URL('pulse.gbc', import.meta.url), build(true));
