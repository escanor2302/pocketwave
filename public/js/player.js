import { CLOCK, FRAME_TICKS, Core, createModule } from './core.js'
import { Sound } from './audio.js'
import { Controls } from './input.js'
import { library, validState } from './storage.js'

export class Player {
  sound = new Sound()
  running = false
  speed = 1
  frames = 0
  core = null
  game = null

  constructor(canvas, hooks) {
    this.hooks = hooks
    this.controls = new Controls(key => {
      if (this.running) {
        if (this.sound.context?.state !== 'running' && this.speed === 1) this.unlock()
      } else if (key === 'start') hooks.toggle()
    }, hooks.toggle)
    this.screen = canvas.getContext('2d', { alpha: false })
    this.image = this.screen.createImageData(160, 144)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.pause()
    })
    window.addEventListener('pagehide', () => this.pause())
  }

  unlock() {
    if (!window.AudioContext) {
      if (!this.warned) this.hooks.notice('Web Audio est indisponible dans ce navigateur. Jeu en mode silencieux.')
      this.warned = true
      return
    }
    const warn = () => this.hooks.notice('Son suspendu. Touchez une commande pour le réactiver.')
    try { this.sound.unlock().catch(warn) } catch { warn() }
  }

  async load(game, { bytes, state, ram, restart = false } = {}) {
    await this.pause()
    const [module, rom, battery, saved] = await Promise.all([
      createModule(), bytes || library.rom(game.id), ram || library.save(game.id, 'ram'),
      restart ? null : state || library.save(game.id, 'auto')
    ])
    if (!rom) throw new Error('Jeu introuvable. Réimportez sa ROM.')
    const next = new Core(module, rom)
    try {
      if (battery && next.ram) next.ram.load(battery)
      if (saved && !validState(saved, game.id, next.state.size)) {
        if (state || !this.hooks.recover()) throw new Error('État endommagé ou incompatible. Chargement annulé.')
      } else if (saved) {
        next.state.load(saved.bytes)
      }
      // Check the first slice before replacing a working session or adding a game.
      next.advance(next.ticks + FRAME_TICKS)
      if (bytes) await library.add(game, bytes)
    } catch (error) {
      next.dispose()
      throw error
    }
    this.core?.dispose()
    this.failed = false
    this.pending = null
    this.game = game
    this.core = next
    this.frames = 0
    this.lastSave = this.lastRamCheck = performance.now()
    this.screen.clearRect(0, 0, 160, 144)
    this.paint()
    this.hooks.change()
    await this.save()
    await library.set('recent', game.id)
  }

  unload() {
    this.stop()
    this.core?.dispose()
    this.core = this.game = null
    this.hooks.change()
  }

  save(slot) {
    if (!this.core || this.failed) return Promise.resolve()
    this.lastSave = performance.now()
    return library.checkpoint(this.game.id, this.core, slot)
  }

  stop() {
    this.running = false
    cancelAnimationFrame(this.token)
    this.controls.clear()
    this.core?.setButtons(0)
    this.sound.pause()
    this.hooks.change()
  }

  pause() {
    if (!this.running) return this.pending || Promise.resolve()
    this.stop()
    this.pending = this.save().catch(this.hooks.error)
    return this.pending
  }

  play() {
    if (!this.core || this.running || document.hidden) return
    if (this.failed) {
      this.hooks.notice('Jeu arrêté. Redémarrez-le depuis les réglages.')
      return
    }
    if (this.speed === 1) this.unlock()
    else this.sound.pause()
    this.running = true
    this.pending = null
    this.last = this.sampleStart = performance.now()
    this.sampleFrames = 0
    this.target = this.core.ticks
    this.hooks.change()
    this.token = requestAnimationFrame(this.loop)
  }

  accelerate() {
    this.speed = this.speed === 4 ? 1 : this.speed * 2
    if (this.speed !== 1) this.sound.pause()
    else if (this.running) this.unlock()
    this.hooks.change()
  }

  paint() {
    this.image.data.set(this.core.pixels)
    this.screen.putImageData(this.image, 0, 0)
  }

  loop = now => {
    if (!this.running) return
    const elapsed = Math.max(0, Math.min(100, now - this.last))
    this.last = now
    this.target += elapsed * CLOCK * this.speed / 1000
    try {
      this.core.setButtons(this.controls.poll())
      const count = this.core.advance(Math.floor(this.target), this.speed === 1 ? this.sound.push : null)
      if (count) this.paint()
      this.frames += count
      this.sampleFrames += count
      if (now - this.sampleStart >= 1000) {
        this.hooks.rate(this.sampleFrames * 1000 / (now - this.sampleStart))
        this.sampleStart = now
        this.sampleFrames = 0
      }
      if (now - this.lastRamCheck >= 1000) {
        this.lastRamCheck = now
        if (this.core.ramChanged || now - this.lastSave >= 10000) {
          this.save().catch(error => {
            this.stop()
            this.hooks.error(error)
          })
        }
      }
      this.token = requestAnimationFrame(this.loop)
    } catch (error) {
      this.failed = true
      this.stop()
      this.hooks.error(error)
    }
  }
}
