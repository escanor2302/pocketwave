// Packed little-endian RGBA, matching binjgb and ImageData.
function byte(value) {
  return Math.min(255, Math.max(0, value + 0.5 | 0))
}

export function paint(r, g, b) {
  return (0xff000000 | byte(b) << 16 | byte(g) << 8 | byte(r)) >>> 0
}

export function mix(from, to, amount) {
  const w = 1 - amount
  return paint((from & 255) * w + (to & 255) * amount,
    (from >>> 8 & 255) * w + (to >>> 8 & 255) * amount,
    (from >>> 16 & 255) * w + (to >>> 16 & 255) * amount)
}

function correct(value) {
  const r = value & 255, g = value >> 8 & 255, b = value >> 16 & 255
  const l = r * 0.25 + g * 0.6 + b * 0.15
  return paint(r + (r - l) * 0.09 + 2, g + (g - l) * 0.06, b + (b - l) * 0.05 + 3)
}

// Prepare each replacement once for the current output density. RGBA pack
// offsets may be unaligned, so do not cast their payload to Uint32Array.
export function prepareTexture(bytes, size, settings) {
  if (!(bytes instanceof Uint8Array) || bytes.length !== size * size * 4) {
    throw new Error('Dimensions de texture incorrectes.')
  }
  const scale = settings.scale
  const width = 8 * scale
  const out = new Uint32Array(width * width)
  const smooth = (100 - settings.sharpness) / 400
  for (let y = 0; y < width; ++y) {
    const row = Math.floor((y + 0.5) * size / width)
    for (let x = 0; x < width; ++x) {
      const col = Math.floor((x + 0.5) * size / width)
      const idx = (row * size + col) * 4
      let value = paint(bytes[idx], bytes[idx + 1], bytes[idx + 2])
      if (smooth) {
        const a = col ? idx - 4 : idx, b = col + 1 < size ? idx + 4 : idx
        const c = row ? idx - size * 4 : idx, d = row + 1 < size ? idx + size * 4 : idx
        const avg = i => (bytes[a + i] + bytes[b + i] + bytes[c + i] + bytes[d + i]) / 4
        value = mix(value, paint(avg(0), avg(1), avg(2)), smooth)
      }
      if (settings.color) value = correct(value)
      out[y * width + x] = (value & 0xffffff) | (bytes[idx + 3] << 24)
    }
  }
  return out
}
