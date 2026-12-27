import { yellowFR, editionName } from '../cheats/RomProfileRegistry.js'
import { artwork, matchesHorizon } from './Artwork.js'
import { battleScene } from './BattleScene.js'
import { portrait, spriteTexture, lettering } from './SpriteReplacementEngine.js'
import { prepareTexture } from './PaletteManager.js'

export class TileReplacementEngine {
  constructor(core, id, settings, resources) {
    this.core = core
    this.settings = settings
    this.context = { ...settings, id, yellow: id === yellowFR.hash || Boolean(editionName(id)), portraits: Array(98) }
    this.custom = new Map()
    for (const resource of resources) {
      const match = resource.layer + resource.key
      if (!this.custom.has(match)) this.custom.set(match, [])
      this.custom.get(match).push(resource)
    }
  }

  update(horizon) {
    const c = this.context
    if (!c.yellow || c.mode !== 'hd') return 0
    const { handle, module } = this.core
    // Direct read of the French profile's fixed WRAM only. No emulated I/O.
    const ptr = module._emulator_get_wram_ptr(handle) - 0xc000
    const bytes = module.HEAPU8
    const battle = bytes[ptr + 0xd05b]
    c.battle = battle === 1 || battle === 2
    c.map = bytes[ptr + 0xd362]
    c.tileset = bytes[ptr + 0xd36b]
    c.surf = bytes[ptr + 0xd704] === 2
    c.backdrop = Boolean(c.battle && c.effects === 'high' && horizon &&
      horizon.colors[0] !== horizon.colors[3] && matchesHorizon(horizon, c))
    const identity = c.map | c.tileset << 8 | c.battle << 16 | c.surf << 17 | c.backdrop << 18
    if (identity !== this.identity) {
      this.identity = identity
      this.scene = c.backdrop ? battleScene(c) : null
    }
    return identity
  }

  texture(tile) {
    const c = this.context
    if (c.mode === 'custom') {
      const list = this.custom.get(tile.layer + tile.key)
      const res = list?.find(r => (r.bank == null || r.bank === tile.bank) &&
        (r.index == null || r.index === tile.index) && (r.palette == null || r.palette === tile.palette))
      return res ? prepareTexture(res.rgba, res.scale * 8, c) : null
    }
    if (c.backdrop && tile.index === 383 && !tile.bank && tile.layer === 'win' && /^0{32}$/.test(tile.key)) {
      return new Uint32Array(64 * c.scale * c.scale)
    }
    const p = tile.colors
    if (p[1] === p[2] && p[2] === p[3] && (p[0] === p[3] || tile.layer === 'obj')) return null
    let rgba = c.yellow && artwork(tile, c)
    if (!rgba) {
      if (tile.layer === 'obj' || portrait(tile, c)) {
        rgba = spriteTexture(tile, c)
      } else if (c.yellow && !tile.bank && (tile.index >= 128 && tile.index < 256 ||
        tile.index >= 354 && tile.index < 383)) {
        rgba = lettering(tile, c)
      }
    }
    return rgba ? prepareTexture(rgba, 32, c) : null
  }
}
