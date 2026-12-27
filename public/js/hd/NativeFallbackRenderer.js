export class NativeFallbackRenderer {
  constructor(canvas, core) {
    this.canvas = canvas
    this.core = core
    this.screen = canvas.getContext('2d', { alpha: false })
    this.image = this.screen.createImageData(160, 144)
  }

  resize(scale) {
    if (this.canvas.width !== 160 * scale || this.canvas.height !== 144 * scale) {
      this.canvas.width = 160 * scale
      this.canvas.height = 144 * scale
    }
  }

  paint() {
    this.resize(1)
    this.image.data.set(this.core.pixels)
    this.screen.putImageData(this.image, 0, 0)
  }
}
