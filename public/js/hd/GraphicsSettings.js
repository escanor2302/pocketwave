import { library } from '../storage.js'
import { TexturePackManager } from './TexturePackManager.js'

export const defaults = Object.freeze({
  mode: 'normal', scale: 3, sharpness: 100, effects: 'high',
  shadows: true, color: false, battery: false
})

export function sanitize(value) {
  const settings = { ...defaults }
  if (['normal', 'hd', 'custom'].includes(value?.mode)) settings.mode = value.mode
  if ([1, 2, 3, 4].includes(value?.scale)) settings.scale = value.scale
  if (Number.isInteger(value?.sharpness) && value.sharpness >= 0 && value.sharpness <= 100) {
    settings.sharpness = value.sharpness
  }
  if (value?.effects === 'low') settings.effects = 'low'
  for (const option of ['shadows', 'color', 'battery']) {
    if (typeof value?.[option] === 'boolean') settings[option] = value[option]
  }
  return settings
}

export const loadSettings = async id => sanitize(await library.setting('graphics:' + id))
export const saveSettings = (id, value) => library.set('graphics:' + id, sanitize(value))

export async function graphicsFor(id) {
  const settings = await loadSettings(id)
  let resources = []
  if (settings.mode === 'custom') {
    resources = await (await new TexturePackManager(id).load()).resources()
    if (!resources.length) settings.mode = 'normal'
  }
  return { settings, resources }
}
