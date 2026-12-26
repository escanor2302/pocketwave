// The sixth digit encodes the complemented high address nibble. A long
// code also checks the previous ROM byte using digits seven and nine.
export function parseGameGenie(line) {
  if (!/^(?:[0-9a-f]{6}(?:[0-9a-f]{3})?|[0-9a-f]{3}-[0-9a-f]{3}(?:-[0-9a-f]{3})?)$/i.test(line)) {
    throw new Error('Format Game Genie attendu AAA-BBB ou AAA-BBB-CCC.')
  }
  const digits = line.replaceAll('-', '')
  const address = ((15 - parseInt(digits[5], 16)) << 12) | parseInt(digits.slice(2, 5), 16)
  if (address >= 0x8000) throw new Error('Game Genie ne peut modifier que la ROM, de 0000 à 7FFF.')
  const value = parseInt(digits.slice(0, 2), 16)
  let compare = null
  if (digits.length === 9) {
    const raw = parseInt(digits[6] + digits[8], 16)
    compare = ((raw >>> 2) | ((raw & 3) << 6)) ^ 0xba
  }
  return { address, value, compare }
}
