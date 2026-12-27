import { mix } from './PaletteManager.js'
import { terrainId } from './Artwork.js'

const lights = [0xffc3f6ff, 0xffc2ffdd, 0xffffdfcc, 0xfffff7c3, 0xffb5e5ff, 0xffadcfff, 0xffffd6fd]
const ink = 0xff361b21

export function unpack(planes) {
  const values = new Uint8Array(64)
  for (let y = 0; y < 8; ++y) {
    for (let x = 0; x < 8; ++x) {
      values[y * 8 + x] = (planes[2 * y] >> (7 - x) & 1) | (planes[2 * y + 1] >> (7 - x) & 1) << 1
    }
  }
  return values
}

// Battle portraits are stored as two column-major 7×7 sheets in bank 0.
// Derive the lighting mask from 2bpp artwork, never from framebuffer RGB.
export function portrait(tile, context) {
  return context.yellow && context.battle && !tile.bank && tile.layer !== 'obj'
    && tile.index >= 256 && tile.index < 354
}

// White fur, eyes and highlights can use the same zero *index* as the sky.
// Flood through the outside of a complete 56×56 portrait in tile space.
// A one-dot diagonal break in an outline must not open the entire silhouette.
export function cutout(tiles, offset) {
  const stride = 58
  const shape = new Uint8Array(stride * stride)
  const path = new Uint16Array(shape.length)
  for (let i = 0; i < 49; ++i) {
    const tile = tiles[i + offset]
    if (!tile) continue
    const start = 59 + 8 * ((i % 7) * stride + (i / 7 | 0))
    for (let y = 0; y < 8; ++y) {
      for (let x = 0; x < 8; ++x) shape[start + y * stride + x] = tile.indices[8 * y + x]
    }
  }
  let head = 0, tail = 0
  function visit(i) {
    if (!shape[i]) {
      shape[i] = 4
      path[tail++] = i
    }
  }
  visit(0)
  while (head < tail) {
    const i = path[head++]
    if (i % stride) visit(i - 1)
    if (i % stride < stride - 1) visit(i + 1)
    if (i >= stride) visit(i - stride)
    if (i < shape.length - stride) visit(i + stride)
  }
  return shape
}

function boundary(tile, index, across, context) {
  if (index < 0 || index >= 64) return 0
  if (!across) return tile.indices[index]
  const local = (tile.index - 256) % 49
  if (across === -7 && local < 7 || across === 7 && local >= 42 ||
    across === -1 && local % 7 === 0 || across === 1 && local % 7 === 6) return 0
  const other = context.portraits[tile.index - 256 + across]
  return other?.palette === tile.palette ? other.indices[index] : 0
}

export function spriteTexture(tile, context) {
  const actor = tile.layer === 'obj'
  const large = portrait(tile, context)
  const effect = actor && context.yellow && context.battle && tile.palette >= 6
  const light = context.battle ? lights[terrainId(context)] : 0xffd5faff
  const out = new Uint32Array(1024)
  const high = context.effects === 'high'
  const colors = tile.colors
  const tileNo = (tile.index - 256) % 49
  const mask = large && context.backdrop ? context.masks[+(tile.index >= 305)] : null
  const xStart = large ? Math.floor(tileNo / 7) * 8 : 0
  const yStart = large ? tileNo % 7 * 8 : 0
  const values = tile.indices
  for (let y = 0; y < 8; ++y) {
    for (let x = 0; x < 8; ++x) {
      const i = y * 8 + x
      const center = values[i]
      const outside = mask && mask[59 + (yStart + y) * 58 + xStart + x] === 4
      const north = y ? values[i - 8] : large ? boundary(tile, i + 56, -1, context) : center
      const south = y < 7 ? values[i + 8] : large ? boundary(tile, i - 56, 1, context) : center
      const west = x ? values[i - 1] : large ? boundary(tile, i + 7, -7, context) : center
      const east = x < 7 ? values[i + 1] : large ? boundary(tile, i - 7, 7, context) : center
      const contour = high && north !== south && east !== west
      const shade = large ? (27 - yStart - y) / 370 + (24 - xStart - x) / 790 : 0
      for (let dy = 0; dy < 4; ++dy) {
        const v = dy < 2 ? north : south
        for (let dx = 0; dx < 4; ++dx) {
          const u = dx < 2 ? west : east
          const corner = Math.min(dy, 3 - dy) + Math.min(dx, 3 - dx)
          let index = center
          if (contour && u === v && u !== center && (corner === 0 ||
            (corner === 1 && center !== 3 && large)) && (!actor || u !== 0)) index = u
          let pixel = colors[index]
          if (index && index < 3) {
            let shine = shade + (index === 1 ? 0.045 : -0.035)
            if (north !== index && dy <= 1) shine += (2 - dy) * 0.085
            if (west !== index && dx === 0) shine += 0.09
            if ((south !== index && dy === 3) || (east !== index && dx === 3)) shine -= 0.11
            if (shine > 0) pixel = mix(pixel, light, shine)
            else if (context.shadows) pixel = mix(pixel, ink, -shine)
            if (effect && high) pixel = mix(pixel, 0xffffffff, 0.1 + (index === 1 ? 0.12 : 0))
          } else if (index === 3 && high) {
            if (north === 0 && dy === 0) pixel = mix(pixel, light, 0.2)
            else if (context.shadows && (south === 0 || east === 0)) pixel = mix(pixel, ink, 0.2)
          }
          if (mask && !index) {
            if (outside) pixel = 0
            else if (!center) pixel = mix(pixel, 0xfffcffff, 0.8)
          }
          out[(y * 4 + dy) * 32 + x * 4 + dx] = pixel
        }
      }
    }
  }
  return new Uint8Array(out.buffer)
}

// Subpixel edges on the actual font strokes. Keep isolated marks and the
// centers of thin accents unchanged, including the French contractions.
export function lettering(tile, context) {
  const out = new Uint32Array(1024)
  const { indices, colors } = tile
  for (let i = 0; i < 64; ++i) {
    const x = i & 7, y = i >> 3
    const base = colors[indices[i]]
    const lit = mix(base, 0xfff4ffff, 0.19)
    const lower = mix(base, ink, 0.24)
    for (let dy = 0; dy < 4; ++dy) {
      for (let dx = 0; dx < 4; ++dx) {
        let c = base
        if (indices[i]) {
          if (dy === 0 && (!y || !indices[i - 8])) c = lit
          if (dy === 3 && context.shadows && (y === 7 || !indices[i + 8])) c = lower
          if (dx === 0 && dy === 0 && !indices[i - 8] && !indices[i - 1]) c = mix(base, colors[0], 0.45)
        }
        out[(4 * y + dy) * 32 + 4 * x + dx] = context.backdrop && !indices[i] ? 0 : c
      }
    }
  }
  return new Uint8Array(out.buffer)
}
