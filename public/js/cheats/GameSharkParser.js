// 01 VV LL HH writes VV to HHLL. On the GBC, 9n selects a WRAM bank.
export function parseGameShark(line) {
  if (!/^[0-9a-f]{8}$/i.test(line)) throw new Error('Un code GameShark contient 8 chiffres hexadécimaux.')
  const type = parseInt(line.slice(0, 2), 16)
  const value = parseInt(line.slice(2, 4), 16)
  const address = parseInt(line.slice(6) + line.slice(4, 6), 16)
  if (address < 0xc000 || address >= 0xe000) {
    throw new Error('Seule la mémoire de travail C000 à DFFF est accessible avec GameShark.')
  }
  if (type === 1) return { address, value, bank: null }
  if (type >= 0x90 && type <= 0x97 && address >= 0xd000) {
    return { address, value, bank: (type & 7) || 1 }
  }
  throw new Error('Utilisez le préfixe 01 ou, sur GBC, 90 à 97 dans D000 à DFFF.')
}
