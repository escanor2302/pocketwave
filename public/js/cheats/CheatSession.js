import { library } from '../storage.js'
import { CheatEngine } from './CheatEngine.js'
import { MemoryAdapter } from './MemoryAdapter.js'
import { identifyProfile } from './RomProfileRegistry.js'
import { EncounterManager } from './EncounterManager.js'
import { PokemonGen1Editor, verifySave } from './PokemonGen1Editor.js'
import { SaveBackupManager } from './SaveBackupManager.js'
import { TrainerBattle } from './TrainerBattle.js'
import { InventoryEditor } from './InventoryEditor.js'

export class CheatSession {
  static async create(core, id, rom, notice, safe, changed) {
    const session = new CheatSession()
    session.id = id
    session.core = core
    session.memory = new MemoryAdapter(core)
    session.engine = new CheatEngine(session.memory, id)
    session.backups = new SaveBackupManager(id, core)
    session.profile = await identifyProfile(id, rom)
    if (session.profile) {
      session.rom = rom
      session.editor = new PokemonGen1Editor(rom)
      session.manager = new EncounterManager(session.memory, session.profile, session.editor, text => {
        notice(text)
        changed?.()
      })
      session.trainer = new TrainerBattle(session, notice)
    }
    const codes = await library.setting('codes:' + id) || []
    try {
      session.engine.setCodes(safe ? codes.map(code => ({ ...code, enabled: false })) : codes)
    } catch {
      notice('Liste de triches incompatible. Aucun code appliqué.')
    }
    core.onFrame = () => {
      session.engine.frame()
      session.manager?.frame()
      session.trainer?.frame()
    }
    return session
  }

  validateRam(bytes) {
    if (!this.profile) return
    if (!verifySave(bytes)) throw new Error('Sauvegarde Jaune FR incorrecte ou somme de contrôle invalide.')
    this.editor.read(bytes)
    new InventoryEditor(bytes)
  }

  get active() {
    return Boolean(this.engine.codes.some(entry => entry.enabled) || this.manager?.enabled.size || this.manager?.encounter)
  }

  async change(reason, codes = this.engine.codes, enabled = this.manager?.enabled, encounter = this.manager?.encounter) {
    if (this.trainer?.active) throw new Error('Terminez d’abord le combat.')
    const manual = this.engine.targets(codes)
    const tools = this.manager?.plan(enabled, encounter)
    if (tools) {
      for (const kind of ['ram', 'rom']) {
        for (const address of manual[kind]) {
          if (tools[kind].has(address)) throw new Error('Conflit entre un code et un outil Pokémon actif.')
        }
      }
    }
    await this.backups.capture(reason)
    const previous = this.engine.codes
    const oldEnabled = this.manager?.enabled
    const oldEncounter = this.manager?.encounter
    try {
      this.manager?.configure(new Set(), null)
      this.engine.setCodes(codes)
      this.manager?.configure(enabled, encounter)
      await library.set('codes:' + this.id, this.engine.codes)
    } catch (error) {
      this.manager?.configure(new Set(), null)
      this.engine.setCodes(previous)
      this.manager?.configure(oldEnabled, oldEncounter)
      throw error
    }
  }

  disableAll() {
    return this.change('Désactivation globale', this.engine.codes.map(entry => ({ ...entry, enabled: false })), new Set(), null)
  }

  dispose() {
    this.engine.dispose()
    this.manager?.configure(new Set(), null)
    this.core.onFrame = null
  }
}
