import { buildPack } from './TexturePackManager.js'

const enhanced = 'ccb5340f05e905b3d844a503fa42b38f2424edf5c005cc460e2c6ceb0502ff88'
const previous = 'd50bbefdd005a4bf275648b47698559e269f96a35d2726473d090a205a575772'

// The seven environments follow the order of the French edition's scene table.
const arenas = new Set([45, 54, 65, 92, 134, 157, 166, 177, 178])
const league = new Set([113, 118, 120, 174, 245, 246, 247])
const caves = new Set([46, 59, 60, 61, 82, 85, 108, 159, 160, 161, 162, 192, 194, 197, 198, 226, 227, 228, 232])

export function terrainId({ map, surf }) {
  if (surf) return 3
  if (league.has(map)) return 6
  if (arenas.has(map)) return 5
  if (map === 51 || (map >= 217 && map <= 220)) return 1
  if (caves.has(map)) return 2
  return map <= 36 ? 0 : 4
}

// Pattern identifiers are FNV-1a checks over 16 bytes, within a verified
// cartridge, layer, bank and slot. These are not security or pack digests.
function signature(key) {
  let hash = 2166136261
  for (let i = 0; i < 32; i += 2) {
    hash = Math.imul(hash ^ Number.parseInt(key.slice(i, i + 2), 16), 16777619)
  }
  return hash >>> 0
}

const battlePatterns = [
  [
    0x389415e3, 0x53e1f8d7, 0x6118c331, 0x0de6b797, 0xd445cc36, 0x870c30d9, 0x730c4f99, 0xd8ae0288,
    0xceb244c2, 0x8c22500f, 0xbd53813e, 0x9b6489ac, 0x1a18266e, 0xeaef265d, 0x49937b94, 0x1824894e,
    0x3494e3ce, 0x69691905, 0x6e8961d5, 0x69691905, 0x9fca47b6, 0xda74f539, 0x06aefba2, 0x15eae913,
    0xb185bc0a, 0x5be446b6, 0x708a46de, 0xb013799c, 0xecfaf6c8, 0x441efd7e, 0x25685048, 0x53499085,
    0xdfb006a4, 0x2e75baa9, 0x69691905, 0x72771fc8, 0x608efa0d, 0x99758c42, 0xe9400208, 0xc813fc11,
    0x826a3ca8, 0xdb5279e9, 0xf096baa9, 0xd2b79edb, 0xa6420745, 0xead2986b, 0x2fe46700, 0xdacb7565,
    0x9d14fe73, 0x733e220b
  ],
  [
    0x5830a45c, 0x6b57b021, 0xbcb7cb7e, 0x3cd6d70b, 0x059d62b8, 0x322e1683, 0xe50e3d0e, 0xacf043b0,
    0x75ac1380, 0x775ba50a, 0x3d4b00a3, 0x2f6e038b, 0x2d84dc26, 0x1b6b15ed, 0xca6bb53c, 0x607d1163,
    0x69691905, 0x69691905, 0x69691905, 0x69691905, 0x597be096, 0x69691905, 0x06aefba2, 0x15eae913,
    0xb185bc0a, 0x5be446b6, 0x708a46de, 0xb013799c, 0xecfaf6c8, 0x441efd7e, 0x25685048, 0x39820be5,
    0xdfb006a4, 0xc27f9e01, 0x19a9f18d, 0x98b287db, 0x70357739, 0x99758c42, 0x5451c6ad, 0x9bb7928f,
    0x18e134b1, 0x15526421, 0xf096baa9, 0x0a180b04, 0x038c8365, 0x591ea0c6, 0x18b6f400, 0xdacb7565,
    0x58acb852, 0x9e48fc7b
  ],
  [
    0xb616c57a, 0x7738e4c5, 0xda30e5a8, 0xd4fcbcaf, 0xbe26e8e7, 0x42c83687, 0xdf0a9a5b, 0xdd9008eb,
    0xd155f6b3, 0x68cc8db5, 0x6252e4cd, 0xfb499248, 0x7a5e2262, 0xc29b874a, 0x1ebed043, 0x5872667a,
    0x69691905, 0x3ba65d31, 0xaee46bbd, 0xd6867b33, 0x0a3e1c65, 0xcf9687f9, 0x54602afc, 0xdc70647b,
    0x2f8dd342, 0x134f0e0c, 0xde00ab6a, 0x1ffe1dc7, 0x16ee1a78, 0x5976d7ef, 0xa5d59005, 0x403fbf62,
    0xdea349a3, 0x1f95b03a, 0x7d87697f, 0xbdcaeb7f, 0xb5b7f817, 0x37d9f5cd, 0x6c77d5f5, 0xc245817d,
    0xbec9f615, 0x7c9a819c, 0x360779f5, 0xe6aa4705, 0xee4e1e09, 0x24b5fe54, 0x5c97133b, 0x31c79fa1,
    0xd2e303c3, 0xe4c09be5
  ],
  [
    0x68dab37c, 0x50163c59, 0xacd0b8ca, 0xaecc32fa, 0xe5000114, 0xf48a7f7c, 0xaed201a4, 0x9a231b0f,
    0xed903a46, 0x32a97122, 0x19ecdabc, 0x8ec6e2b8, 0xfdd14b25, 0x57c00c12, 0x2eec8940, 0x1357f5a1,
    0x8fd12a32, 0x729da05f, 0x195ef27e, 0xe2e434e2, 0xa3430132, 0x021b9cc9, 0x4b1cccbe, 0x1e8a014a,
    0xc8054b39, 0xd27e0b6e, 0xccc80199, 0x91e783e8, 0xe2f3e6a0, 0x861545f0, 0x25685048, 0xbf3fad2d,
    0xdfb006a4, 0x2e75baa9, 0x69691905, 0x334ebdb0, 0x377f540b, 0xf63fa595, 0x6771c2da, 0x2f7d8231,
    0xf285e0e8, 0x8001b847, 0xec8b74f4, 0xf316fa0b, 0xdc9e38e4, 0x7260ce9a, 0x96f96faf, 0x352b0dec,
    0xa13e4825, 0x0486ca26
  ],
  [
    0x262517fc, 0x262517fc, 0x262517fc, 0x262517fc, 0x262517fc, 0x262517fc, 0x262517fc, 0x262517fc,
    0x262517fc, 0x262517fc, 0x262517fc, 0x262517fc, 0x5b8f1fe2, 0x16f892a2, 0x6770736e, 0x5b8f1fe2,
    0x8d922db5, 0x0ef2ffbd, 0xafe64ea4, 0x8d922db5, 0x16f892a2, 0x0ef2ffbd, 0x80e822fe, 0xf3561a52,
    0x1a3940a8, 0xae825494, 0xae825494, 0x05a88984, 0x26a21728, 0x4949498e, 0x836a8508, 0x5306fdff,
    0xf59f8a67, 0xe246b082, 0xcaf6c22f, 0x7f0d257d, 0xcb88b980, 0x79650988, 0x08fa0305, 0xf14cad75,
    0xc8db01e1, 0x07363dbc, 0x2b19e72f, 0x08c8adef, 0x2532bf7e, 0x853834ab, 0xdb5de225, 0xf5cedc9b,
    0xecedfa6b, 0xae9a2bbd
  ],
  [
    0x521afb39, 0x521afb39, 0x521afb39, 0x521afb39, 0x521afb39, 0x521afb39, 0x521afb39, 0x521afb39,
    0x521afb39, 0x521afb39, 0x521afb39, 0x521afb39, 0x5b8f1fe2, 0xe20a5eca, 0x6770736e, 0x571ba66a,
    0x8d922db5, 0x0ef2ffbd, 0xafe64ea4, 0x8d922db5, 0xf3741920, 0x7f62990d, 0x80e822fe, 0xf3561a52,
    0x1a3940a8, 0xae825494, 0xae825494, 0x05a88984, 0x26a21728, 0x4949498e, 0x836a8508, 0xf7e0a881,
    0xb54b6368, 0x9f3046f2, 0xcaf6c22f, 0x82119040, 0xfbbd2b14, 0x719ad91d, 0xa14bae6e, 0x35a723d5,
    0x16b448be, 0x06c48ebc, 0xbdf1fbf1, 0x29e54b78, 0x9fa83efe, 0x853834ab, 0xce552e95, 0x85890ae5,
    0xf8bcfc47, 0xae9a2bbd
  ],
  [
    0x08fe3384, 0x08fe3384, 0x08fe3384, 0x08fe3384, 0x08fe3384, 0x08fe3384, 0x08fe3384, 0x08fe3384,
    0x08fe3384, 0x08fe3384, 0x08fe3384, 0x08fe3384, 0x5b8f1fe2, 0xe20a5eca, 0x6770736e, 0x571ba66a,
    0x8d922db5, 0x0ef2ffbd, 0xafe64ea4, 0x8d922db5, 0xf3741920, 0x7f62990d, 0x80e822fe, 0xf3561a52,
    0x1a3940a8, 0xae825494, 0xae825494, 0x05a88984, 0x26a21728, 0x4949498e, 0x836a8508, 0x3cca183d,
    0xf5f656cd, 0xfbe05a52, 0x4a59baef, 0x82119040, 0x43c84ee5, 0x62e7a157, 0xce8bf24e, 0xbcb6b2a5,
    0x16b448be, 0x06c48ebc, 0xbdf1fbf1, 0x29e54b78, 0x9fa83efe, 0x853834ab, 0xce552e95, 0x85890ae5,
    0xf8bcfc47, 0xae9a2bbd
  ]
]
const gardenPatterns = [
  0x69691905, 0x0b688eb3, 0xee047f1d, 0x029b13cb, 0x45955f8d, 0x1a487d59, 0x716bfbb5, 0xdd17b277,
  0xb8d91800, 0xe359a02b, 0x70de46d0, 0x997bec60, 0xf396fdb9, 0xaed7d631, 0x8e68b629, 0xf8b896a5,
  0xa48ca1c5, 0xadfef38d, 0xeede12db, 0xf63c40ed, 0x378e8ced, 0x61e3d9a3, 0xd88b9924, 0xb0546c70,
  0x8a147b46, 0x75512b27, 0x48d8b348, 0x545d63ed, 0x13aba093, 0xddb4b6b3, 0x7ff1c2cf, 0x0677867d,
  0xd112ebf1, 0xc207f529, 0x1860a7df, 0x0d07bb77, 0x586f947b, 0xbe63ca7a, 0x3c8c3d0a, 0x678806b1,
  0x9402be35, 0x9540f605, 0x210eb017, 0x61785ead, 0x91876efe, 0xcd2c9720, 0x92c71b8d, 0xdb8a80f5,
  0xcb7f2a0d, 0x8f5768f6, 0xb62cebbd, 0x9ea69232, 0xbd18a409, 0x4f026a58, 0x103d1695, 0xca39c18d,
  0xe85583ca, 0x80957343, 0x6a5f718d, 0x152d0f2b, 0xef87f8e5, 0xd5ad85bf, 0x4055c3b1, 0x1cf5197d,
  0xa995628e, 0x63771e91, 0x21dff601, 0x2ec53721, 0x8355a8ce, 0xc217be85, 0xf09618b7, 0x828a6fad,
  0xad782377, 0x7af30f5b, 0x27b7d300, 0x577d8bc5, 0x5cd7c870, 0xd4649e19, 0x0aee6c68, 0xc53ff3a5,
  0xc10a4fe7, 0xdcacfb6f, 0x12fd6cfe, 0xb2f80a36, 0xa12bb397, 0x19a7f179, 0x2b9ee777, 0x730ef3d1,
  0xdd1304d4, 0x50f03a17, 0xcfce55f5, 0x69691905, 0x71f517c1, 0xc15f9dd7, 0x69691905, 0x69691905
]
const forestPatterns = [
  0xf31ee5af, 0x6929c36f, 0xa2474def, 0xe98dd73d, 0x52b43d7e, 0x3a693b37, 0x2e4cc1c2, 0x60565b95,
  0x922d2d1c, 0x6f55f1f1, 0x973fb2b8, 0x8ced04e4, 0xace08d65, 0x0a21c647, 0x77461f12, 0xe8a07f13,
  0x3a2b778f, 0x64b337fd, 0xccc1ff02, 0xa0c51ad3, 0xe29264b9, 0x92d73059, 0xe6574049, 0xb938a3df,
  0x03e0373b, 0xfffc5b1d, 0x2982b4eb, 0xbc9d86ab, 0xc5792d85, 0x4be04588, 0x401bb0d0, 0x250fb461,
  0x1026aa16, 0xf4e60a81, 0x9e389e7f, 0xe07fe5e2, 0x4f218816, 0x57838ff0, 0x4a9024ef, 0xaa345974,
  0x3edbd2e3, 0xbcef41fd, 0xfc3cf84c, 0x588cba07, 0x730096b9, 0xe4dcd288, 0x16488d8f, 0x2af16a4d,
  0x6af81e7f, 0x1c0f4c74, 0xbef9ae6b, 0x360779f5, 0xb21ed369, 0x4a9dd8f3, 0x35350b8d
]
const cavePatterns = [
  0x69691905, 0xd05acb45, 0xaa9e89c4, 0x5f4e07cf, 0xd7335a23, 0x88a070b7, 0xc7bde073, 0x2265b744,
  0xd10ab59a, 0xbf545663, 0x5d99dff6, 0x8c99caa5, 0x291807d3, 0xd1bcd861, 0xf4e60a81, 0x9e389e7f,
  0xa88ce2c7, 0xba8eb444, 0xf596c862, 0xa0da7b6d, 0xe29264b9, 0x9444c295, 0xaacc68e3, 0x715b3c59,
  0x698a4ea2, 0xdd7cd57b, 0x95461e75, 0x1134c2dd, 0x3231ade8, 0x71902132, 0x1c0f4c74, 0xbef9ae6b,
  0x3afadc9b, 0x8bdd8662, 0x360779f5, 0xdfddb04d, 0xf376b10b, 0x209ded40, 0xfb5e0fb8, 0xa205a5c3,
  0x4b404e31, 0x7b589675, 0xe20c21d5, 0x8149e3c7, 0x350c0ec1, 0x2bff3e74, 0xb31a4371, 0x70ed66ce,
  0xa0e8eb85, 0xf231d965
]
const earlyGarden = new Map([
  [7, 0x4ca54e97],
  [20, 0x7590728d],
  [34, 0xfad09225],
  [35, 0x68691772],
  [44, 0x09580417],
  [50, 0xd4216c15],
  [51, 0x282a58e7],
  [55, 0xc9252f7d],
  [57, 0xe03cf521],
  [82, 0x7f7005f6],
  [84, 0x11d33c97]
])
const furniture = {
  floor: [0x7adca8cc],
  paving: [0xa5a603bf],
  shade: [0x7cafbc93],
  floorB: [0xb3839ab4],
  boards: [0x220f25a1],
  chair: [0x979d55ca, 0x00d86b7d, 0x5e851d8f, 0x7880b647],
  glass: [0x18d8c9eb, 0xccdf631b, 0xabb620f8, 0xf46ef7bf],
  books: [0x7c9314d1, 0x1a4445a5],
  drawer: [0xaf8c51fb, 0x411ad6c7],
  rug: [0xdf45c45d, 0xb3aafc8d],
  monitor: [0x8fb094d1, 0x0cddba3d, 0xf40f11c2, 0x49f15e3b]
}
const interfacePatterns = [
  0xb919a251, 0x3be9cfc1, 0xf11cccc1, 0x813c3ec1, 0xc165af81, 0xf4ad1bc1, 0xa7f03dc1, 0xce52f5e9,
  0xc3bd8bc1, 0x4e778437, 0x4e580705, 0x4e580705, 0x7e6ba3df, 0xc418dc5d, 0x03be48f5, 0x7e05c817,
  0x8aa6235d, 0x4b2a93e3, 0x65c3effd, 0xa397c69d, 0xd54e1705, 0x02768505, 0x570150a3, 0xa473e21f,
  0x45d82b4f, 0x64823791, 0x7a3ec645, 0xd3d1e78b, 0x4b28dee1
]
const poses = [0x029b13cb, 0xfbabec74, 0xf4593ac1]
const ripples = [
  0xb7653890, 0xc0690829, 0xa5a577cf, 0x282497a4, 0x378e8ced, 0xe61e5d58, 0xc0bdc796, 0x51430e64,
  0xa5bd69d5, 0xe29264b9
]

// Construct each illustration at double native resolution and add the
// fine-grained surface lighting at 4x. Integer primitives keep edges sharp.
// Colors inside the artist's drawing grid are 0xRRGGBB, output is RGBA.
function ink(a, b, weight = 0.5) {
  function shade(shift) {
    return Math.round(((a >> shift) & 255) * (1 - weight) + ((b >> shift) & 255) * weight)
  }
  return (shade(16) << 16) | (shade(8) << 8) | shade(0)
}

function palette(tile) {
  return Array.from(tile.colors, value => ((value & 255) << 16) | (value & 0xff00) | ((value >>> 16) & 255))
}

function grid(width, height, paper) {
  const pixels = new Uint32Array(width * height).fill(paper)
  function dot(x, y, color) {
    if (x >= 0 && x < width && y >= 0 && y < height) pixels[x + y * width] = color
  }
  function box(x, y, w, h, color) {
    const start = Math.max(0, x), end = Math.min(width, x + w)
    if (start >= end) return
    for (let j = Math.max(y, 0); j < Math.min(y + h, height); j++) {
      pixels.fill(color, j * width + start, j * width + end)
    }
  }
  function oval(x, y, w, h, color) {
    for (let j = -h; j <= h; j++) {
      const r = Math.round(w * Math.sqrt(1 - (j * j) / ((h + 0.25) ** 2)))
      box(x - r, y + j, 2 * r + 1, 1, color)
    }
  }
  function line(a, b, x, y, color) {
    const length = Math.max(Math.abs(x - a), Math.abs(y - b), 1)
    for (let i = 0; i <= length; i++) dot(Math.round(a + (x - a) * i / length), Math.round(b + (y - b) * i / length), color)
  }
  function shine(x, y, color, size = 2) {
    box(x - size + 1, y, 2 * size - 1, 1, color)
    box(x, y - size, 1, size * 2 + 1, color)
  }
  return { dot, box, oval, line, shine, pixels, width, height }
}

function extract(image, x, y, light = false) {
  const tile = new Uint8Array(4096)
  const { pixels, width } = image
  for (let v = 0; v < 32; v++) {
    for (let u = 0; u < 32; u++) {
      const at = x + (u >> 1) + (y + (v >> 1)) * width
      const value = pixels[at]
      // Restrained bevel along changes of material. No neighboring tile is sampled.
      if (value & 0x1000000) continue
      const k = light && v > 1 && v < 30 && pixels[at + (v % 2 ? width : -width)] !== value
        ? ink(value, v % 2 ? 0x192442 : 0xffffe2, 0.08) : value
      const i = (v * 32 + u) * 4
      tile[i] = k >> 16
      tile[i + 1] = (k >> 8) & 255
      tile[i + 2] = k & 255
      tile[i + 3] = 255
    }
  }
  return tile
}

function noise(x, y) {
  const seed = Math.imul(x + 97, 37559357) ^ Math.imul(y + 131, 1091677)
  return Math.imul(seed ^ (seed >>> 13), 3864333) >>> 24
}

function cloud(image, x, y, w, hue) {
  image.oval(x, y, w, 1, hue)
  image.oval(x - 2, y - 2, w >> 1, 2, hue)
  image.oval(x + 3, y - 1, w >> 2, 2, hue)
}

function fir(image, x, y, h, [deep, mid, light]) {
  const { box, line } = image
  box(x, y - h + 2, 1, h - 2, deep)
  for (let i = 0; i < 3; i++) {
    const height = Math.floor(h * (0.32 + i * 0.13))
    const top = y - h + Math.floor(h * i * 0.2)
    for (let j = 0; j < height; j++) {
      const w = Math.floor(j * 0.54)
      box(x - w, top + j, w * 2 + 1, 1, j + 2 >= height ? deep : mid)
      if (j + 2 < height) box(x - w, top + j, w + 1, 1, light)
      else if (w >= 2) line(x - w + 1, top + j, x - w + 3, top + j - 1, mid)
    }
  }
}

function grass(image, x, y, h, dark, light) {
  const { line, dot } = image
  line(x, y, x + 1, y - h, dark)
  line(x, y, x - 2, y - h + 1, dark)
  line(x, y, x + 2, y - h + 2, dark)
  line(x - 1, y, x - 3, y - h + 2, light)
  dot(x, y - h + 1, light)
}

function quartz(image, x, y, w, h, [deep, mid, light, glow]) {
  for (let i = 0; i < w; i++) {
    const cut = Math.floor(Math.abs(w * 0.4 - i) * 1.15)
    const start = y - h + cut
    image.box(x + i, start, 1, h - cut, i < w * 0.45 ? light : i < w * 0.8 ? mid : deep)
    image.box(x + i, start, 1, Math.max(1, w - cut), i < w * 0.45 ? glow : light)
    image.box(x + i, y - cut - 1, 1, cut + 1, deep)
  }
}

// A different scene for each field. No imported artwork. Each setting has
// separate distance, middle ground, platform and inset illustration planes.
const fields = [
  [0x2c7556, 0x55af59, 0x90d353, 0xc3ee69, 0xf6ffad],
  [0x154e52, 0x267d64, 0x46aa64, 0x91cf59, 0xe9f680],
  [0x3f3a70, 0x665996, 0x937bc1, 0xc2abe5, 0x9efaff],
  [0x195d9b, 0x258dc6, 0x39c5e1, 0x8febf9, 0xfaffff],
  [0x854345, 0xad6251, 0xce9263, 0xf4cb81, 0xfff1b1],
  [0x692d55, 0xa64052, 0xdd5850, 0xf99e43, 0xffec83],
  [0x35295f, 0x634387, 0x985ca3, 0xe298ab, 0xffdb72]
]
const evening = [0x412664, 0x7d4686, 0xba5484, 0xff915d, 0xffed91]

function skyline(style, paper, dusk, detailed) {
  const sky = grid(192, 48, paper)
  const { box, dot, oval, shine, line } = sky
  const [deep, mid, body, light, glow] = dusk ? evening : fields[style]
  if (style === 0 || style === 1) {
    for (let i = 0; i < 2; i++) {
      const tint = i ? light : ink(body, paper, 0.35)
      for (let x = 0; x < 192; x++) {
        const y = Math.round(7 + 4 * i + Math.sin(x / 8 + i) * 2 + Math.sin(x / 5 + i) * 2)
        box(x, y, 1, 15 - y, tint)
        if (!i) dot(x, y, ink(tint, paper))
      }
    }
    if (dusk) {
      oval(112, 6, 5, 5, glow)
      box(105, 8, 15, 2, light)
    }
    if (style === 1) {
      for (let x = 1; x < 192; x += 6) {
        fir(sky, x, 14, 8 + noise(x, 2) % 8, [mid, body, light])
      }
    } else if (detailed) {
      cloud(sky, 16, 5, 9, 0xffffe8)
      cloud(sky, 85, 6, 11, 0xfffeec)
      for (const x of [37, 46, 99, 144, 151, 175]) {
        oval(x, 10, 5, 3, mid)
        oval(x - 1, 9, 4, 3, light)
        box(x, 11, 1, 3, deep)
      }
    }
    for (let x = 0; x < 192; x++) {
      const y = 12 + noise(x, 5) % 2
      box(x, y, 1, 3, body)
      dot(x, y, glow)
      dot(x, 15, light)
    }
    for (let x = 0; x < 192; x += 3) {
      if (x >= 16 && x < 128) continue
      box(x, 16, 3, 1 + noise(x, 11) % 3, light)
      const y = 23 + noise(x, 7) % 19
      if (detailed) grass(sky, x, y, 4 + noise(x, y) % 5, body, light)
      if (x % 18 === 0) {
        grass(sky, x, 23, 8, mid, body)
        box(x - 1, 16, 3, 2, 0xff7c58)
        dot(x, 16, 0xffec90)
      }
    }
    if (style === 1) {
      for (const [x, h] of [[5, 19], [141, 27], [158, 19], [178, 24], [185, 28]]) {
        fir(sky, x, h + 4, h, [deep, mid, body])
      }
    }
  } else if (style === 2) {
    for (let x = 0; x < 192; x++) {
      const y = Math.floor(12 - 2 * Math.cos(x * 0.24) - 2 * Math.sin(x * 0.14))
      box(x, y, 1, 16 - y, body)
      dot(x, y, light)
    }
    for (let x = 0; x < 190; x += 12) {
      quartz(sky, x, 15, 10, 7 + noise(x, 6) % 8, [mid, body, light, glow])
      quartz(sky, x + 6, 15, 6, 5 + noise(x, 4) % 5, [deep, mid, body, light])
    }
    for (const x of [0, 129, 158, 177]) {
      quartz(sky, x, 26, 10, 17, [deep, mid, body, glow])
      quartz(sky, x + 8, 28, 7, 11, [mid, body, light, glow])
      if (detailed) shine(x + 5, 11, 0xffffff)
    }
    for (const x of [4, 131, 150, 179]) {
      oval(x, 37, 5, 2, mid)
      oval(x - 1, 36, 4, 2, light)
    }
  } else if (style === 3) {
    for (let x = 0; x < 192; x++) {
      const peak = Math.round(9 - 5 * Math.sin(x / 32) * Math.sin(x / 7))
      if (peak < 9) box(x, peak, 1, 10 - peak, body)
      box(x, 9, 1, 7, light)
      dot(x, 9, mid)
      if (x % 13 < 7) dot(x, 12, glow)
      if (x % 17 < 8) dot(x, 14, body)
    }
    for (const x of [7, 52, 145, 180]) cloud(sky, x, 5, 10, glow)
    for (let y = 0; y < 45; y += 5) {
      const x = 129 + noise(23, y) % 54
      box(x, y, 10, 1, glow)
      box(x + 2, y + 1, 5, 1, mid)
      if (detailed) shine(x + 3, y, glow)
    }
    box(2, 20, 10, 2, body)
    shine(8, 19, glow)
  } else {
    box(0, 9, 192, 6, body)
    box(0, 10, 192, 1, glow)
    box(0, 13, 192, 1, mid)
    box(0, 15, 192, 1, deep)
    for (let x = 0; x < 192; x += 16) {
      if (style === 4) {
        box(x, 2, 16, 7, light)
        box(x + 1, 3, 14, 6, mid)
        box(x + 2, 3, 12, 5, body)
        box(x + 2, 3, 12, 1, glow)
        box(x + 2, 4, 6, 4, 0x83dbed)
        box(x + 3, 4, 3, 3, 0xc9f7fe)
        box(x + 9, 4, 5, 4, 0x83dbed)
      } else {
        for (let i = 0; i < 13; i++) {
          const y = 7 - Math.abs(6 - i)
          box(x + i + 1, y, 1, 9 - y, i <= 6 ? mid : body)
          dot(x + i + 1, y, glow)
        }
        if (style === 6) shine(x + 7, 4, glow, 3)
        else oval(x + 7, 3, 2, 2, light)
      }
      box(x - 1, 2, 2, 12, deep)
      box(x, 3, 1, 10, light)
    }
    for (let x = 128; x < 192; x += 16) {
      line(x, 16, x + 12, 44, light)
      box(x, 24, 16, 1, light)
      box(x, 38, 16, 1, ink(light, paper))
      if (detailed && style > 4) shine(x + 7, 28 + x % 7, glow)
    }
  }
  // Blend the distance plane into the extended meadow; the full-size
  // illustration already includes the larger trees and distant flowers.
  if (!dusk && (paper & 0x1000000) && style < 2) {
    for (let y = 0; y < 48; y++) {
      for (let x = 0; x < sky.width; x++) {
        const at = y * sky.width + x, c = sky.pixels[at]
        if (c === paper) continue
        if (!style && y > 18 && x < 16) sky.pixels[at] = paper
        else if (y === 15 && c === light) sky.pixels[at] = style ? 0x99d86d : 0xb9e480
        else if (style && y < 10 && c === light) sky.pixels[at] = ink(light, mid)
      }
    }
  }
  return sky
}

function platform(style, paper, near, dusk, shadows, detailed) {
  const img = grid(128, 16, paper)
  const { oval, box, dot, shine } = img
  const [deep, mid, body, light, glow] = dusk ? evening : fields[style]
  if (shadows) oval(65, 9, 60, 6, ink(mid, paper, 0.6))
  oval(63, 8, 63, 6, deep)
  oval(63, 7, 62, 6, mid)
  oval(63, 6, 62, 5, glow)
  oval(63, 6, 60, 4, body)
  oval(63, 6, 57, 4, light)
  if (style < 2) {
    for (let x = 5; x < 124; x += 2) {
      const y = Math.floor(12 - (x - 64) ** 2 / 560)
      if (noise(x, y) & 1) box(x, y - 2, 2, 2, body)
      if (detailed && noise(x, y) % 4 === 0) grass(img, x, y, 4, mid, glow)
    }
    for (const x of [7, 15, 110, 117]) {
      grass(img, x, 7, 7, mid, body)
      if (x % 5) box(x - 1, 2, 2, 2, 0xff784d)
    }
  } else if (style === 2) {
    for (let x = 4; x < 128; x += 7) {
      const y = Math.floor(14 - (x - 64) ** 2 / 620)
      oval(x, y - 2, 4, 2, deep)
      oval(x, y - 3, 3, 2, body)
      box(x - 1, y - 5, 2, 1, light)
    }
    quartz(img, 11, 9, 5, 9, [deep, mid, body, glow])
    quartz(img, 114, 9, 5, 7, [deep, mid, body, glow])
  } else if (style === 3) {
    for (let x = 0; x < 122; x += 6) {
      const y = Math.floor(13 - (x - 64) ** 2 / 650)
      box(x, y, 4, 1, glow)
      box(x, y - 2, 6, 1, ink(mid, body))
      if (detailed && x % 24 === 0) shine(x, y - 2, glow)
    }
  } else {
    oval(63, 6, 53, 3, mid)
    oval(63, 6, 50, 3, body)
    for (let x = 13; x < 125; x += 10) {
      const y = Math.floor(13 - (x - 64) ** 2 / 520)
      box(x, y - 2, 1, 2, deep)
      if (x % 30 === 3) dot(x + 2, y - 1, glow)
    }
  }
  if (shadows) {
    const wide = near ? 44 : 39
    oval(64, 3, wide, 3, ink(body, deep, 0.38))
    oval(64, 2, wide - 5, 2, ink(body, deep, 0.7))
  }
  return img
}

function cottage(img, x, y) {
  const { box, line } = img
  box(x, y, 18, 12, 0x80544a)
  box(x + 1, y + 1, 16, 9, 0xffedb5)
  box(x + 7, y + 5, 4, 7, 0x804d3f)
  for (const k of [2, 12]) {
    box(x + k, y + 4, 4, 4, 0x67637d)
    box(x + k + 1, y + 5, 2, 2, 0x9fe5f5)
  }
  box(x + 12, y - 7, 3, 7, 0x915744)
  for (let i = 0; i < 9; i++) {
    line(x + 9 - i, y - 7 + i, x + 9 + i, y - 7 + i, i % 2 ? 0xf57841 : 0xe94e39)
  }
  line(x - 1, y + 1, x + 9, y - 8, 0xffc767)
  line(x + 9, y - 8, x + 19, y + 1, 0x842f3f)
  box(x - 1, y + 2, 21, 1, 0x923946)
}

function waterside(img) {
  const { box, shine } = img
  for (let y = 31; y < 64; y++) {
    const blue = [0x2291ce, 0x2bafd7, 0x4ed7e6, 0x8febf9][(y - 31) >> 3] || 0xaaffff
    box(0, y, 80, 1, blue)
    for (let x = 0; x < 80; x++) {
      if (noise(x, y) < 9) box(x, y, 6, 1, y % 2 ? 0x7ae8f0 : 0x3799d5)
      if (x > 50 && x < 64 && noise(x, y + 5) < 26) box(x, y, 4, 1, 0xfefbd0)
    }
  }
  box(24, 13, 1, 27, 0x70435d)
  for (let i = 0; i < 17; i++) {
    const w = Math.round(i * 0.64)
    box(23 - w, 18 + i, w, 1, i < 6 || (i > 8 && i < 13) ? 0xfffefa : 0xf77646)
    if (i > 3) box(26, 18 + i, w - 2, 1, 0xffedbb)
  }
  box(25, 13, 5, 3, 0xe8454a)
  box(12, 36, 24, 2, 0xffee8c)
  for (let i = 0; i < 4; i++) box(12 + i, 38 + i, 25 - 2 * i, 1, 0x633f5b)
  box(14, 42, 25, 1, 0x1e659d)
  for (const [x, y] of [[9, 47], [34, 55], [60, 46], [69, 37]]) shine(x, y, 0xffffff, 3)
}

function cavern(img) {
  const { box, oval, shine, dot } = img
  const gem = [0x40559d, 0x437dd8, 0x52eff5, 0xf0ffea]
  box(0, 0, 80, 64, 0x2c224c)
  oval(40, 35, 38, 29, 0x574075)
  oval(40, 35, 29, 24, 0x8560a5)
  oval(40, 36, 21, 21, 0xac91cd)
  oval(40, 37, 17, 18, 0x6daee4)
  oval(40, 38, 12, 14, 0xc3faf6)
  for (let x = 0; x < 80; x++) {
    const d = Math.abs(x - 40)
    const y = Math.floor(4 + d * d * 0.01 + 5 * Math.abs(Math.sin(x * 0.59)))
    box(x, 0, 1, y + 3, 0x472e64)
    box(x, 0, 1, y, 0x221f48)
    if (x % 8 === 3) dot(x, y + 3, 0xc5caff)
  }
  for (let y = 39; y < 64; y++) {
    const r = Math.floor(2 + (y - 37) * 0.55)
    const x = Math.round(41 + 5 * Math.sin(y / 3))
    box(0, y, 80, 1, y < 45 ? 0x7966a5 : 0x4d437c)
    box(x - r, y, r * 2, 1, y < 48 ? 0x61d8e6 : 0x4281c6)
    if (y % 3 === 0) box(x - 2, y, 5, 1, 0xb5fffa)
  }
  for (const [x, y, w, h] of [[4, 45, 11, 28], [16, 46, 8, 17], [59, 42, 7, 18], [68, 46, 10, 25], [6, 61, 8, 13], [14, 61, 9, 20], [61, 60, 8, 15]]) {
    quartz(img, x, y, w, h, gem)
    shine(x + 3, y - h + 2, 0xfaffff)
  }
}

function court(img, style) {
  const { box, line, oval, shine } = img
  const [deep, mid, body, light, glow] = fields[style]
  box(0, 0, 80, 64, deep)
  for (let x = 0; x < 80; x += 9) {
    box(x, 0, 7, 36, mid)
    box(x, 0, 2, 36, body)
  }
  box(12, 0, 56, 35, light)
  box(15, 0, 50, 35, deep)
  box(16, 2, 48, 33, mid)
  box(18, 4, 44, 31, deep)
  box(0, 35, 80, 29, body)
  for (let x = -7; x <= 87; x += 7) line(x, 35, 40 + (x - 40) * 3, 63, mid)
  for (const y of [35, 39, 45, 53, 63]) {
    box(0, y, 80, 1, mid)
    box(0, y + 1, 80, 1, light)
  }
  for (const x of [3, 65]) {
    box(x, 0, 12, 36, deep)
    box(x + 1, 0, 10, 35, body)
    box(x + 2, 0, 4, 35, light)
    box(x + 3, 0, 2, 35, glow)
    for (const y of [1, 28]) {
      box(x - 2, y, 16, 6, deep)
      box(x - 1, y, 14, 3, glow)
      box(x, y + 2, 13, 2, light)
    }
  }
  if (style === 4) {
    for (const x of [20, 34, 48]) {
      box(x, 7, 12, 21, 0x91e2ef)
      box(x, 9, 12, 3, 0xd4f8fc)
      box(x + 5, 7, 2, 20, mid)
      box(x, 15, 12, 2, mid)
    }
    box(12, 29, 55, 14, deep)
    box(14, 30, 51, 4, glow)
    box(14, 35, 51, 6, body)
    box(17, 22, 14, 9, 0x32405a)
    box(18, 23, 12, 6, 0x3c9cc1)
    box(20, 24, 7, 1, 0xedfffd)
    box(51, 25, 8, 5, 0x963c49)
    for (const x of [51, 54, 57]) oval(x, 24, 3, 4, 0x76b95a)
    oval(39, 51, 19, 5, 0x93424a)
    oval(39, 50, 16, 4, 0xfc7452)
    return
  }
  for (let y = 35; y < 64; y++) {
    const x = Math.floor(8 + (y - 35) / 3)
    box(40 - x, y, x * 2, 1, glow)
    box(42 - x, y, x * 2 - 4, 1, style === 6 ? 0x9b2b69 : deep)
    if (y % 5 === 0) box(44 - x, y, 2 * x - 8, 1, mid)
  }
  if (style === 5) {
    oval(40, 18, 13, 13, mid)
    oval(40, 18, 11, 11, glow)
    oval(40, 18, 9, 9, body)
    for (const x of [32, 45]) box(x, 12, 4, 13, deep)
    box(31, 16, 19, 4, deep)
    box(33, 13, 1, 10, glow)
    box(46, 13, 1, 10, glow)
  } else {
    for (let x = 27; x <= 53; x++) {
      const y = Math.floor(Math.min(7 + Math.abs(x - 40) * 1.5, 10 + (13 - Math.abs(x - 40)) * 0.8))
      box(x, y, 1, 22 - y, x < 41 ? glow : 0xffac43)
    }
    box(28, 23, 25, 3, 0xffbe40)
    oval(40, 18, 3, 4, 0xb43152)
    shine(39, 16, 0xffccd1)
    for (const x of [24, 56]) shine(x, 8, glow, 3)
  }
}

function postcard(style) {
  const img = grid(80, 64, 0x77c8ed)
  if (style === 2) cavern(img)
  else if (style >= 4) court(img, style)
  else {
    const { box, oval, dot, line } = img
    box(0, 11, 80, 19, 0x9ae3fa)
    box(0, 19, 80, 20, 0xc2f4f4)
    oval(56, 13, 9, 9, 0xffed97)
    oval(56, 13, 7, 7, 0xffffc4)
    cloud(img, 12, 12, 16, 0xfffced)
    cloud(img, 30, 8, 9, 0xe8feff)
    cloud(img, 67, 18, 14, 0xffffff)
    for (let x = 0; x < 80; x++) {
      const y = Math.floor(26 - Math.sin(x / 8) * 5 - Math.sin(x / 4) * 3)
      box(x, y, 1, 12, 0x66b2b3)
      box(x, y, 1, 2, 0x83ccbe)
      if (style !== 3) {
        const hill = Math.floor(31 + Math.sin(x / 9) * 5)
        box(x, hill, 1, 64 - hill, style ? 0x80b552 : 0x97ce50)
        box(x, hill, 1, 3, 0xc8ee72)
      }
    }
    if (style === 3) waterside(img)
    else {
      for (let y = 37; y < 64; y++) {
        const width = Math.floor((y - 35) / 2)
        const x = 40 + Math.round(6 * Math.sin(y / 4))
        box(x - width - 2, y, width * 2 + 5, 1, 0xcf9d60)
        box(x - width, y, width * 2 + 1, 1, 0xffdb87)
        if (y % 5 === 0) box(x - 3, y, 4, 1, 0xffedb2)
      }
      if (style === 0) {
        cottage(img, 48, 25)
        oval(16, 42, 12, 3, 0x60b950)
        box(14, 27, 5, 14, 0x7c4741)
        line(7, 26, 16, 36, 0x7c4741)
        for (const [x, y] of [[10, 25], [22, 25], [16, 19], [14, 26]]) {
          oval(x, y, 8, 7, 0x2a725c)
          oval(x - 1, y - 1, 7, 6, 0x51af55)
          oval(x - 2, y - 4, 5, 3, 0xbce74e)
        }
      } else {
        for (const [x, h] of [[9, 26], [27, 31], [53, 25], [68, 31], [19, 33], [62, 32]]) {
          fir(img, x, 40, h, [0x246e60, 0x328c6a, 0x56b662])
        }
        fir(img, 6, 55, 51, fields[1])
        fir(img, 76, 52, 48, fields[1])
      }
      for (let i = 0; i < 23; i++) {
        const x = (i * 43) % 80
        if (x > 20 && x < 57) continue
        const y = 48 + noise(x, 4) % 16
        grass(img, x, y, 4, 0x3c9047, 0xc9f76b)
        box(x - 1, y - 4, 3, 2, i % 2 ? 0xff6759 : 0xfffeea)
        dot(x, y - 4, 0xffce42)
      }
    }
  }
  return img
}

// LRU is unnecessary for bursts. A scene comprises at most a skyline,
// two platforms and a postcard. Keep a single set while slicing its cells.
let current
function fieldTile(tile, context, style, dusk = false) {
  const part = tile.index - 128
  // Mark illustration paper explicitly, before any lighting or RGBA conversion.
  const paper = palette(tile)[0] | (context.backdrop && !dusk && part < 30 ? 0x1000000 : 0)
  const detailed = context.effects === 'high'
  const shadows = context.shadows
  if (!current || current.style !== style || current.paper !== paper || current.dusk !== dusk ||
      current.shadows !== shadows || current.detailed !== detailed) {
    current = { style, paper, dusk, shadows, detailed }
  }
  if (part < 22) {
    const sky = current.sky ??= skyline(style, paper, dusk, detailed)
    const col = part < 12 ? part : part < 20 ? 8 + (part - 12) % 4 : 0
    const row = part < 12 ? 0 : part < 16 || part === 20 ? 1 : 2
    return extract(sky, 16 * col, 16 * row, detailed)
  }
  if (part < 30) {
    const near = tile.palette === 7
    const island = current[near ? 'near' : 'far'] ??= platform(style, paper, near, dusk, shadows, detailed)
    return extract(island, 16 * (part - 22), 0, detailed)
  }
  const card = current.card ??= postcard(style)
  return extract(card, 16 * ((part - 32) % 5), 16 * Math.floor((part - 32) / 5), detailed)
}

// Keep the exact fill width of the health bar. The fill tile ID
// represents the number of logical columns remaining from zero to eight.
function meter(tile) {
  const [paper, light, body, outline] = palette(tile)
  const width = (tile.index - 0x163) * 2
  const img = grid(16, 16, paper)
  const { box } = img
  box(0, 2, 16, 12, outline)
  box(0, 3, 16, 10, ink(light, outline, 0.63))
  box(0, 4, 16, 8, ink(paper, outline, 0.13))
  box(0, 4, width, 8, body)
  box(0, 4, width, 2, ink(light, paper, 0.3))
  box(0, 6, width, 2, ink(light, body, 0.6))
  box(0, 10, width, 2, ink(body, outline, 0.23))
  if (width === 16) box(15, 5, 1, 6, ink(body, outline, 0.16))
  return extract(img, 0, 0)
}

function trim(tile) {
  const [paper, light, body, deep] = palette(tile)
  const img = grid(16, 16, paper)
  const { box, oval, shine } = img
  const border = tile.index - 0x179
  const left = border === 0 || border === 4
  const upper = border <= 2
  if (border !== 3) {
    const start = border === 1 || !left ? 0 : 7
    const width = border === 1 ? 16 : 9
    box(start, 4, width, 8, deep)
    box(start, 5, width, 5, body)
    box(start, 5, width, 2, light)
    box(start, 6, width, 1, ink(light, paper, 0.42))
    box(start, 10, width, 1, ink(body, deep, 0.4))
  }
  if (border !== 1) {
    const start = border === 3 || !upper ? 0 : 7
    const height = border === 3 ? 16 : 9
    box(4, start, 8, height, deep)
    box(5, start, 5, height, body)
    box(5, start, 2, height, light)
    box(6, start, 1, height, ink(light, paper, 0.42))
    box(10, start, 1, height, ink(body, deep, 0.4))
  }
  if (border !== 1 && border !== 3) {
    oval(8, 8, 7, 7, deep)
    oval(8, 8, 5, 5, body)
    oval(8, 7, 5, 4, light)
    oval(8, 8, 3, 3, deep)
    oval(8, 8, 2, 2, body)
    shine(6, 6, paper)
  }
  return extract(img, 0, 0)
}

export function matchesHorizon(tile, context) {
  return context.id === enhanced && context.battle && tile.layer === 'win' &&
    tile.index === 128 && tile.bank === 1 && tile.palette === 5 &&
    signature(tile.key) === battlePatterns[terrainId(context)][0]
}

export function artwork(tile, context) {
  if (tile.layer === 'obj' || (context.id !== enhanced && context.id !== previous)) return null
  const { bank, index, layer } = tile
  const hash = signature(tile.key)
  if (context.id === enhanced && bank === 1 && layer === 'win' && context.battle &&
      index >= 128 && index < 180 && index !== 158 && index !== 159) {
    const style = terrainId(context)
    const expected = battlePatterns[style][index < 160 ? index - 128 : index - 130]
    if (expected !== hash || tile.palette < 4) return null
    return fieldTile(tile, context, style)
  }
  if (bank !== 0 || index < 256) return null
  if (context.id === enhanced && interfacePatterns[index - 0x162] === hash) {
    if (index >= 0x163 && index <= 0x16b) return meter(tile)
    if (index >= 0x179 && index <= 0x17e) return trim(tile)
  }
  if (context.battle || layer !== 'bg') return null
  return mapTile(tile, context, hash)
}

// Build the dusk variant on the user's device. Keys are read only from
// the verified local edition. No downloaded catalog of source tiles.
export async function demo(romBytes) {
  const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
  if (!(romBytes instanceof Uint8Array) || romBytes.length !== 1048576 ||
      hex(new Uint8Array(await crypto.subtle.digest('SHA-256', romBytes))) !== enhanced) {
    throw new Error('Cette démonstration nécessite Jaune Enhanced FR 1.1.')
  }
  const resources = []
  const used = new Set()
  for (let style = 0; style < 7; style++) {
    // All horizon and platform cells belong to our 1.1 expansion bank.
    const paper = [0xd6f7e7, 0xd6f7e7, 0xf7d6de, 0xffefc6, 0xceefff, 0xceefff, 0xceefff][style]
    for (let slot = 0; slot < 30; slot++) {
      if (slot >= 12 && slot < 22) continue
      const start = 0x77000 + 512 * style + slot * 16
      const key = hex(romBytes.subarray(start, start + 16))
      const index = slot + 128
      const palettes = slot >= 22 ? [6, 7] : [slot === 0 || slot === 11 ? 5 : 4]
      for (const palette of palettes) {
        const name = [key, index, palette].join('/')
        if (used.has(name)) continue
        used.add(name)
        const tile = { key, layer: 'win', scale: 4, bank: 1, index, palette }
        const rgba = fieldTile({ ...tile, colors: [paper] }, { shadows: true, effects: 'high' }, style, true)
        resources.push({ ...tile, rgba })
      }
    }
  }
  return buildPack({ name: 'Les sept horizons · Crépuscule', version: '1.0', roms: [enhanced], resources })
}

// A compound drawing can span several adjacent 8×8 patterns. Cut it
// before composition so the PPU still controls occlusion and clipping.
function cut(img, slot, detailed) {
  const columns = img.width >> 4
  return extract(img, (slot % columns) * 16, Math.floor(slot / columns) * 16, detailed)
}

function arbor(slot, kind, paper, shadows, detail) {
  const wide = kind === 'beech'
  const img = grid(wide ? 64 : 32, wide ? 48 : 32, paper)
  const { box, line, oval, dot } = img
  const x = img.width >> 1
  const y = img.height - 4
  const scale = wide ? 2 : 1
  if (shadows) {
    oval(x + 1, y - 1, x - 3, 4, ink(paper, 0x21505e, 0.26))
    oval(x, y - 1, x - 6, 3, ink(paper, 0x214561, 0.38))
  }
  // Continue the forest trunks into their root tiles just below this image.
  if (wide) {
    box(25, 33, 14, 15, 0x513242)
    box(28, 33, 6, 15, 0xbc7343)
    box(27, 35, 3, 13, 0xe7a651)
    box(33, 40, 4, 8, 0x8c4e3b)
  }
  // Trunk, two roots and a fork.
  box(x - 3 * scale, y - 12, 6 * scale, 12, 0x4e3843)
  box(x - 2 * scale, y - 7, 3 * scale, 7, 0x926042)
  box(x - 2 * scale, y - 4, 2, 4, 0xe9a256)
  line(x, y - 5, x + 5 * scale, y + 1, 0x493643)
  line(x - 2, y - 4, x - 5 * scale, y, 0x6f443e)
  const bush = kind === 'bush'
  const tree = kind === 'tree'
  const shades = bush ? [0x254655, 0x257265, 0x489e56, 0x7cc545, 0xc4e45b]
    : wide ? [0x164758, 0x187064, 0x329e65, 0x5bc45e, 0xafe559]
      : [0x174b56, 0x206b59, 0x35995a, 0x71c84e, 0xbae967]
  function crown(cx, cy, r) {
    const h = Math.round(r * 0.83)
    oval(cx, cy, r, h, shades[0])
    oval(cx - 1, cy - 1, r - 1, h - 1, shades[1])
    oval(cx - 1, cy - 2, r - 1, h - 2, shades[2])
    oval(cx - 2, cy - 3, r - 3, h - 3, shades[3])
    if (detail) {
      for (let i = 0; i < r; ++i) {
        const a = cx + (noise(i, cy) % (r * 2 - 4)) - r + 2
        const b = cy + noise(cx, i) % h - Math.floor(h * 0.6)
        const c = shades[b < cy - 2 ? 4 : b < cy ? 3 : 1]
        box(a, b, 2, 1, c)
        dot(a + 1, b - 1, c)
      }
    }
    if (r >= 8) {
      // Overhanging leaves along the lower edge break up the round masses.
      for (let k = -r + 3; k < r - 1; k += 4) {
        const rise = Math.round(k * k / (2 * r))
        const b = cy + h - rise - 3 + noise(k, cx) % 3
        oval(cx + k, b, 3, 2, shades[0])
        oval(cx + k - 1, b - 1, 3, 2, shades[1])
        box(cx + k - 2, b - 3, 3, 2, shades[2])
        dot(cx + k - 1, b - 3, shades[3])
      }
    }
    box(cx - 3, cy - h + 1, 4, 1, shades[4])
    dot(cx - 4, cy - h + 2, shades[4])
  }
  if (wide) {
    crown(23, 30, 12); crown(38, 29, 13)
    crown(12, 28, 12); crown(50, 27, 13)
    crown(17, 18, 13); crown(42, 17, 14)
    crown(31, 25, 13); crown(30, 11, 13)
  } else if (kind === 'shrub') {
    crown(10, 12, 8); crown(22, 12, 8); crown(16, 16, 8)
    box(11, 26, 10, 2, 0x5d923f)
  } else {
    crown(10, 17, 10); crown(22, 18, 9); crown(17, 19, 8)
    crown(8, 12, 7); crown(22, 12, 8)
    crown(15, tree ? 8 : 10, tree ? 9 : 8)
    if (bush) {
      for (const [a, b] of [[6, 14], [18, 10], [22, 18], [13, 19]]) {
        oval(a, b, 1, 1, 0xf5774e)
        dot(a, b - 1, 0xffdf8c)
      }
    }
  }
  return cut(img, slot, detail)
}

function lawn(seed, paper, dark, detail) {
  const img = grid(16, 16, paper)
  const tone = ink(paper, dark, 0.15)
  const highlight = ink(paper, 0xfff09a, 0.27)
  for (let i = 0; i < (detail ? 5 : 2); i++) {
    const x = noise(seed, i) % 14, y = noise(i, seed) % 14
    img.box(x, y, 2, 1, i % 2 ? tone : highlight)
  }
  if (seed % 2 === 0) grass(img, 9, 8, 3, ink(paper, dark, 0.37), highlight)
  return extract(img, 0, 0)
}

function cobbles(seed, paper, dark, detail) {
  const img = grid(16, 16, paper)
  const shadow = ink(paper, dark, 0.26)
  for (let n = 0; n < (detail ? 3 : 1); n++) {
    const x = 2 + noise(seed, n) % 11, y = 2 + noise(n, seed) % 12
    img.box(x, y, n + 1, 1, shadow)
    img.box(x - 1, y - 1, n + 1, 1, ink(paper, 0xffffe5, 0.26))
  }
  return extract(img, 0, 0)
}

function waves(palette, phase, detail) {
  const [shimmer, sky, blue, deep] = palette
  const img = grid(16, 16, ink(blue, sky, 0.18))
  const { box, dot } = img
  for (let i = 0; i < 16; ++i) {
    const x = (i + phase * 2) % 16
    const y = (17 - i + phase * 2) % 16
    box(i, 3 + (x < 7 ? 1 : 0), 1, 2, sky)
    box(i, 10 + (y < 8 ? 1 : 0), 1, 2, ink(blue, sky))
    if (x > 6 && x < 11) dot(i, 3, shimmer)
    if (x === 3 || x === 4) dot(i, 5, shimmer)
    if (x < 9) dot(i, 7, ink(blue, deep, 0.28))
    if (detail && y > 1 && y < 5) dot(i, 12, shimmer)
    if (detail && y === 13) dot(i, 2, sky)
  }
  return extract(img, 0, 0, detail)
}

function wildflower(paper, phase) {
  const img = grid(16, 16, paper)
  const { box, oval, line } = img
  const x = [8, 10, 6][phase]
  line(8, 12, x, 6, 0x2d7654)
  oval(8, 13, 5, 1, ink(paper, 0x347a58, 0.42))
  for (const [a, b] of [[4, 11], [11, 10]]) {
    oval(a, b, 3, 2, 0x28784b)
    box(a - 1, b - 1, 3, 1, 0xabe23c)
  }
  for (const [a, b] of [[-2, 0], [1, -2], [3, 1], [1, 3], [-2, 2]]) {
    oval(x + a, 5 + b, 2, 2, 0xcb4838)
    oval(x + a, 4 + b, 2, 1, 0xff7855)
  }
  oval(x, 5, 2, 2, 0xffbd36)
  box(x - 1, 4, 2, 1, 0xffffbf)
  return extract(img, 0, 0, true)
}

function tallGrass(detail) {
  const img = grid(16, 16, 0x69bd58)
  for (let j = 0; j < 3; j++) {
    for (let x = 0; x < 18; x += 5) {
      const y = 5 * j + 4 + noise(x, j) % 2
      grass(img, x + j % 3, y, 5 + noise(y, x) % 3, 0x2c8e50, 0x8fdb60)
      img.box(x + j % 3, y, 3, 1, 0x277d57)
      if (detail && x % 2) img.dot(x + j % 3, y - 3, 0xc6f676)
    }
  }
  return extract(img, 0, 0, detail)
}

const maple = [0x40, 0x41, 0x50, 0x51]
const hedge = [0x2a, 0x2b, 0x3a, 0x3b]
const shrub = [0x2d, 0x2e, 0x3d, 0x3e]
const beech = [4, 5, 6, 7, 0x23, 0x15, 0x16, 0x17, 0x24, 0x25, 0x26, 0x27]
const entry = [0x0b, 0x0c, 0x1b, 0x1c]
const plaque = [0x46, 0x47, 0x56, 0x57]

function garden(n, tile, p, shadows, detail) {
  const [paper, light, body, outline] = p
  let slot = maple.indexOf(n)
  if (slot !== -1) return arbor(slot, 'tree', paper, shadows, detail)
  slot = hedge.indexOf(n)
  if (slot !== -1) return arbor(slot, 'bush', paper, shadows, detail)
  slot = shrub.indexOf(n)
  if (slot !== -1) return arbor(slot, 'shrub', paper, shadows, detail)
  if (n === 0x52) return tallGrass(detail)
  if (n === 0x2c || (n === 0x23 || n === 0x39) && tile.palette === 1) return lawn(n, paper, body, detail)
  if ([0x23, 0x39, 0x0d, 0x11].includes(n)) return cobbles(n, paper, outline, detail)
  const img = grid(16, 16, paper)
  const { box, dot, line, oval } = img
  if ([0x07, 0x12, 0x17, 0x53].includes(n)) {
    box(0, 0, 16, 16, body)
    for (const y of [0, 8]) {
      const shift = (n === 0x17 ? y !== 0 : y === 0) ? 0 : 4
      for (let x = shift - 8; x < 16; x += 8) {
        box(x, y, 8, 1, outline)
        box(x, y + 1, 7, 6, light)
        box(x + 1, y + 1, 5, 1, ink(light, paper, 0.6))
        box(x + 1, y + 2, 2, 2, ink(light, paper, 0.33))
        box(x + 6, y + 3, 1, 4, body)
        box(x + 1, y + 6, 5, 1, body)
        box(x + 7, y, 1, 8, ink(body, outline, 0.62))
      }
    }
    if (n === 0x07 || n === 0x53) {
      box(0, 0, 16, 3, outline)
      box(0, 1, 15, 1, light)
      box(0, 2, 14, 1, paper)
    }
    if (n === 0x17) {
      box(0, 11, 16, 5, outline)
      box(0, 12, 16, 1, light)
      box(0, 13, 16, 1, body)
    }
  } else if ([0x22, 0x4b, 0x0f, 0x1f].includes(n)) {
    for (let i = 0; i < 2; i++) {
      const y = 8 * i
      box(0, y, 16, 1, ink(paper, light, 0.7))
      box(0, y + 1, 16, 1, ink(paper, 0xffffff, 0.8))
      box(n === 0x4b ? 2 + i * 8 : i * 8, y, 1, 8, ink(paper, light))
    }
    if (n === 15 || n === 31) {
      box(n === 15 ? 0 : 10, 0, 6, 16, outline)
      box(n === 15 ? 1 : 11, 0, 4, 16, body)
      box(n === 15 ? 2 : 12, 0, 1, 16, light)
    }
  } else if (n === 0x0a) {
    box(0, 1, 16, 14, outline)
    box(1, 2, 14, 10, body)
    box(2, 3, 13, 6, light)
    for (const x of [2, 6, 7, 13]) line(x, 3, x - 4, 8, 0xf3ffff)
    box(0, 9, 16, 1, ink(body, outline))
    box(0, 12, 16, 2, paper)
  } else if (entry.includes(n)) {
    const art = grid(32, 32, outline)
    art.box(2, 2, 28, 2, paper)
    for (const x of [3, 17]) {
      art.box(x, 5, 12, 23, body)
      art.box(x + 1, 6, 10, 12, outline)
      art.box(x + 2, 7, 8, 9, light)
      for (const k of [3, 4, 7]) art.line(x + k + 1, 7, x + k - 1, 12, 0xe8ffff)
      art.box(x + 1, 20, 10, 6, outline)
      art.box(x + 2, 21, 8, 4, body)
      art.box(x + (x === 3 ? 9 : 2), 18, 2, 2, 0xffef89)
    }
    art.box(1, 29, 30, 2, paper)
    return cut(art, entry.indexOf(n), detail)
  } else if (plaque.includes(n)) {
    const art = grid(32, 32, paper)
    if (shadows) art.oval(16, 28, 10, 3, ink(paper, body))
    art.box(13, 12, 6, 17, outline); art.box(14, 13, 3, 15, body)
    art.box(1, 3, 30, 19, outline); art.box(2, 4, 28, 15, body)
    art.box(3, 5, 26, 13, light); art.box(3, 5, 26, 2, paper)
    for (const y of [9, 13]) art.box(7, y, y === 9 ? 18 : 13, 2, ink(body, outline, 0.42))
    for (const x of [4, 27]) art.dot(x, 10, outline)
    return cut(art, plaque.indexOf(n), detail)
  } else if (n === 0x0e || n === 0x55) {
    const offset = n === 0x0e ? 0 : 16
    if (shadows) oval(9, 26 - offset, 6, 3, ink(paper, body, 0.33))
    box(0, 10 - offset, 16, 9, outline)
    box(0, 11 - offset, 16, 6, body)
    box(0, 11 - offset, 16, 3, light)
    for (let i = 0; i < 6; i++) {
      box(2 + i, 7 - i - offset, 12 - i * 2, 19 + i, outline)
      if (i > 0) box(2 + i, 9 - i - offset, 12 - 2 * i, 16 + i, i < 3 ? light : paper)
    }
    box(3, 9 - offset, 2, 15, paper)
    box(11, 9 - offset, 2, 16, body)
    dot(6, 14 - offset, body)
  } else if ([0x32, 0x54, 0x31, 0x33].includes(n)) {
    const edge = n === 0x32 || n === 0x54
    box(0, 0, 16, 16, ink(body, light, 0.18))
    for (let k = 0; k < 16; k++) {
      const d = 3 + Math.round(1.2 * Math.sin(k / 3))
      for (let l = 0; l < 10; l++) {
        const c = l < d ? outline : l < d + 2 ? ink(outline, body) : l < d + 4 ? light : l === d + 4 ? paper : body
        if (edge) dot(n === 0x32 ? l : 15 - l, k, c)
        else dot(k, l, c)
      }
      if (k % 7 === 0) dot(edge ? 6 : k, edge ? k : 11, paper)
    }
  } else if ([0x34, 0x36, 0x37].includes(n)) {
    for (let x = 0; x < 16; x++) {
      const h = 2 + noise(n, x) % 2
      if (n === 0x36 && x < 3 || n === 0x34 && x > 12) continue
      box(x, h, 1, 12, light)
      box(x, h + 1, 1, 1, paper)
      box(x, 6, 1, 6, body)
      box(x, 12, 1, 2, outline)
      if (x % 8 === 1) box(x, 7, 1, 4, ink(outline, body))
      if (x % 8 === 2) box(x, 6, 1, 3, light)
      if (shadows) box(x, 14, 1, 2, ink(body, outline))
    }
  } else return null
  return extract(img, 0, 0, detail)
}

const basalt = [0x0c, 0x0d, 0x1c, 0x1d]
const crystal = [0x2b, 0x2c, 0x2d, 0x2e]
const boulder = [2, 3, 0x12, 0x13]
const drawers = new Map(Object.entries(furniture).flatMap(([type, cells]) =>
  cells.map((key, slot) => [key, { type, slot, isLarge: cells.length === 4 }])))

function indoors(hash, p, shadows, detail) {
  const match = drawers.get(hash)
  if (!match) return null
  const { type, slot, isLarge } = match
  const [paper, light, body, outline] = p
  const img = grid(isLarge || type === 'books' || type === 'drawer' ? 32 : 16,
    isLarge || type === 'rug' ? 32 : 16, paper)
  const { box, line, dot, oval } = img
  switch (type) {
    case 'floor':
    case 'paving':
    case 'shade':
    case 'floorB': {
      box(0, 0, 16, 16, light)
      box(0, 0, 16, 1, ink(body, outline, 0.3))
      box(0, 1, 16, 1, paper)
      if (type !== 'floor') {
        box(0, 0, 1, 16, body)
        box(1, 1, 1, 15, paper)
        line(7, 1, 1, 7, ink(light, paper))
        line(8, 1, 1, 8, ink(light, paper))
      } else {
        box(1, 9, 8, 1, ink(body, light, 0.65))
        box(6, 6, 5, 1, ink(light, paper))
      }
      break
    }
    case 'boards':
      box(0, 0, 16, 16, light)
      box(0, 0, 16, 1, outline)
      box(0, 1, 16, 2, paper)
      box(0, 11, 16, 4, body)
      box(0, 14, 16, 2, outline)
      box(6, 6, 5, 1, ink(light, body))
      dot(4, 9, ink(light, paper))
      break
    case 'rug':
      box(0, 0, 16, 32, body)
      for (const y of [0, 26]) {
        box(0, y, 16, 6, outline)
        box(0, y + 1, 16, 4, light)
        box(0, y + 2, 16, 2, paper)
      }
      for (let i = 0; i < 8; i++) {
        const d = Math.min(i, 7 - i)
        for (const n of [-1, 1]) box(7 + n * d * 2, 8 + i * 2, 2, 2, light)
      }
      break
    case 'books': {
      box(0, 0, 32, 16, outline)
      box(1, 1, 30, 2, light)
      for (let x = 2; x < 30; x += 4) {
        const y = 4 + x % 3
        box(x, y, 3, 15 - y, [0x629fb9, 0xd55d55, 0xe9a44d][x % 3])
        box(x, y + 1, 3, 1, paper)
        dot(x + 1, 13, light)
      }
      break
    }
    case 'drawer':
      box(0, 0, 32, 16, outline)
      box(2, 1, 28, 12, body)
      box(3, 2, 26, 8, light)
      box(4, 2, 24, 1, paper)
      box(11, 5, 10, 4, outline)
      box(12, 5, 8, 2, 0xffc258)
      box(13, 5, 3, 1, paper)
      break
    case 'chair':
      if (shadows) oval(16, 27, 13, 3, ink(light, paper))
      box(6, 16, 4, 12, outline)
      box(22, 16, 4, 12, outline)
      box(4, 4, 24, 16, outline)
      box(5, 5, 22, 11, body)
      box(6, 5, 20, 5, light)
      box(7, 6, 10, 1, paper)
      for (const x of [10, 16, 22]) oval(x, 12, 1, 1, outline)
      box(2, 16, 28, 8, outline)
      box(3, 17, 26, 5, light)
      box(3, 20, 26, 2, body)
      box(4, 17, 10, 1, paper)
      break
    case 'glass':
      box(0, 0, 32, 32, outline)
      box(2, 1, 28, 29, body)
      box(5, 3, 22, 28, outline)
      box(6, 4, 20, 25, light)
      box(8, 6, 16, 11, outline)
      box(9, 7, 14, 8, 0x498bc3)
      box(9, 7, 14, 5, 0x73d9fa)
      line(11, 10, 15, 7, 0xffffff)
      box(8, 20, 16, 8, body)
      box(9, 21, 14, 6, light)
      oval(22, 18, 2, 2, outline)
      dot(21, 17, 0xffde37)
      break
    case 'monitor':
      box(1, 0, 30, 28, outline)
      box(2, 1, 28, 25, body)
      box(2, 1, 26, 2, light)
      box(4, 4, 24, 18, outline)
      box(5, 6, 22, 14, 0x2f587f)
      box(8, 8, 15, 2, 0x95eadb)
      box(8, 12, 9, 1, 0x64becd)
      box(8, 14, 11, 1, 0x64becd)
      dot(25, 24, 0xaaff48)
      box(12, 28, 9, 2, outline)
      box(7, 30, 18, 2, body)
      break
    default: return null
  }
  return cut(img, slot, detail)
}

function minerals(n, p, detail) {
  const [paper, light, body, outline] = p
  if (n === 5) return cobbles(n, light, outline, detail)
  if (n === 0x20) {
    // Layered basalt rather than walkable ground.
    const wall = grid(16, 16, ink(body, outline))
    for (const [x, y, w, h] of [[3, 3, 4, 3], [12, 4, 4, 4], [8, 11, 5, 4], [0, 12, 3, 3], [16, 12, 3, 3]]) {
      wall.oval(x, y, w, h, body)
      wall.oval(x - 1, y - 1, w - 1, h - 1, ink(light, body, 0.79))
      if (detail) wall.box(x - 2, y - h + 1, w - 1, 1, ink(light, body))
    }
    return extract(wall, 0, 0, detail)
  }
  if (n === 0x10) {
    const row = grid(16, 16, ink(body, outline))
    quartz(row, 2, 15, 9, 14, [outline, body, light, paper])
    quartz(row, 9, 15, 6, 10, [outline, body, light, paper])
    if (detail) row.shine(6, 3, paper)
    return extract(row, 0, 0, detail)
  }
  const img = grid(32, 32, paper)
  const { box, oval } = img
  if (basalt.includes(n)) {
    box(0, 0, 32, 32, outline)
    for (const [x, y] of [[4, 7], [18, 4], [23, 16], [9, 18], [3, 27], [20, 28]]) {
      oval(x, y, 8, 6, body)
      oval(x - 1, y - 2, 6, 4, light)
      box(x - 3, y - 5, 4, 2, paper)
    }
    return cut(img, basalt.indexOf(n), detail)
  }
  if (crystal.includes(n)) {
    box(0, 0, 32, 32, outline)
    for (const [x, y, w, h] of [[3, 27, 8, 18], [10, 30, 12, 29], [22, 25, 8, 16]]) {
      quartz(img, x, y, w, h, [outline, body, light, paper])
      img.shine(x + 3, y - h + 4, 0xffffff, 3)
    }
    return cut(img, crystal.indexOf(n), detail)
  }
  if (boulder.includes(n)) {
    oval(16, 16, 15, 14, outline)
    oval(15, 15, 13, 12, body)
    oval(13, 12, 11, 10, light)
    oval(11, 9, 7, 5, ink(light, paper))
    box(7, 8, 8, 2, paper)
    img.line(20, 13, 9, 25, body)
    img.line(17, 16, 9, 16, body)
    return cut(img, boulder.indexOf(n), detail)
  }
  return null
}

function mapTile(tile, c, hash) {
  const n = tile.index - 256, set = c.tileset
  const p = palette(tile), detail = c.effects === 'high'
  const shadows = c.shadows
  // Warm caulked decks and cool polished office / lift flooring.
  if (set === 13 && n === 4 && hash === 0x1850eb4d) {
    const [paper, light, body, outline] = p
    const deck = grid(16, 16, light)
    deck.box(0, 0, 16, 1, ink(outline, body))
    deck.box(0, 1, 16, 2, paper)
    deck.box(0, 13, 16, 2, ink(light, body))
    deck.box(0, 15, 16, 1, body)
    deck.box(6, 6, 9, 1, ink(body, light, 0.62))
    deck.box(2, 9, 6, 1, ink(light, paper))
    deck.dot(2, 5, outline)
    deck.dot(13, 11, outline)
    return extract(deck, 0, 0, detail)
  }
  if ((set === 18 || set === 22) && n === 1 && hash === 0x20deb7cc) {
    const [paper, light, body, outline] = p
    const slab = grid(16, 16, light)
    slab.box(0, 0, 16, 1, body)
    slab.box(0, 0, 1, 16, body)
    slab.box(1, 1, 15, 1, paper)
    slab.box(1, 1, 1, 15, paper)
    slab.dot(0, 0, ink(body, outline))
    if (detail) {
      for (const x of [7, 8, 11]) slab.line(x, 2, 2, x, ink(light, paper, 0.74))
      slab.box(4, 14, 11, 1, ink(body, light, 0.65))
    }
    return extract(slab, 0, 0, detail)
  }
  if (n === 20 && ripples.includes(hash)) return waves(p, ripples.indexOf(hash) % 5, detail)
  if (set === 0 && n === 3 && poses.includes(hash)) return wildflower(p[0], poses.indexOf(hash))
  if (set === 0 && (gardenPatterns[n] === hash || (c.id === previous && earlyGarden.get(n) === hash))) {
    return garden(n, tile, p, shadows, detail)
  }
  if (set === 3 && forestPatterns[n] === hash) {
    if (beech.includes(n)) return arbor(beech.indexOf(n), 'beech', p[0], shadows, detail)
    if (n === 0x30) return cobbles(n, p[0], p[3], detail)
    if (n === 0x20 || n === 0x34) return lawn(n, p[1], p[2], detail)
  }
  if (set === 17 && cavePatterns[n] === hash) return minerals(n, p, detail)
  if (set === 23) {
    const source = gardenPatterns.indexOf(hash)
    if (source !== -1) return garden(source, tile, p, shadows, detail)
  }
  return indoors(hash, p, shadows, detail)
}
