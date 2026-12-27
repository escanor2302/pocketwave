import { NativeFallbackRenderer } from './NativeFallbackRenderer.js'
import { TileReplacementEngine } from './TileReplacementEngine.js'
import { RenderLayerManager } from './RenderLayerManager.js'
import { PerformanceMonitor } from './PerformanceMonitor.js'
import { sanitize } from './GraphicsSettings.js'

export class HDRenderer {
  status = { mode: 'normal', scale: 1, hits: 0, ms: 0 }

  constructor(canvas, core, id, onFailure) {
    this.core = core
    this.id = id
    this.onFailure = onFailure
    this.native = new NativeFallbackRenderer(canvas, core)
    try { this.layers = new RenderLayerManager(core) } catch { /* Optional metadata. */ }
  }

  exportTiles() {
    return { rom: this.id, tiles: this.layers?.exportTiles() || [] }
  }

  normal() {
    this.image = this.output = this.engine = this.config = null
    this.layers?.invalidate()
    Object.assign(this.status, { mode: 'normal', scale: 1, hits: 0, ms: 0 })
  }

  configure({ settings, resources = [] }) {
    this.normal()
    const options = sanitize(settings)
    if (options.mode === 'normal') return true
    if (!this.layers || (options.mode === 'custom' && !resources.length)) return false
    try {
      if (options.battery) {
        options.scale = Math.min(2, options.scale)
        options.effects = 'low'
        options.shadows = false
      }
      this.config = { settings: options, resources }
      this.engine = new TileReplacementEngine(this.core, this.id, options, resources)
      this.monitor = new PerformanceMonitor()
      this.status.mode = options.mode
      this.status.scale = options.scale
      this.image = this.native.screen.createImageData(160 * options.scale, 144 * options.scale)
      this.output = new Uint32Array(this.image.data.buffer, this.image.data.byteOffset, this.image.data.byteLength / 4)
      this.native.resize(options.scale)
      return true
    } catch {
      this.normal()
      return false
    }
  }

  paint() {
    if (!this.engine) {
      this.native.paint()
      return true
    }
    try {
      const now = performance.now()
      const { scale } = this.status
      this.status.hits = this.layers.prepare(this.engine)
      if (this.layers.compose(this.output, scale)) this.native.screen.putImageData(this.image, 0, 0)
      this.status.ms = performance.now() - now
      if (scale > 1 && this.monitor.sample(this.status.ms, now)) {
        const { resources, settings } = this.config
        if (!this.configure({ resources, settings: { ...settings, scale: scale - 1 } })) throw new Error()
        return this.paint()
      }
      return true
    } catch {
      this.normal()
      this.native.paint()
      this.onFailure?.()
      return false
    }
  }
}
