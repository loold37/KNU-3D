// Lettering and printed boards. In Node `sign` only places a rectangle that
// carries its description; in the browser `drawSigns` paints all descriptions
// of a zone on one canvas. Nothing comes from photos.
import * as THREE from 'three'
import { potpack } from 'three/addons/libs/potpack.module.js'
import { place } from '../../geometry.js'
import { anniversary, flower, knu, wallMark } from '../../signs.js'
import { printed } from './finishes.js'

// Width of a line of text for a height of one: hangul is almost square.
export const span = text => [...String(text)].reduce((sum, c) => sum + (/[ᄀ-퟿豈-﫿一-鿿]/.test(c) ? 0.92 : c === ' ' ? 0.3 : /[A-Z0-9&]/.test(c) ? 0.66 : /[il.,'·|]/.test(c) ? 0.28 : 0.53), 0)

// sign(parent, { text, height, x, y, h, turn })            raised letters on a wall
// sign(parent, { draw: 'arrows', rows: […], width, height … })  a printed board
// sign(parent, { draw: 'road', text, width, height })      letters stretched to fill it, for the ground
// x, y and h are the middle of the sign, its front looks towards −y when turn is 0.
export function sign(parent, { x = 0, y = 0, h = 0, turn = 0, ...spec }) {
  const { text, lines = text === undefined ? [] : String(text).split('\n'), pad = spec.background ? 0.35 : 0.12 } = spec, rows = Math.max(1, lines.length)
  // A canvas takes no numbers as colours and would silently paint black.
  for (const key of ['color', 'background', 'edge', 'side']) if (typeof spec[key] === 'number') spec[key] = `#${spec[key].toString(16).padStart(6, '0')}`
  spec.height ??= 0.5
  const size = spec.height / (rows + (rows - 1) * 0.25 + 2 * pad)
  spec.width ??= lines.length ? size * (Math.max(...lines.map(line => span(line) * (1 + (spec.spacing ?? 0)))) + 2 * pad) : spec.height
  const { width, height } = spec
  if (!(width > 0 && height > 0)) throw new Error('A sign without a size')
  const board = new THREE.Mesh(new THREE.PlaneGeometry(width, height), printed)
  board.userData.sign = JSON.parse(JSON.stringify(spec))
  board.userData.flat = true
  return place(parent, board, x, y, h, turn)
}

const sans = '"Pretendard", "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif', serif = '"Noto Serif KR", "Nanum Myeongjo", "AppleMyungjo", "Batang", serif'
const face = ({ font, weight = 700 }, size) => `${weight} ${size}px ${font === 'serif' ? serif : sans}`

// One line, made to fit the width that there is.
function write(c, text, x, y, size, width, spec, align = 'center') {
  c.font = face(spec, size)
  c.textAlign = align
  c.textBaseline = 'middle'
  c.letterSpacing = `${(spec.spacing ?? 0) * size}px`
  const wide = c.measureText(text).width, squeeze = Math.min(1, width / wide)
  c.save()
  c.translate(x, y)
  c.scale(squeeze, 1)
  c.fillText(text, 0, 0.04 * size)
  c.restore()
}
function box(c, x, y, w, h, r, color) {
  c.fillStyle = color
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fill()
}
const wheel = ['#b3262e', '#1f5a94', '#d9a11f', '#2c7a55', '#6b4a8c', '#d2622a', '#3b3f45', '#c9c4b6']
const random = seed => () => (seed = (seed * 16807 + 11) % 2147483647) / 2147483647

// Every painter gets the canvas moved to its own w × h pixels; m is pixels per metre.
const painters = {
  text(c, w, h, m, spec) {
    const { text = '', lines = String(text).split('\n'), color = '#e8e6e0', background, edge, align = 'center', relief = background ? 0 : 0.03, radius = 0 } = spec
    if (background) box(c, 0, 0, w, h, radius * m, background)
    if (edge) { c.strokeStyle = edge; c.lineWidth = 0.02 * m; c.strokeRect(0.02 * m, 0.02 * m, w - 0.04 * m, h - 0.04 * m) }
    const pad = background ? 0.35 : 0.12, size = h / (lines.length + (lines.length - 1) * 0.25 + 2 * pad), x = align === 'left' ? pad * size : align === 'right' ? w - pad * size : w / 2
    lines.forEach((line, i) => {
      const y = (pad + 0.5 + i * 1.25) * size, at = (dx, dy, fill) => { c.fillStyle = fill; write(c, line, x + dx, y + dy, size, w - 2 * pad * size, spec, align) }
      // Letters that stand off the wall: a soft shade behind them and their sides.
      if (relief) {
        c.save()
        c.shadowColor = 'rgba(0,0,0,.55)'
        c.shadowBlur = 0.05 * size
        c.shadowOffsetY = 0.03 * size
        at(0, 0.02 * size, 'rgba(30,30,32,.9)')
        c.restore()
        const depth = Math.max(1, Math.round(relief * size))
        for (let k = depth; k > 0; k--) at(0.6 * k, k, spec.side ?? '#6f6e6b')
      }
      at(0, 0, color)
    })
  },
  // Letters on a road, stretched for those who drive: the widest line fills the width.
  road(c, w, h, m, { text, color }) {
    const lines = text.split('\n'), row = h / (lines.length + (lines.length - 1) * 0.2)
    c.font = face({ weight: 600 }, 100)
    c.textAlign = 'center'
    c.textBaseline = 'alphabetic'
    c.fillStyle = color
    const inks = lines.map(line => { const k = c.measureText(line); return { up: k.actualBoundingBoxAscent, down: k.actualBoundingBoxDescent, left: k.actualBoundingBoxLeft, right: k.actualBoundingBoxRight } })
    const across = w / Math.max(...inks.map(k => k.left + k.right)), along = row / Math.max(...inks.map(k => k.up + k.down))
    lines.forEach((line, i) => {
      const { up, down, left, right } = inks[i]
      c.save()
      c.translate(w / 2, (i * 1.2 + 0.5) * row)
      c.scale(across, along)
      c.fillText(line, (left - right) / 2, (up - down) / 2)
      c.restore()
    })
  },
  // Name plate beside a door: name, English below.
  plate(c, w, h, m, spec) {
    box(c, 0, 0, w, h, 0.02 * m, spec.background ?? '#5b1f27')
    c.fillStyle = spec.color ?? '#f1efe9'
    write(c, spec.text ?? '', w / 2, h * (spec.sub ? 0.4 : 0.5), h * 0.36, w * 0.88, spec)
    if (spec.sub) write(c, spec.sub, w / 2, h * 0.75, h * 0.16, w * 0.88, { ...spec, weight: 500 })
  },
  // The number of a building in a circle.
  number(c, w, h, m, spec) {
    c.fillStyle = spec.background ?? '#992636'
    c.beginPath()
    c.arc(w / 2, h / 2, Math.min(w, h) / 2, 0, 7)
    c.fill()
    c.fillStyle = spec.color ?? '#ffffff'
    write(c, String(spec.text ?? ''), w / 2, h / 2, h * 0.5, w * 0.7, spec)
  },
  // Directions: rows of [text, 'left' | 'right' | 'up'].
  arrows(c, w, h, m, spec) {
    const { rows = [], background = '#4b2024', color = '#f3f1ec' } = spec, high = h / Math.max(1, rows.length)
    rows.forEach(([text, way = 'right'], i) => {
      const y = i * high
      box(c, 0, y + 0.03 * high, w, 0.94 * high, 0.08 * high, background)
      c.fillStyle = color
      const left = way === 'left', x = left ? 0.5 * high : w - 0.5 * high
      c.save()
      c.translate(x, y + high / 2)
      c.rotate(way === 'up' ? -Math.PI / 2 : left ? Math.PI : 0)
      c.fill(new Path2D(`M${-0.22 * high} ${-0.06 * high}H${0.03 * high}V${-0.2 * high}L${0.26 * high} 0L${0.03 * high} ${0.2 * high}V${0.06 * high}H${-0.22 * high}Z`))
      c.restore()
      write(c, text, left ? 0.95 * high : 0.3 * high, y + high / 2, 0.46 * high, w - 1.3 * high, spec, 'left')
    })
  },
  // Plan of the campus with a list of buildings: shapes, not a real map.
  map(c, w, h, m, spec) {
    const next = random(7 + (spec.text ?? '').length)
    box(c, 0, 0, w, h, 0, '#e7e4da')
    box(c, 0, 0, w, h * 0.13, 0, '#7e2530')
    c.fillStyle = '#fff'
    write(c, spec.text ?? '경북대학교 대구캠퍼스 안내도', w * 0.03, h * 0.065, h * 0.065, w * 0.7, spec, 'left')
    c.save()
    c.beginPath()
    c.rect(w * 0.03, h * 0.17, w * 0.67, h * 0.79)
    c.clip()
    box(c, w * 0.03, h * 0.17, w * 0.67, h * 0.79, 0, '#c9d3a7')
    c.strokeStyle = '#f7f5ee'
    c.lineWidth = h * 0.022
    for (let i = 0; i < 9; i++) {
      c.beginPath()
      c.moveTo(w * 0.7 * next(), h * 0.17)
      c.bezierCurveTo(w * 0.7 * next(), h * 0.4, w * 0.7 * next(), h * 0.6, w * 0.7 * next(), h)
      c.stroke()
    }
    for (let i = 0; i < 60; i++) {
      c.save()
      c.translate(w * (0.05 + 0.62 * next()), h * (0.2 + 0.74 * next()))
      c.rotate(0.5 * (next() - 0.5))
      box(c, 0, 0, w * (0.015 + 0.04 * next()), h * (0.018 + 0.03 * next()), 1, ['#c57b63', '#d9b48a', '#9fb0be', '#b9a7c2'][i % 4])
      c.restore()
    }
    c.restore()
    c.fillStyle = '#4a4a48'
    for (let i = 0; i < 44; i++) c.fillRect(w * (i < 22 ? 0.725 : 0.86), h * (0.19 + (i % 22) * 0.035), w * (0.05 + 0.06 * next()), h * 0.011)
  },
  // A notice board full of posters.
  posters(c, w, h, m, spec) {
    const next = random(31 + (spec.seed ?? 0) * 97)
    box(c, 0, 0, w, h, 0, spec.background ?? '#8f9a86')
    for (let y = 0.04; y < h / m - 0.35; y += 0.52) for (let x = 0.03 + 0.1 * next(); x < w / m - 0.3; x += 0.38 + 0.12 * next()) {
      if (next() < 0.12) continue
      const a = 0.3 + 0.12 * next(), b = Math.min(a * 1.41, 0.5), hue = wheel[Math.floor(next() * wheel.length)], pale = next() < 0.5
      c.save()
      c.translate(x * m, (y + 0.04 * next()) * m)
      c.rotate(0.03 * (next() - 0.5))
      box(c, 0, 0, a * m, b * m, 0, pale ? '#efede6' : hue)
      box(c, 0.03 * m, 0.04 * m, (a - 0.06) * m, 0.07 * m, 0, pale ? hue : '#f4f2ea')
      if (next() < 0.7) box(c, 0.05 * m, 0.15 * m, (a - 0.1) * m, b * 0.35 * m, 0, wheel[Math.floor(next() * wheel.length)])
      for (let k = 0; k < 4; k++) box(c, 0.04 * m, (b - 0.1 + k * 0.022) * m, (a - 0.08) * (0.5 + 0.5 * next()) * m, 0.009 * m, 0, pale ? '#77756f' : '#e8e4da')
      c.restore()
    }
  },
  // A cloth banner between two poles.
  banner(c, w, h, m, spec) {
    const { background = '#f4f3ee', color = '#1f3f7a' } = spec
    box(c, 0, 0, w, h, 0, background)
    box(c, 0, 0, w, h * 0.06, 0, color)
    box(c, 0, h * 0.94, w, h * 0.06, 0, color)
    c.fillStyle = color
    write(c, spec.text ?? '', w / 2, h * 0.5, h * 0.46, w * 0.92, { weight: 800, ...spec })
  },
  parking(c, w, h) {
    box(c, 0, 0, w, h, w * 0.08, '#1d4f9c')
    c.fillStyle = '#fff'
    write(c, 'P', w / 2, h / 2, h * 0.78, w, { weight: 800 })
  },
  wheelchair(c, w, h) {
    box(c, 0, 0, w, h, w * 0.06, '#1d4f9c')
    c.save()
    c.scale(w / 100, h / 100)
    c.strokeStyle = c.fillStyle = '#fff'
    c.lineWidth = 7
    c.lineJoin = c.lineCap = 'round'
    c.beginPath()
    c.arc(45, 19, 7, 0, 7)
    c.fill()
    c.stroke(new Path2D('M46 32V55H66L76 80M46 42H63'))
    c.stroke(new Path2D('M39 47A21 21 0 1 0 64 72'))
    c.restore()
  },
}
// What the plaza has already: the mark in line, KNU, the round emblem with the name.
for (const [name, art] of Object.entries({ flower, knu, anniversary, wallMark })) painters[name] = (c, w, h) => { if (art) c.drawImage(art.map.image, 0, 0, w, h) }

// Pixels for each metre: enough to read the letters from two metres away.
const density = ({ width, height, lines, text, draw }) => {
  const rows = draw ? 1 : (lines ?? String(text ?? '').split('\n')).length
  return draw === 'road' ? 80 : Math.min(draw ? 420 : 380, (draw ? 900 : 150 * rows) / height, 2000 / width)
}
// Places for all signs on one sheet: { width, height, places: [{ x, y, w, h }…] }.
export function layOut(specs, limit = 4096) {
  for (let scale = 1; ; scale *= 0.85) {
    const boxes = specs.map((spec, k) => ({ k, w: Math.max(4, Math.round(spec.width * density(spec) * scale)) + 4, h: Math.max(4, Math.round(spec.height * density(spec) * scale)) + 4 })), { w, h } = potpack(boxes)
    if (Math.max(w, h) > limit && scale > 0.02) continue
    const places = []
    for (const o of boxes) places[o.k] = { x: o.x + 2, y: o.y + 2, w: o.w - 4, h: o.h - 4 }
    return { width: Math.max(4, w), height: Math.max(4, h), places }
  }
}
export async function drawSigns(specs, limit) {
  const { width, height, places } = layOut(specs, limit), canvas = Object.assign(document.createElement('canvas'), { width, height }), c = canvas.getContext('2d')
  await document.fonts?.ready
  specs.forEach((spec, k) => {
    const { x, y, w, h } = places[k], paint = painters[spec.draw ?? 'text']
    if (!paint) return console.warn(`No sign is called ${spec.draw}`)
    c.save()
    c.translate(x, y)
    c.beginPath()
    c.rect(-1, -1, w + 2, h + 2)
    c.clip()
    c.lineJoin = 'round'
    paint(c, w, h, h / spec.height, spec)
    c.restore()
  })
  return { canvas, places }
}
