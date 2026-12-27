// All offsets below were located on the French cartridge. ROM offsets are
// physical offsets, RAM addresses are in the CPU address space.
export const yellowFR = Object.freeze({
  hash: '77b31f874fd877fbf48757f315ffc3144e06fc7222aba6ac4eda2045ebf5d3fa',
  title: 'Pokémon Jaune · FR',
  wild: 0x138c0, chance: 0x138a3, capture: 0xd44d, experience: 0x552c3, collision: 0xa67,
  battle: 0xd05b, enemy: 0xcfe9, ally: 0xd018, party: 0xd167,
  bag: 0xd321, money: 0xd34b
})

const profiles = new Map([[yellowFR.hash, yellowFR]])
// Only verified graphical builds share the original French RAM layout.
for (const [hash, title] of [
  ['ccb5340f05e905b3d844a503fa42b38f2424edf5c005cc460e2c6ceb0502ff88', 'Jaune Enhanced · FR 1.1'],
  ['d50bbefdd005a4bf275648b47698559e269f96a35d2726473d090a205a575772', 'Jaune Enhanced · FR 1.0'],
  ['69284f497916b958bdf6eed12d6d3d3c3388799016d7f374279643df38f90406', 'Jaune Enhanced · Pilote FR']
]) {
  profiles.set(hash, Object.freeze({ ...yellowFR, hash, title, sourceHash: yellowFR.hash }))
}

export function editionName(id) {
  const entry = profiles.get(id)
  return entry?.sourceHash ? entry.title : null
}

export async function identifyProfile(id, bytes) {
  const profile = profiles.get(id)
  if (!profile) return null
  // Recheck stored bytes before interpreting saved game data, even on resume.
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  const digest = Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('')
  if (digest !== id) throw new Error('La ROM enregistrée est endommagée. Vérifiez votre copie locale.')
  return profile
}
