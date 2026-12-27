import { unpack, portrait, cutout } from './SpriteReplacementEngine.js'
import { mix } from './PaletteManager.js'

const count = 160 * 144
const max = 2048
const hex = Array.from({ length: 256 }, (_, value) => value.toString(16).padStart(2, '0'))
const layers = ['bg', 'win', 'obj']

// See VideoTrace in emulator.c. Slot zero is deliberately untextured.
// A dictionary record is immutable until generation changes.
export class RenderLayerManager {
  constructor(core) {
    const m = core.module
    const ptr = m._emulator_trace_video?.(core.handle)
    if (!ptr) throw new Error('Données vidéo indisponibles.')
    this.records = new Uint32Array(m.HEAPU8.buffer, ptr, 2 + 2 * count + 9 * max)
    this.tags = this.records.subarray(2, count + 2)
    this.bg = this.records.subarray(count + 2, count * 2 + 2)
    this.native = new Uint32Array(core.pixels.buffer, core.pixels.byteOffset, count)
    this.tiles = Array(max)
    this.atlas = Array(max)
    this.used = new Uint8Array(max)
    this.visible = new Uint16Array(max)
    this.previous = Array(98)
  }

  inspect(slot) {
    if (this.tiles[slot]) return this.tiles[slot]
    const start = 2 + 2 * count + slot * 9
    const word = this.records[start]
    const planes = new Uint8Array(this.records.buffer, this.records.byteOffset + 4 * (start + 1), 16)
    let key = ''
    for (const byte of planes) key += hex[byte]
    return this.tiles[slot] = {
      slot, key, layer: layers[word >>> 13], palette: word >> 10 & 7, bank: word >> 9 & 1, index: word & 511,
      colors: this.records.subarray(start + 5, start + 9), indices: unpack(planes)
    }
  }

  scan() {
    const { tags, bg, used, visible } = this
    if (this.records[0] !== this.generation) {
      this.generation = this.records[0]
      this.tiles.fill(undefined)
      this.invalidate()
    }
    let size = 0
    used.fill(0)
    used[0] = 1
    for (let i = 0; i < count; ++i) {
      const first = tags[i] >>> 8
      if (!used[first]) {
        used[first] = 1
        visible[size++] = first
      }
      const second = bg[i] >>> 8
      if (first !== second && !used[second]) {
        used[second] = 1
        visible[size++] = second
      }
    }
    this.size = size
  }

  exportTiles() {
    this.scan()
    const result = new Map()
    for (let i = 0; i < this.size; ++i) {
      const { layer, key, palette, bank, index } = this.inspect(this.visible[i])
      const tile = { layer, key, palette, bank, index }
      result.set(JSON.stringify(tile), tile)
    }
    return [...result.values()]
  }

  invalidate() {
    this.atlas.fill(undefined)
    this.dirty = true
  }

  prepare(engine) {
    this.scan()
    const horizon = this.bg[32 * 160] >>> 8
    const identity = engine.update(horizon ? this.inspect(horizon) : null)
    this.scene = engine.scene
    const menu = this.scene && this.tilesAt(0, 64) === 377
    if (this.menu !== menu) this.dirty = true
    this.menu = menu
    if (identity !== this.identity) {
      this.identity = identity
      this.invalidate()
    }
    const { context } = engine
    if (context.battle) {
      context.portraits.fill(null)
      for (let i = 0; i < this.size; ++i) {
        const tile = this.inspect(this.visible[i])
        if (portrait(tile, context)) context.portraits[tile.index - 256] = tile
      }
      // Entry animations reveal the portrait by columns. Previously cached
      // boundary normals must not depend on the order frames were painted.
      let dirtySheets = context.masks ? 0 : 3
      for (let i = 0; i < 98; ++i) {
        const a = this.previous[i], b = context.portraits[i]
        if (a !== b && (a?.palette !== b?.palette || a?.key !== b?.key)) {
          dirtySheets |= i < 49 ? 1 : 2
        }
        this.previous[i] = b
      }
      context.masks ??= []
      for (let k = 0; k < 2; ++k) {
        if (!(dirtySheets & (1 << k)) && (!context.backdrop || context.masks[k])) continue
        context.masks[k] = context.backdrop ? cutout(context.portraits, k * 49) : null
        for (let i = k * 49; i < (k + 1) * 49; ++i) {
          const affected = context.portraits[i]
          if (affected) this.atlas[affected.slot] = undefined
        }
        this.dirty = true
      }
    }
    let hits = 0
    for (let i = 0; i < this.size; ++i) {
      const slot = this.visible[i]
      if (this.atlas[slot] === undefined) {
        this.atlas[slot] = engine.texture(this.inspect(slot))
      }
      if (this.atlas[slot]) ++hits
    }
    return hits
  }

  tilesAt(x, y) {
    const slot = this.bg[y * 160 + x] >>> 8
    return slot && this.inspect(slot).index
  }

  paper(i, x, y, scale, color) {
    if (!this.scene || i >= 160 * 96 || (this.menu && i >= 160 * 64 && i % 160 < 88)) return color
    const u = (i % 160) * 2 + +(x * 2 >= scale)
    const v = (i / 160 | 0) * 2 + +(y * 2 >= scale)
    return this.scene[v * 320 + u]
  }

  // Partial alpha on objects reveals the resolved background, including
  // its HD replacement. Transparent BG artwork reveals the native pattern.
  under(i, x, y, scale) {
    const tag = this.bg[i]
    if (tag === this.tags[i] || tag >>> 8 === 0) return this.paper(i, x, y, scale, this.native[i])
    const slot = tag >>> 8
    const tile = this.tiles[slot]
    const color = tile.colors[tile.indices[tag & 63]]
    const image = this.atlas[slot]
    if (!image) return color
    const u = (tag & 7) * scale + (tag & 64 ? scale - x - 1 : x)
    const v = ((tag >> 3) & 7) * scale + (tag & 128 ? scale - y - 1 : y)
    const pixel = image[v * 8 * scale + u]
    return (pixel >>> 24) === 255 ? pixel : mix(this.paper(i, x, y, scale, color), pixel, (pixel >>> 24) / 255)
  }

  // Cache a complete output surface and update only changed source pixels.
  compose(output, scale) {
    const { tags, bg, native, atlas } = this
    if (!this.last) this.last = new Uint32Array(3 * count)
    const last = this.last
    const stride = 160 * scale
    const row = 8 * scale
    let changed = false
    for (let i = 0; i < count; ++i) {
      const tag = tags[i]
      const raw = native[i]
      if (!this.dirty && tag === last[i] && last[i + count] === bg[i] && raw === last[i + count * 2]) continue
      last[i] = tag
      last[i + count] = bg[i]
      last[i + count * 2] = raw
      changed = true
      const image = atlas[tag >>> 8]
      const start = (i / 160 | 0) * stride * scale + (i % 160) * scale
      if (!image) {
        for (let j = 0; j < scale; ++j) {
          const line = start + j * stride
          for (let k = 0; k < scale; ++k) output[line + k] = raw
        }
        continue
      }
      const sx = (tag & 7) * scale + (tag & 64 ? scale - 1 : 0)
      const sy = ((tag >> 3) & 7) * scale + (tag & 128 ? scale - 1 : 0)
      const dx = tag & 64 ? -1 : 1, dy = tag & 128 ? -row : row
      for (let j = 0; j < scale; ++j) {
        let p = sy * row + sx + j * dy
        let dest = start + j * stride
        for (let k = 0; k < scale; ++k, p += dx) {
          const value = image[p]
          if (value >>> 24 === 255) output[dest++] = value
          else {
            const base = this.under(i, k, j, scale)
            output[dest++] = value >>> 24 ? mix(base, value, (value >>> 24) / 255) : base
          }
        }
      }
    }
    this.dirty = false
    return changed
  }
}
