import { mix, paint } from './PaletteManager.js'
import { terrainId } from './Artwork.js'

const rgb = n => paint(n >> 16, n >> 8 & 255, n & 255)
const width = 320, height = 192
const enhanced = 'ccb5340f05e905b3d844a503fa42b38f2424edf5c005cc460e2c6ceb0502ff88'

// A two-pixel-per-dot illustration behind the seven CGB fields. It is
// clipped by coverage in the fetched window tiles, not by LCD color.
const tones = [
  [0x73c7ef, 0xfffbd7, 0xb9e480, 0x85cb74, 0x3c825d],
  [0x63ac98, 0xcdf591, 0x99d86d, 0x61ad67, 0x21615a],
  [0x373969, 0xa2a6e2, 0x9589c0, 0x665689, 0x3a3565],
  [0x67bbee, 0xe9fcff, 0x46c9df, 0x508de0, 0x3064ac],
  [0xc27c78, 0xffebbe, 0xe8be84, 0xcc876e, 0x924e54],
  [0x71354d, 0xffb661, 0xffcf88, 0xdb855f, 0x9f4b52],
  [0x27214c, 0xad79bd, 0xae87c3, 0x634688, 0x442758]
].map(row => row.map(rgb))

function illustrate(style, shadows) {
  const img = new Uint32Array(width * height)
  const [sky, mist, ground, shade, deep] = tones[style]
  const white = rgb(0xfffdeb)
  let seed = 12 + style * 853
  const rand = limit => {
    seed = Math.imul(1664525, seed) + 1013904223 >>> 0
    return (seed >>> 8) % limit
  }
  function rect(x, y, w, h, color) {
    const start = Math.max(0, x), end = Math.min(x + w, width)
    if (end <= start) return
    for (let j = Math.max(y, 0); j < Math.min(y + h, height); j++) img.fill(color, j * width + start, j * width + end)
  }
  function oval(x, y, rx, ry, color) {
    for (let j = -ry; j <= ry; j++) {
      const w = Math.round(rx * Math.sqrt(1 - (j / (ry + 0.1)) ** 2))
      rect(x - w, y + j, 2 * w + 1, 1, color)
    }
  }
  for (let y = 0; y < 192; y++) {
    rect(0, y, 320, 1, y < 78 ? mix(sky, mist, Math.floor(y / 5) / 16)
      : mix(ground, shade, Math.floor((y - 78) / 6) / 22))
  }
  if (style === 0 || style === 3) {
    oval(286, 21, 17, 17, mix(sky, white, 0.45))
    oval(286, 21, 14, 14, rgb(0xfffacc))
    for (let i = 0; i < 13; i++) {
      const x = rand(340), y = 7 + rand(45)
      const tint = mix(white, sky, 0.24)
      for (let j = -12; j <= 12; j += 6) {
        const h = 3 + rand(6)
        oval(x + j, y, h + 4, h, tint)
        oval(x + j, y - 2, h + 3, h - 1, white)
      }
      rect(x - 24, y + 1, 42, 2, tint)
    }
    for (let k = 0; k < 2; k++) {
      const h = k ? 16 : 29
      for (let x = 0; x < 320; x++) {
        const y = 76 - Math.floor(h * (0.54 + 0.26 * Math.sin(x / 20 + k) + 0.18 * Math.sin(x / 8 + k)))
        const c = mix(style ? sky : shade, mist, k ? 0.32 : 0.62)
        rect(x, y, 1, 78 - y, c)
        rect(x, y, 1, 2, mix(c, white, 0.24))
      }
    }
  }
  if (style < 2) {
    for (let k = 0; k < (style ? 3 : 1); k++) {
      const base = style ? [22, 43, 61][k] : 70
      for (let x = 0; x < 340; x += 8 + rand(12)) {
        const y = base + rand(8), s = style ? 12 + rand(8) : 5 + rand(6)
        const tint = mix(style ? deep : shade, mist, style ? 0.38 - k * 0.12 : 0.44)
        rect(x - 2, y, 4, 78 - y, tint)
        oval(x, y, s, s, tint)
        oval(x - 3, y - 4, s - 2, s - 3, mix(tint, ground, 0.47))
        oval(x - 7, y - 5, s >> 1, s >> 2, mix(ground, mist, 0.38))
      }
    }
    if (style) {
      for (const x of [2, 187, 309]) {
        rect(x, 0, 9, 77, deep)
        rect(x + 1, 0, 3, 72, mix(deep, shade, 0.4))
        for (let j = -16; j <= 20; j += 5) oval(x + j, rand(12), 15, 11, mix(deep, shade, rand(8) / 10))
        for (let j = 0; j < 17; ++j) rect(x + rand(35) - 16, rand(75), 2, 2, mist)
      }
    }
    for (let i = 0; i < 210; ++i) {
      const x = rand(320), y = 80 + rand(110)
      const c = mix(shade, deep, 0.15)
      rect(x, y, 4 + rand(8), 1, mix(c, ground, 0.6))
      if (i % 3) continue
      rect(x + 2, y - 2, 1, 3, c)
      rect(x, y - 2, 2, 1, mist)
      rect(x + 3, y - 3, 1, 2, ground)
      if (i % 12 === 0) {
        oval(x + 2, y - 4, 2, 1, i % 24 ? white : rgb(0xffaf79))
        rect(x + 2, y - 4, 1, 1, rgb(0xff8767))
      }
    }
  } else if (style === 2) {
    for (let x = 0; x < 320; ++x) {
      const h = 18 + Math.floor(12 * Math.cos(x * 0.18) + 16 * Math.abs(Math.sin(x * 0.094)))
      rect(x, 0, 1, h, deep)
      rect(x, h, 1, 4, shade)
    }
    for (let i = 0; i < 35; i++) {
      const x = rand(320), h = 6 + rand(32)
      const glow = rgb(i % 2 ? 0x70e2fb : 0xb499ee)
      for (let j = 0; j < h; ++j) {
        const w = Math.min(5, 1 + (j >> 1))
        rect(x - w, 75 - h + j, w, 1, glow)
        rect(x, 75 - h + j, w, 1, mix(glow, deep, 0.44))
      }
    }
    for (let i = 0; i < 85; ++i) {
      const x = rand(320), y = 83 + rand(106)
      oval(x, y, 1 + rand(6), 1, shade)
      rect(x - 1, y - 1, 3, 1, mist)
    }
  } else if (style === 3) {
    rect(0, 77, 320, 2, white)
    for (let i = 0; i < 190; i++) {
      const x = rand(320), y = 82 + rand(110)
      rect(x, y, 3 + rand(12), 1, i % 3 ? mix(ground, white, 0.43) : shade)
      if (!(i % 9)) {
        rect(x - 1, y, 5, 1, white)
        rect(x + 1, y - 2, 1, 5, white)
      }
    }
  } else {
    const gold = rgb(0xffd780)
    for (let x = 0; x < width; x += 40) {
      const glow = style === 4 ? rgb(0x9ae5ed) : style === 5 ? rgb(0xff803f) : rgb(0x8b7ee6)
      const pane = mix(glow, mist, 0.38)
      oval(x + 20, 32, 13, 19, deep)
      oval(x + 20, 32, 11, 17, gold)
      oval(x + 20, 32, 10, 15, pane)
      rect(x + 10, 32, 21, 29, pane)
      rect(x + 18, 15, 4, 47, deep)
      rect(x + 9, 37, 22, 3, deep)
      rect(x + 11, 23, 2, 14, white)
      rect(x, 0, 6, 76, deep)
      rect(x + 1, 0, 2, 76, shade)
      rect(x, 58, 40, 4, deep)
      rect(x, 59, 40, 1, gold)
      rect(x, 6, 40, 2, deep)
      rect(x, 9, 40, 1, gold)
    }
    for (let y = 78; y < 192; ++y) {
      const depth = 1 + (y - 78) / 100
      const w = Math.floor(depth * 23)
      for (let k = -10; k < 10; ++k) {
        const x = Math.round(160 + (k + 0.5) * 23 * depth)
        rect(x, y, w + 1, 1, mix(ground, shade, (k & 1 ? 0.1 : 0.17) + (y - 78) / 260))
        rect(x, y, 1, 1, shade)
      }
    }
    for (const y of [83, 95, 111, 132, 160]) {
      rect(0, y, 320, 1, shade)
      rect(0, y + 1, 320, 1, mix(ground, white, 0.27))
    }
  }
  // Bevelled panels behind the native type, not over the battle actors.
  const cream = mix(white, ground, 0.16)
  for (let i = 0; i < 64; ++i) {
    const w = 184 - Math.max(0, i - 53)
    if (shadows) rect(0, i + 2, w + 3, 1, deep)
    rect(0, i, w, 1, shade)
    rect(0, i, w - 3, 1, mix(white, cream, i / 64))
  }
  for (let y = 112; y < 192; ++y) {
    const x = 137 + Math.max(0, 120 - y)
    if (shadows) rect(x - 4, y + 1, 184, 1, deep)
    rect(x, y, 184, 1, shade)
    rect(x + 3, y, 184, 1, mix(white, cream, (y - 112) / 80))
  }
  return img
}

export function battleScene(context) {
  if (context.id !== enhanced || !context.battle || context.mode !== 'hd' ||
      context.effects !== 'high' || context.battery) return null
  return illustrate(terrainId(context), context.shadows)
}
