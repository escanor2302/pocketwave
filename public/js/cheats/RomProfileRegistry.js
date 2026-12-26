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
export async function identifyProfile(id, bytes) {
  const profile = profiles.get(id)
  if (!profile) return null
  // Recheck stored bytes before interpreting saved game data, even on resume.
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  const digest = Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('')
  if (digest !== id) throw new Error('La ROM enregistrée est endommagée. Vérifiez votre copie locale.')
  return profile
}
