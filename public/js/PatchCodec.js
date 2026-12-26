// Standalone binary codec. Cartridge identity and GB header checks belong to
// the caller. IPS does not identify its source, so always verify it separately.
// Format references: https://zerosoft.zophar.net/ips.php
// https://github.com/Sir-Walrus/Flips/blob/master/bps_spec.md
const ROM_LIMIT = 8 * 1024 * 1024
const PATCH_LIMIT = 4 * ROM_LIMIT
const METADATA_LIMIT = 1024 * 1024

function bytesOf(input, limit, label) {
  const bytes = input instanceof ArrayBuffer ? new Uint8Array(input) : input
  if (!(bytes instanceof Uint8Array) || !(bytes.buffer instanceof ArrayBuffer)) {
    throw new TypeError(label + ' attendue sous forme de Uint8Array ou ArrayBuffer.')
  }
  if (bytes.length > limit) throw new RangeError(label + ' trop grande.')
  // Use native Uint8Array semantics even for Node Buffers and offset views.
  return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
}

function check(condition, message) {
  if (!condition) throw new Error(message)
}

const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0)
  return value
})

function crc32(bytes, end = bytes.length) {
  let sum = 0xffffffff
  for (let index = 0; index < end; index++) sum = (sum >>> 8) ^ crcTable[(sum ^ bytes[index]) & 255]
  return ~sum >>> 0
}

// Two passes avoid retaining unbounded record lists and avoid reallocating
// the target on every extension. Overlapping records are applied in file order.
function applyIps(source, patch) {
  function scan(target) {
    let cursor = 5
    let size = source.length
    let work = 0
    function integer(count) {
      check(cursor + count <= patch.length, 'Correctif IPS tronqué ou marqueur EOF absent.')
      let value = 0
      for (let i = 0; i < count; i++) value = value * 256 + patch[cursor++]
      return value
    }
    while (true) {
      const start = integer(3)
      if (start === 0x454f46) break
      const literal = integer(2)
      const length = literal || integer(2)
      const end = start + length
      check(length > 0, 'Répétition IPS vide.')
      check(end <= ROM_LIMIT, 'Écriture IPS au-delà de 8 Mio.')
      // Repeated overlapping RLE writes must not amplify a tiny file to
      // gigabytes of work even though the final image is small.
      work += length
      check(work <= PATCH_LIMIT, 'Trop de réécritures IPS.')
      size = Math.max(size, end)
      if (literal) {
        check(cursor + length <= patch.length, 'Données IPS tronquées.')
        if (target && start < target.length) {
          target.set(patch.subarray(cursor, cursor + Math.min(length, target.length - start)), start)
        }
        cursor += length
      } else {
        const value = integer(1)
        if (target) target.fill(value, start, end)
      }
    }
    // The optional 24-bit footer is a truncation ceiling, not a padding length.
    if (patch.length - cursor === 3) {
      const truncate = integer(3)
      check(truncate <= ROM_LIMIT, 'Taille finale IPS supérieure à 8 Mio.')
      size = Math.min(size, truncate)
    }
    check(cursor === patch.length, 'Données superflues après EOF.')
    return size
  }
  const result = new Uint8Array(scan(null))
  result.set(source.subarray(0, result.length))
  scan(result)
  return result
}

function applyBps(source, patch) {
  check(patch.length >= 19, 'Correctif BPS tronqué.')
  const footer = patch.length - 12
  const checksums = new DataView(patch.buffer, patch.byteOffset + footer, 12)
  check(crc32(patch, footer + 8) === checksums.getUint32(8, true), 'CRC32 du correctif BPS incorrect.')
  let cursor = 4
  function number(limit) {
    let value = 0
    let place = 1
    while (true) {
      check(cursor < footer, 'Nombre BPS tronqué.')
      const byte = patch[cursor++]
      value += (byte & 127) * place
      check(value <= limit, 'Nombre BPS hors limites.')
      if (byte & 128) return value
      place *= 128
      value += place
      check(value <= limit, 'Nombre BPS hors limites.')
    }
  }
  function delta() {
    const encoded = number(2 * ROM_LIMIT + 1)
    const distance = Math.floor(encoded / 2)
    return encoded & 1 ? -distance : distance
  }
  check(number(ROM_LIMIT) === source.length, 'Taille de la ROM source incompatible avec le correctif BPS.')
  check(crc32(source) === checksums.getUint32(0, true), 'CRC32 de la ROM source incompatible avec le correctif BPS.')
  const size = number(ROM_LIMIT)
  const metadataLength = number(METADATA_LIMIT)
  cursor += metadataLength
  check(cursor <= footer, 'Métadonnées BPS tronquées.')
  const target = new Uint8Array(size)
  let written = 0
  let sourceOffset = 0
  let targetOffset = 0
  while (cursor < footer) {
    const action = number(4 * ROM_LIMIT - 1)
    const length = Math.floor(action / 4) + 1
    const end = written + length
    check(end <= size, 'Écriture BPS hors de la cible.')
    switch (action & 3) {
      case 0:
        check(end <= source.length, 'Lecture BPS hors de la source.')
        target.set(source.subarray(written, end), written)
        break
      case 1:
        check(cursor + length <= footer, 'Données littérales BPS tronquées.')
        target.set(patch.subarray(cursor, cursor + length), written)
        cursor += length
        break
      case 2:
        sourceOffset += delta()
        check(sourceOffset >= 0 && sourceOffset + length <= source.length, 'Copie BPS hors de la source.')
        target.set(source.subarray(sourceOffset, sourceOffset + length), written)
        sourceOffset += length
        break
      case 3:
        targetOffset += delta()
        check(targetOffset >= 0 && targetOffset < written, 'Copie BPS depuis une zone non écrite.')
        // TargetCopy permits overlap. Newly written bytes immediately become
        // readable, so a bulk copy of the preexisting bytes would be wrong.
        for (let i = written; i < end; i++) target[i] = target[targetOffset++]
        break
    }
    written = end
  }
  check(written === size, 'Cible BPS incomplète.')
  check(crc32(target) === checksums.getUint32(4, true), 'CRC32 de la cible BPS incorrect.')
  return target
}

export function applyPatch(source, patch) {
  source = bytesOf(source, ROM_LIMIT, 'ROM source')
  patch = bytesOf(patch, PATCH_LIMIT, 'Entrée de correctif')
  const magic = String.fromCharCode(...patch.subarray(0, 5))
  if (magic === 'PATCH') return applyIps(source, patch)
  if (magic.startsWith('BPS1')) return applyBps(source, patch)
  throw new Error('Signature inconnue. Utilisez un correctif IPS ou BPS.')
}

export function createBps(source, target, metadata = '') {
  source = bytesOf(source, ROM_LIMIT, 'ROM source')
  target = bytesOf(target, ROM_LIMIT, 'ROM cible')
  if (typeof metadata !== 'string') throw new TypeError('Métadonnées BPS textuelles attendues.')
  check(metadata.length <= METADATA_LIMIT, 'Métadonnées BPS trop longues.')
  const info = new TextEncoder().encode(metadata)
  check(info.length <= METADATA_LIMIT, 'Métadonnées BPS trop longues.')
  // Each run requires at most one action byte per target byte, plus at most
  // one literal per byte. Header, lengths and three checksums fit in 32 bytes.
  const output = new Uint8Array(32 + 2 * target.length + info.length)
  output.set([0x42, 0x50, 0x53, 0x31])
  let cursor = 4
  function number(value) {
    while (value >= 128) {
      output[cursor++] = value & 127
      value = Math.floor(value / 128) - 1
    }
    output[cursor++] = value | 128
  }
  number(source.length)
  number(target.length)
  number(info.length)
  output.set(info, cursor)
  cursor += info.length
  // Keep unchanged spans as SourceRead even when short. Only actual changes
  // and any target extension appear in the patch as literal TargetRead data.
  let start = 0
  while (start < target.length) {
    const changed = source[start] !== target[start]
    let end = start + 1
    while (end < target.length && (source[end] !== target[end]) === changed) end++
    number(4 * (end - start - 1) + Number(changed))
    if (changed) {
      output.set(target.subarray(start, end), cursor)
      cursor += end - start
    }
    start = end
  }
  const checksums = new DataView(output.buffer, cursor, 12)
  checksums.setUint32(0, crc32(source), true)
  checksums.setUint32(4, crc32(target), true)
  checksums.setUint32(8, crc32(output, cursor + 8), true)
  return output.slice(0, cursor + 12)
}
