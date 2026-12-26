import * as THREE from 'three'
import { aside, mesh } from './geometry.js'
import { seeded } from './random.js'

// Draw the markings from primitives. Reference photos never enter the renderer.
function artwork(w, h, paint) {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  paint(ctx)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return Object.assign(new THREE.MeshLambertMaterial({ map, transparent: true, depthWrite: false }), { userData: { decal: true } })
}

export function sign(parent, art, x, y, height, width, degrees = 0) {
  if (!art) return
  const { image } = art.map
  mesh(parent, new THREE.PlaneGeometry(width, width * image.height / image.width), art, x, y, height, degrees)
}

const red = '#992636'
function text(c, value, x, y, size, color, font = 'bold') {
  c.fillStyle = color
  c.font = `${font} ${size}px Arial, sans-serif`
  c.fillText(value, x, y)
}

// The mark of the university: the old observatory and six stars in a circle,
// within a persimmon flower. It measures 174 units across.
function mark(c, color, width = 6) {
  c.save()
  c.strokeStyle = c.fillStyle = color
  c.lineWidth = width
  c.lineJoin = 'round'
  for (let i = 0; i < 5; i++) {
    c.stroke(new Path2D('M-38.8 -53.4C-38 -70 -26 -80 -12 -79Q-4 -80 0 -87Q4 -80 12 -79C26 -80 38 -70 38.8 -53.4'))
    c.rotate(Math.PI * 2 / 5)
  }
  c.beginPath()
  c.arc(0, 0, 54, 0, Math.PI * 2)
  c.stroke()
  for (const [i, w] of [27, 21, 22, 24, 27, 31, 36, 42].entries()) c.fillRect(-w / 2, 7.7 * i - 12.2, w, 4.6)
  for (const [x, y] of [[-11, -30], [11, -30], [-28, -16], [28, -16], [-35, 2], [35, 2]]) {
    c.fill(new Path2D(`M${x} ${y - 7}l1.7 4.7 5 .1 -4 3.1 1.4 4.8 -4.1 -2.8 -4.1 2.8 1.4 -4.8 -4 -3.1 5 -.1Z`))
  }
  c.restore()
}
export const flower = artwork(192, 192, c => {
  c.translate(96, 100)
  mark(c, '#43434a', 9)
})

export const knu = artwork(320, 288, c => {
  c.fillStyle = red
  c.fill(new Path2D('M10 12H30V114H10ZM30 59L65 12H90L53 59L91 114H65Z M112 12H179L194 27V114H172V33H134V114H112Z M220 12H242V93H284V12H306V114H236L220 98Z'))
  c.fillStyle = '#e3e3e3'
  for (let y = 168; y < 260; y += 62) {
    for (let x = 25; x < 296; x += 33) {
      c.fillRect(x, y, 23, 5)
      c.fillRect(x, y + 12, 17, 5)
      c.fillRect(x, y + 24, 22, 5)
    }
  }
})

export const anniversary = artwork(256, 220, c => {
  c.fillStyle = red
  c.fill(new Path2D('M12 36H128L144 8H252L235 36H131L113 66H0Z M97 69H206L133 207H98L156 100H129L95 165H59Z'))
  text(c, 'ANNIVERSARY', 181, 23, 13, 'white')
})

// The café's lettering, drawn as strokes in a cell one unit high.
const strokes = {
  P: [0.86, 'M0 .11H.62L.75 .24V.36L.62 .49H.11V1'],
  R: [0.88, 'M0 .11H.62L.75 .24V.36L.62 .49H.11V1M.5 .49L.78 1'],
  O: [0.88, 'M.24 .11H.62L.75 .24V.76L.62 .89H.11V.24Z'],
  M: [1.16, 'M.11 1V.24L.24 .11H.9L1.03 .24V1M.57 .11V.64'],
  T: [0.82, 'M0 .11H.82M.41 .11V1'],
}
function logotype(c, x, y, height, color, gap = 0.2) {
  const total = [...'PROMPT'].reduce((sum, letter) => sum + strokes[letter][0] + gap, -gap)
  c.save()
  c.translate(x - total * height / 2, y - height / 2)
  c.scale(height, height)
  c.strokeStyle = color
  c.lineWidth = 0.21
  for (const letter of 'PROMPT') {
    c.stroke(new Path2D(strokes[letter][1]))
    c.translate(strokes[letter][0] + gap, 0)
  }
  c.restore()
}
const script = '"Brush Script MT", "Snell Roundhand", "Segoe Script", cursive'

export const prompt = artwork(1500, 283, c => {
  c.fillStyle = '#e9e9f1'
  c.fillRect(0, 0, 1500, 283)
  for (const [x, title, size] of [[165, 'Container', 66], [1335, "That's it!", 72]]) {
    c.fillStyle = '#2a1a22'
    c.beginPath()
    c.roundRect(x - 113, 60, 240, 166, 24)
    c.fill()
    c.fillStyle = '#8f2338'
    c.beginPath()
    c.roundRect(x - 120, 54, 236, 164, 24)
    c.fill()
    c.strokeStyle = '#b9574f'
    c.lineWidth = 3
    c.stroke()
    c.fillStyle = '#eeb35a'
    c.font = `${size}px ${script}`
    c.fillText(title, x - 2, 140)
  }
  logotype(c, 772, 126, 104, '#b8303a')
  logotype(c, 766, 121, 104, '#1d2428')
  c.letterSpacing = '6px'
  for (const [x, width, label] of [[494, 262, 'COFFEE'], [772, 252, 'HOTDOG'], [1042, 248, 'BEVERAGE']]) {
    c.fillStyle = '#1d2428'
    c.fillRect(x - width / 2, 194, width, 34)
    text(c, label, x + 3, 212, 23, '#e9e9f1')
  }
})

const edge = (c, r) => {
  c.beginPath()
  for (let i = 0; i < 8; i++) c.lineTo(256 + Math.cos((i + 0.5) * Math.PI / 4) * r, 256 + Math.sin((i + 0.5) * Math.PI / 4) * r)
  c.closePath()
}
export const octagon = artwork(512, 512, c => {
  edge(c, 276)
  c.fillStyle = '#e2b63f'
  c.fill()
  edge(c, 240)
  c.strokeStyle = '#5d1f26'
  c.lineWidth = 11
  c.setLineDash([158, 8])
  c.stroke()
  c.setLineDash([])
  c.fillStyle = '#5d1f26'
  c.fill(new Path2D('M228 108H284V232H262C262 220 250 212 228 212ZM228 236H256C258 246 268 248 284 248V286H228Z'))
  logotype(c, 256, 352, 38, '#5d1f26', 0.3)
})

export const menu = artwork(512, 944, c => {
  c.fillStyle = '#2b3237'
  c.fillRect(0, 0, 512, 944)
  const tape = (x, y, angle, length) => {
    c.save()
    c.translate(x, y)
    c.rotate(angle)
    c.fillStyle = '#a5282e'
    c.fillRect(-length / 2, -21, length, 42)
    for (let i = -3; i < 4; i++) logotype(c, i * 128, 0, 17, '#dfae58', 0.3)
    c.restore()
  }
  tape(256, 26, 0.03, 620)
  tape(276, 84, -0.24, 640)
  tape(256, 918, 0.02, 620)
  c.textAlign = 'left'
  text(c, 'SPECIALTY', 58, 214, 36, '#f1f1f1')
  text(c, 'FILTER COFFEE_', 58, 256, 36, '#f1f1f1')
  text(c, '2,500 ₩', 58, 322, 40, '#f1f1f1')
  c.textAlign = 'center'
  const fade = (x0, x1, ...stops) => {
    const gradient = c.createLinearGradient(x0, 0, x1, 0)
    stops.forEach((color, i) => gradient.addColorStop(i / (stops.length - 1), color))
    return gradient
  }
  // Dripper with its paper filter, the glass jug and an iced coffee.
  c.fillStyle = fade(90, 300, '#8d7355', '#d9c4a3', '#a88b66')
  c.fill(new Path2D('M92 392Q196 372 300 392L250 520H142Z'))
  c.fillStyle = fade(120, 270, '#111315', '#3a3f44', '#111315')
  c.fill(new Path2D('M134 516H258L240 590H252V622H140V590H152Z'))
  c.fillStyle = fade(120, 280, '#5b2a17', '#b0602f', '#4b1f12')
  c.fill(new Path2D('M130 744H266L274 838Q200 862 122 838Z'))
  c.strokeStyle = '#dfe5e6'
  c.lineWidth = 6
  c.stroke(new Path2D('M146 622L120 838Q198 866 278 838L250 622M136 668H72V770H124'))
  c.fillStyle = fade(292, 452, '#160b08', '#4a2115', '#1b0d09')
  c.fill(new Path2D('M296 640H452L432 878Q374 892 316 878Z'))
  c.fillStyle = 'rgba(214,150,96,.55)'
  c.fill(new Path2D('M318 648L356 640L364 684L326 694ZM384 644L424 652L414 694L376 684Z'))
  c.strokeStyle = '#eef2f3'
  c.lineWidth = 7
  c.stroke(new Path2D('M290 606H458L434 878Q374 894 314 878Z'))
  c.fillStyle = '#f1f1f1'
  c.fillRect(362, 748, 22, 44)
  c.fillRect(362, 800, 22, 16)
})

// The round emblem and raised letters on the white wall.
export const wallMark = artwork(1536, 256, c => {
  const disc = (radius, color) => {
    c.fillStyle = color
    c.beginPath()
    c.arc(0, 0, radius, 0, Math.PI * 2)
    c.fill()
  }
  const around = (value, radius, from, step, turn, size) => [...value].forEach((letter, i) => {
    c.save()
    c.rotate((from + step * i + turn) * Math.PI / 180)
    c.scale(0.84, 1)
    text(c, letter, 0, radius, size, red)
    c.restore()
  })
  c.save()
  c.translate(128, 126)
  c.scale(1.35, 1.35)
  c.save()
  c.shadowColor = 'rgba(40,40,44,.6)'
  c.shadowBlur = 5
  c.shadowOffsetX = 3
  c.shadowOffsetY = 4
  disc(87, red)
  c.restore()
  disc(84.5, '#e9dfde')
  disc(63, red)
  around('KYUNGPOOK NATIONAL UNIVERSITY', -73, -126, 9, 0, 17)
  around('경북대학교', 74, 211, -15.5, 180, 17)
  c.scale(0.62, 0.62)
  mark(c, '#e9dfde')
  c.restore()
  c.shadowColor = 'rgba(30,30,34,.55)'
  c.shadowBlur = 3
  c.shadowOffsetX = 3
  c.shadowOffsetY = 4
  c.textAlign = 'left'
  text(c, '경북대학교', 300, 84, 104, '#84888a')
  text(c, 'KYUNGPOOK NATIONAL UNIVERSITY', 520, 196, 54, '#84888a')
})

// Lettering too small to be read in the photo: strokes in the shape of text.
export const wallBoard = artwork(1024, 540, c => {
  let seed = 11
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const line = (x, y, size, count, color) => {
    c.strokeStyle = color
    c.lineWidth = size / 9
    for (let i = 0; i < count; i++, x += size * 0.98) {
      if (random() < 0.22) x += size * 0.4
      const s = size * 0.36, wide = random() < 0.4
      c.strokeRect(x, y, wide ? 1.7 * s : s, s * 0.8)
      c.beginPath()
      c.moveTo(wide ? x - 0.1 * size : x + 1.55 * s, wide ? y + 1.35 * s : y - 0.1 * size)
      c.lineTo(wide ? x + 0.78 * size : x + 1.55 * s, wide ? y + 1.35 * s : y + 0.45 * size)
      if (random() < 0.6) {
        c.moveTo(x + 0.1 * size, y + 1.9 * s)
        c.lineTo(x + 0.6 * size, y + 1.9 * s)
      }
      c.stroke()
    }
  }
  line(64, 56, 34, 9, '#c9cdc8')
  line(396, 70, 19, 11, '#9ba19c')
  line(64, 128, 30, 9, '#c9cdc8')
  line(64, 184, 30, 7, '#c9cdc8')
  line(300, 198, 19, 10, '#9ba19c')
  for (const [k, count] of [38, 40, 37, 33, 24].entries()) line(64, 254 + 36 * k, 21, count, '#a9afa9')
  line(560, 470, 24, 12, '#b5bab4')
})

// The joints between the slabs of the wall, as wide as the wall is long.
const joint = artwork(128, 8, c => {
  c.fillStyle = 'rgba(58,60,62,.75)'
  c.fillRect(62, 0, 3, 8)
  c.fillStyle = 'rgba(255,255,255,.3)'
  c.fillRect(65, 0, 1, 8)
})
export function joints(parent, length, from, to, face) {
  if (!joint) return
  joint.map.wrapS = THREE.RepeatWrapping
  joint.map.anisotropy = 16
  const plane = new THREE.PlaneGeometry(length, 1), { position, uv } = plane.attributes, count = Math.round(length / 0.4)
  position.setY(0, from)
  position.setY(1, to)
  for (let i = 0; i < 4; i++) {
    if (i > 1) position.setY(i, 0)
    uv.setX(i, uv.getX(i) * count)
  }
  mesh(parent, plane, joint, 0, -face)
}

// The dense inside of a hedge without leaves, twig by twig: 3.2 m by 1.2 m from
// the side, and below that as much from above, where twigs point everywhere.
const thicket = artwork(1024, 768, c => {
  const random = seeded(31), between = (a, b) => a + (b - a) * random(), count = 1700
  c.fillStyle = '#17100c'
  c.fillRect(0, 130, 1024, 638)
  c.lineCap = 'round'
  const twig = (x, y, turn, length, width, order) => {
    const u = x + length * Math.sin(turn), v = y - length * Math.cos(turn), bow = between(-0.12, 0.12) * length
    c.lineWidth = width
    for (const wrap of [0, x < 512 ? 1024 : -1024]) {
      c.beginPath()
      c.moveTo(x + wrap, y)
      c.quadraticCurveTo((x + u) / 2 + bow + wrap, (y + v) / 2, u + wrap, v)
      c.stroke()
    }
    if (order) for (let i = 0; i < 4; i++) {
      const t = between(0.3, 0.95)
      twig(x + (u - x) * t, y + (v - y) * t, turn + between(0.35, 0.8) * (i % 2 ? 1 : -1), length * between(0.25, 0.5), width * 0.6, order - 1)
    }
  }
  // Those in front catch more light.
  const ink = i => {
    const tone = (0.22 + 0.78 * (i / count) ** 1.4) * between(0.65, 1.15)
    c.strokeStyle = `rgb(${[116, 85, 67].map(v => Math.round(v * tone)).join()})`
  }
  for (let i = 0; i < count; i++) {
    // The stems below stand closer to the light than one would think.
    const low = i % 4 === 0, top = low ? between(190, 300) : 25 + 150 * random() ** 1.8, length = low ? 390 - top : between(70, 190)
    ink(low ? 0.8 * i : i)
    twig(random() * 1024, top + length, between(-0.35, 0.35), length, low ? between(2, 4.5) : between(1.2, 2.8), length > 100 ? 2 : 1)
  }
  c.beginPath()
  c.rect(0, 384, 1024, 384)
  c.clip()
  c.fillRect(0, 384, 1024, 384)
  for (let i = 0; i < count; i++) {
    ink(i)
    twig(random() * 1024, between(370, 780), between(-Math.PI, Math.PI), between(20, 80), between(1, 2.2), 1)
  }
})
// Wrap it around a line whose points know their level.
export function hedgeSides(parent, line, half, height) {
  if (!thicket) return
  Object.assign(thicket, { transparent: false, depthWrite: true, alphaTest: 0.5 })
  thicket.map.wrapS = thicket.map.wrapT = THREE.RepeatWrapping
  thicket.map.anisotropy = 8
  const [right, left] = [aside(line, half), aside(line, -half)], around = [...right, ...left.toReversed(), right[0]], position = [], uv = [], index = []
  const quad = (corners, places) => {
    const at = position.push(...corners) - 4
    uv.push(...places)
    index.push(at, at + 1, at + 2, at, at + 2, at + 3)
  }
  let along = 0
  for (let i = 1; i < around.length; i++) {
    const [a, b] = [around[i - 1], around[i]], from = along, low = 1 - height / 2.4
    along += a.distanceTo(b) / 3.2
    quad([[a.x, a.level, -a.y], [b.x, b.level, -b.y], [b.x, b.level + height, -b.y], [a.x, a.level + height, -a.y]], [[from, low], [along, low], [along, 1], [from, 1]])
  }
  for (let i = 1; i < line.length; i++) {
    const from = 0.37 * i, to = from + line[i].distanceTo(line[i - 1]) / 3.2, across = 0.05 + half / 1.2
    quad([right[i - 1], right[i], left[i], left[i - 1]].map(p => [p.x, p.level + 0.8 * height, -p.y]), [[from, 0.05], [to, 0.05], [to, across], [from, across]])
  }
  const geometry = new THREE.BufferGeometry().setIndex(index)
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position.flat(), 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv.flat(), 2))
  geometry.computeVertexNormals()
  // Light sinks into the twigs from above on either side.
  const { normal } = geometry.attributes
  for (let i = 0; i < normal.count; i++) normal.setY(i, normal.getY(i) + 1.6)
  geometry.normalizeNormals()
  mesh(parent, geometry, thicket)
}
