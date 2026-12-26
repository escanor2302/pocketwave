// Original indexed pixel landscape and home-screen icon. No external assets.
import { writeFileSync } from 'node:fs'
import { deflateSync, crc32 } from 'node:zlib'

function u32(number) {
  const data = Buffer.alloc(4)
  data.writeUInt32BE(number)
  return data
}
function chunk(name, data) {
  const bytes = Buffer.concat([Buffer.from(name), data])
  return Buffer.concat([u32(data.length), bytes, u32(crc32(bytes))])
}
function surface(width, height) {
  const pixels = Buffer.alloc((width * 3 + 1) * height)
  function rect(x, y, w, h, color) {
    x = Math.round(x)
    y = Math.round(y)
    for (let row = Math.max(0, y); row < Math.min(y + h, height); row++) {
      for (let col = Math.max(0, x); col < Math.min(x + w, width); col++) {
        pixels.writeUIntBE(parseInt(color, 16), row * (width * 3 + 1) + 1 + col * 3, 3)
      }
    }
  }
  function save(name) {
    writeFileSync(new URL('../public/assets/' + name + '.png', import.meta.url), Buffer.concat([
      Buffer.from('89504e470d0a1a0a', 'hex'),
      chunk('IHDR', Buffer.concat([u32(width), u32(height), Buffer.from([8, 2, 0, 0, 0])])),
      chunk('IDAT', deflateSync(pixels, { level: 9 })), chunk('IEND', Buffer.alloc(0))
    ]))
  }
  return { rect, save }
}

for (const size of [180, 192, 512]) {
  const { rect, save } = surface(size, size)
  rect(0, 0, size, size, '171823')
  const unit = size / 32
  for (const [i, h] of [6, 14, 21, 12, 6].entries()) {
    for (let j = 0; j < h * unit; j++) {
      const offset = (j / unit - h / 2)
      rect((6.4 + 4 * i - offset * 0.21) * unit, 16 * unit + j - h * unit / 2,
        Math.round(3 * unit), 1, i < 3 ? 'ff6b42' : 'ff9851')
    }
  }
  save('icon-' + size)
}

const { rect, save } = surface(240, 216)
let seed = 1219
function rand(max) {
  seed = Math.imul(1664525, seed) + 1013904223 >>> 0
  return Math.floor(seed / 4294967296 * max)
}
const pixel = (x, y, color) => rect(x, y, 1, 1, color)
const horizon = 122
const sky = ['24204f','30265f','3c2b72','4c317f','633889','843f91','a64691','c44c89',
  'df5683','ef6179','ff7566','ff8e5e','ffa55b','ffc26a','ffca74']
for (let y = 0; y < horizon; y++) {
  const index = Math.floor(y / 8.5)
  rect(0, y, 240, 1, sky[index])
  if (y % 8.5 < 1.5 && index > 0) {
    for (let x = y % 2; x < 240; x += 2) pixel(x, y, sky[index - 1])
  }
}
for (let i = 0; i < 94; i++) {
  const x = rand(240), y = rand(61)
  pixel(x, y, ['bca1ea', '7b67be', 'ffdda7', 'ffbec3'][rand(4)])
}
for (const [x, y] of [[37, 26], [90, 12], [201, 34], [167, 17], [66, 42], [145, 39]]) {
  rect(x - 1, y, 3, 1, 'f8a9ca')
  rect(x, y - 2, 1, 5, 'ffc9c6')
  pixel(x, y, 'fffcd5')
}
for (let i = 0; i < 21; i++) rect(175 - i, 25 + Math.floor(i / 2), 1, 1, i < 13 ? '9162ae' : 'ffbdcd')
rect(154, 35, 3, 1, 'ffedc2')

// Warm edges catch the last light beneath the cloud banks.
function cloud(x, y, w, color, edge) {
  for (let i = 0; i < w; i++) {
    const height = 1 + Math.floor(Math.max(0, Math.sin(i / w * Math.PI) *
      (4 + 2.7 * Math.sin(i * 0.19) + Math.cos(i * 0.47))) * (w / 58))
    rect(x + i, y - height, 1, height, color)
    if (rand(4)) pixel(x + i, y, edge)
  }
  rect(x + w / 3, y + 2, w / 4, 1, color)
  rect(x + w * 0.8, y + 1, w / 3, 1, edge)
}
cloud(-17, 47, 76, '884080', 'e56494')
cloud(48, 52, 33, 'cb588f', 'fc8496')
cloud(162, 61, 93, 'b54883', 'ff8a86')
cloud(196, 48, 57, '70377e', 'e46192')
cloud(-12, 69, 108, 'e85b80', 'ff9a79')
cloud(137, 73, 35, 'f76874', 'ffb07d')
for (let dy = -27; dy <= 27; dy++) {
  const half = Math.round(Math.sqrt(27 ** 2 - dy ** 2))
  if ([9, 15, 20, 21, 25].includes(dy)) continue
  rect(120 - half, 78 + dy, half * 2 + 1, 1, dy < -5 ? 'fff9c1' : dy < 10 ? 'ffe591' : 'ffcb69')
}
for (const [x, y] of [[78, 66], [87, 60], [92, 67], [158, 81]]) {
  rect(x, y, 2, 1, '542254')
  rect(x + 2, y + 1, 1, 1, '542254')
  rect(x + 3, y, 2, 1, '542254')
  rect(x + 5, y - 1, 1, 1, '542254')
}
function ridge(points, color, light, noise) {
  for (let n = 1; n < points.length; n++) {
    const [x0, y0] = points[n - 1], [x1, y1] = points[n]
    for (let x = x0; x < x1; x++) {
      const y = Math.round(y0 + (y1 - y0) * (x - x0) / (x1 - x0)) + rand(noise)
      rect(x, y, 1, horizon - y, color)
      if ((x < 120) === (y0 < y1)) {
        rect(x, y, 1, rand(2) + 1, light)
        const slope = x < 120 ? -1 : 1
        if (rand(3)) for (let j = 0; j < rand(10); j++) pixel(x + slope * j, y + j + 1, light)
      }
    }
  }
}
ridge([[0,79],[32,86],[65,74],[92,93],[99,90],[117,104],[137,94],[143,95],[174,75],[192,83],[240,60]],
  'be4c7a', 'ef746e', 2)
ridge([[0,76],[19,70],[36,82],[43,81],[63,97],[72,91],[113,111],[126,110],[158,92],[168,94],[191,73],[203,79],[229,64],[240,72]],
  '873b77', 'c4567d', 2)
ridge([[0,61],[27,83],[39,85],[61,103],[85,107],[111,117],[127,116],[159,102],[179,100],[216,77],[226,78],[240,69]],
  '502c69', '834381', 2)
ridge([[0,79],[22,92],[46,105],[78,112],[102,121],[132,121],[187,108],[205,101],[236,80],[240,78]],
  '302259', '472865', 3)
const water = ['fc996e', 'e06b80','be5383','974682','713978','502e67','3c285f','302254','211e46','1c1937','14132d','11122b']
for (let y = horizon; y < 216; y++) {
  const d = y - horizon
  const level = Math.min(11, Math.floor(Math.sqrt(d) * 1.2))
  rect(0, y, 240, 1, water[level])
  for (let j = 0; j < 20; j++) rect(rand(240), y, rand(14), 1, water[Math.max(0, level - 1 + rand(3))] || '121127')
  if (d < 62) {
    const span = 15 + Math.floor(d / 3)
    for (let j = 0; j < 4; j++) {
      const x = rand(2 * span) - span
      rect(114 + x, y, 2 + rand(14), 1, d + Math.abs(x) < 14 ? 'ffef9f' : d < 16 ? 'ffa666' :
        d < 28 ? 'fd796c' : d < 43 ? 'c04f74' : '6a326c')
    }
  }
}
function pine(x, y, h, color) {
  rect(x, y - h, h > 34 ? 2 : 1, h, color)
  for (let i = 2; i < h * 0.85; i++) {
    const width = Math.floor(i * 0.22 * (0.45 + (i % 7) * 0.09) + rand(2))
    rect(x - width, y - h + i, width * 2 + 1, 1, color)
    if (rand(2)) rect(x - width - 1, y - h + i + 1, width * 2 + 2, 1, color)
  }
}
for (const side of [0, 1]) {
  for (let i = 0; i < 70; i++) {
    const x = side ? 239 - i : i
    const y = 104 + Math.round(0.35 * i + 2 * Math.sin(i * 0.2))
    const height = 135 - y - Math.floor(i / 7)
    rect(x, y, 1, height, '251945')
    if (!rand(2)) pine(x, y + 2, 5 + rand(12), '251945')
    if (rand(2)) rect(x, y + height + rand(6), rand(8), 1, '3b2454')
  }
  for (let i = 0; i < 120; i++) {
    const x = side ? 239 - i : i
    const y = Math.round(149 + Math.sqrt(i) * 5 + Math.sin(i * 0.13) * 4 + rand(5))
    rect(x, y, 1, 216 - y, '101128')
    if (i < 59 && !rand(2)) pine(x, y + 3, 10 + rand(43 - Math.floor(i / 2)), '171435')
    if (i < 61 && !rand(3)) pine(x, y + 12, 19 + rand(42 - Math.floor(i / 2)), '101128')
  }
}
for (const [x, y, h] of [[6,166,108],[20,166,75],[33,176,66],[45,183,43],[204,181,64],[218,165,94],[232,160,79]]) pine(x, y, h, '0e1027')
save('dusk')
const grain = surface(144, 144)
for (let x = 0; x < 144; x++) {
  for (let y = 0; y < 144; y++) {
    grain.rect(x, y, 1, 1, rand(256).toString(16).padStart(2, '0').repeat(3))
  }
}
grain.save('grain')
