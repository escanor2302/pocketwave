import { CLOCK, FRAME_TICKS, Core, createModule } from './core.js'
import { Sound } from './audio.js'
import { Controls } from './input.js'
import { library, validState } from './storage.js'
import { CheatSession } from './cheats/CheatSession.js'
import { nextRound, validateTrainer } from './cheats/TrainerRoster.js'
import { HDRenderer } from './hd/HDRenderer.js'
import { graphicsFor } from './hd/GraphicsSettings.js'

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
    this.canvas = canvas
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

  async load(game, { bytes, state, ram, restart = false, safe = false, reason } = {}) {
    if (this.cheats?.trainer?.active) throw new Error('Terminez ou annulez le combat avant de changer de partie.')
    await this.pause()
    const [module, rom, battery, saved] = await Promise.all([
      createModule(), bytes || library.rom(game.id), ram || library.save(game.id, 'ram'),
      restart ? null : state || library.save(game.id, 'auto')
    ])
    if (!rom) throw new Error('Jeu introuvable. Réimportez sa ROM.')
    const next = new Core(module, rom)
    const warn = () => this.hooks.notice('Rendu HD indisponible. Retour au mode Normal.')
    const video = new HDRenderer(this.canvas, next, game.id, warn)
    let cheats
    let graphics
    try {
      cheats = await CheatSession.create(next, game.id, rom, this.hooks.notice, safe, this.hooks.change)
      if (ram) cheats.validateRam(ram)
      if (battery && next.ram) next.ram.load(battery)
      if (saved && !validState(saved, game.id, next.state.size)) {
        if (state || !this.hooks.recover()) throw new Error('État endommagé ou incompatible. Chargement annulé.')
      } else if (saved) {
        next.state.load(saved.bytes)
      }
      // Check the first slice before replacing a working session or adding a game.
      next.advance(next.ticks + FRAME_TICKS)
      if (this.game?.id === game.id && (state || restart) && !this.failed) {
        await this.cheats.backups.capture(reason || (state ? 'Chargement d’un état' : 'Redémarrage'))
      }
      if (bytes) await library.add(game, bytes)
      await library.checkpoint(game.id, next, 'auto', safe ? cheats.engine.codes : undefined)
      try { graphics = await graphicsFor(game.id) } catch { warn() }
    } catch (error) {
      next.dispose()
      throw error
    }
    this.cheats?.dispose()
    this.cheats = cheats
    this.core?.dispose()
    this.failed = false
    this.pending = null
    this.game = game
    this.core = next
    this.frames = 0
    this.lastSave = this.lastRamCheck = performance.now()
    this.video = video
    if (graphics && !video.configure(graphics)) warn()
    this.paint()
    this.hooks.change()
    await library.set('recent', game.id).catch(this.hooks.error)
  }

  unload() {
    this.stop()
    this.cheats?.dispose()
    this.cheats = null
    this.core?.dispose()
    this.core = this.game = null
    this.video = null
    this.hooks.change()
  }

  async battle(spec, round = 1) {
    const { cheats } = this
    const { trainer, editor, backups, id } = cheats
    validateTrainer(spec, editor)
    if (cheats.active) throw new Error('Désactivez les triches avant le combat.')
    if (!trainer.party.length) throw new Error('Fermez le menu du jeu et restez immobile sur la carte avec une équipe en état de combattre.')
    await this.save()
    const backup = await backups.capture('Combat de dresseur · manche ' + round)
    await library.set('trainer:' + id, spec)
    if (this.running || cheats !== this.cheats) throw new Error('La partie a changé. Réessayez.')
    trainer.start(spec, backup, round)
    this.hooks.change()
  }

  async finishBattle(result) {
    this.stop()
    const { cheats } = this
    const { trainer } = cheats
    trainer.finish(result)
    this.failed = false
    // Let the restored overworld run through several idle VBlanks. No
    // simulated button presses are carried across the snapshot boundary.
    for (let i = 0; i < 5; i++) this.core.advance(this.core.ticks + FRAME_TICKS)
    this.paint()
    this.hooks.change()
    await this.save()
    if (result === 'win' && trainer.spec.mode === 'survival' && !document.hidden) {
      const round = trainer.round + 1
      await this.battle(nextRound(trainer.spec, cheats.editor, round), round)
      this.hooks.notice('Survie · Manche ' + round)
    }
  }

  save(slot) {
    if (!this.core || this.failed || this.cheats?.trainer?.active) return Promise.resolve()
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

  get graphicsStatus() { return this.video?.status }

  exportTiles() { return this.video?.exportTiles() }

  setGraphics(options) {
    if (!this.video) return false
    const configured = this.video.configure(options)
    return this.video.paint() && configured
  }

  paint() { this.video.paint() }

  loop = now => {
    if (!this.running) return
    const elapsed = Math.max(0, Math.min(100, now - this.last))
    this.last = now
    this.target += elapsed * CLOCK * this.speed / 1000
    try {
      this.core.setButtons(this.controls.poll())
      const count = this.core.advance(Math.floor(this.target), this.speed === 1 ? this.sound.push : null)
      const result = this.cheats.trainer?.finished
      if (result) {
        this.hooks.finishBattle(result)
        return
      }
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
