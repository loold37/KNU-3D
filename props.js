import * as THREE from 'three'
import { beam, box, mesh, place } from './geometry.js'
import { alone } from './around.js'
import { groundHeight, terrain } from './ground.js'
import { ascent, beside, lamps, polar, streetLamps, tunnel, wall } from './layout.js'
import { grove } from './planting.js'

const maroon = 0x4a2826, black = 0x17181a, steel = 0x8d9296, screen = 0x2f5f4a
const at = (x, y, h) => new THREE.Vector3(x, h, -y)
const tube = (parent, color, top, bottom, height, x, y, base, sides = 12) =>
  mesh(parent, new THREE.CylinderGeometry(top, bottom, height, sides), color, x, y, base + height / 2)

// A bolted plate and a flared collar.
function foot(parent, color, x, y, h, radius) {
  box(parent, color, x, y, h - 0.1, 0.36, 0.36, 0.118)
  tube(parent, color, radius, radius + 0.05, 0.09, x, y, h + 0.018)
  for (const s of [-1, 1]) for (const t of [-1, 1]) tube(parent, steel, 0.014, 0.014, 0.03, x + s * 0.14, y + t * 0.14, h + 0.018, 6)
}

// Plaza lamp of photos 03 and 06: thick sleeve, slim pole, glass neck, disc.
function plazaLamp(model, x, y) {
  const h = groundHeight(x, y)
  foot(model, maroon, x, y, h, 0.1)
  tube(model, maroon, 0.095, 0.1, 1.43, x, y, h - 0.15)
  tube(model, maroon, 0.058, 0.095, 0.1, x, y, h + 1.28)
  tube(model, maroon, 0.05, 0.058, 2.32, x, y, h + 1.38)
  tube(model, black, 0.088, 0.062, 0.3, x, y, h + 3.7)
  tube(model, 0xe9e7df, 0.03, 0.045, 0.26, x, y, h + 4)
  tube(model, 0x3f4245, 0.3, 0.34, 0.05, x, y, h + 4.24, 24)
  tube(model, 0x4a4e52, 0.08, 0.3, 0.045, x, y, h + 4.29, 24)
}

function roadLamp(model, x, y, bearing, height = 8.04, double = false) {
  const post = place(model, new THREE.Group(), x, y, groundHeight(x, y), -bearing)
  foot(post, maroon, 0, 0, 0, 0.12)
  tube(post, maroon, 0.1, 0.12, 1.3, 0, 0, -0.16)
  tube(post, maroon, 0.05, 0.075, height - 1.14, 0, 0, 1.14)
  for (const s of double ? [1, -1] : [1]) {
    box(post, maroon, 0, s * 0.62, height - 0.18, 0.05, 1.24, 0.07)
    box(post, 0x2d2f31, 0, s * 1.12, height - 0.24, 0.24, 0.62, 0.07)
  }
}

// Three poles prop up each clipped pine at the wall in photo 02.
function stakes(model, [, x, y, turn, scale]) {
  // The trunk passes this spot a metre above the ground.
  const trunk = polar(135 - turn, 0.17 * scale).add({ x, y })
  for (const bearing of [turn, turn + 120, turn + 240]) {
    const foot = polar(bearing, 0.72).add({ x, y }), top = polar(bearing + 180, 0.07).add(trunk)
    beam(model, 0xa8967a, at(foot.x, foot.y, terrain(foot.x, foot.y) - 0.1), at(top.x, top.y, terrain(x, y) + 1.02 * scale), 0.024, 6)
  }
}

// A light steel railing on the coping of the white wall keeps walkers off the
// edge: thin bars and two rails in photo 02.
function railing(model) {
  for (const [x, y, u, v, from, to] of wall) {
    const count = Math.round(Math.hypot(u - x, v - y) / 0.8), color = 0x7d6d60
    const spot = (t, h) => at(THREE.MathUtils.lerp(x, u, t), THREE.MathUtils.lerp(y, v, t), THREE.MathUtils.lerp(from, to, t) + h)
    for (let i = 0; i <= count; i++) beam(model, color, spot(i / count, -0.05), spot(i / count, 1.08), i % 3 ? 0.011 : 0.02, 6)
    for (const h of [0.14, 1.08]) beam(model, color, spot(0, h), spot(1, h), h > 1 ? 0.021 : 0.013, 6)
  }
}

function floodlight(model, x, y) {
  tube(model, steel, 0.13, 0.22, 11.4, x, y, -0.16)
  for (const h of [10.4, 11.2]) {
    box(model, steel, x, y, h, 2.6, 0.09, 0.09, 20)
    for (const s of [-1, 0, 1]) box(model, 0xb9bdc0, x + s * 1.05, y + s * 0.38, h + 0.1, 0.5, 0.34, 0.46, 20)
  }
}

// The sports field behind the café: clay court, wind screen and light towers.
function court(model) {
  const field = place(model, new THREE.Group(), -75.5, 29.1, 0, -9.4)
  box(field, 0xa58b78, 0, 0, -0.15, 54, 45, 0.04).userData.texels = 60
  box(field, 0x6b8270, 0, 0, -0.11, 30, 34, 0.01).userData.texels = 40
  for (const [x, y, w, d] of [[27, 0, 0.05, 45], [0, -22.5, 54, 0.05], [0, 22.5, 54, 0.05]]) {
    box(field, screen, x, y, -0.05, w, d, 1.95)
    box(field, screen, x, y, 2.9, w, d, 0.05)
    const n = Math.round(Math.max(w, d) / 3)
    for (let i = 0; i <= n; i++) box(field, screen, x + (w > d ? (i / n - 0.5) * w : 0), y + (d > w ? (i / n - 0.5) * d : 0), -0.16, 0.07, 0.07, 3.15)
  }
  for (const [x, y] of [[-103.7, 30.1], [-89.2, 27.4], [-89.1, 38], [-84.8, 45.9]]) floodlight(model, x, y)
}

// Black steel arches over the lower stairs; the roses on them are in leaf only.
function roseTunnel(model) {
  const { half, spring, top, arches } = tunnel, foot = groundHeight(ascent.foot.x, ascent.foot.y - 1)
  const spot = (along, right, h) => {
    const p = beside(ascent, along, right)
    return at(p.x, p.y, foot + along * ascent.rise / ascent.length + h)
  }
  const rib = (t, along) => {
    const a = Math.PI * (1 - t)
    return spot(along, half * Math.cos(a), spring + (top - spring) * Math.sin(a))
  }
  for (const along of arches) {
    for (const s of [-1, 1]) beam(model, black, spot(along, s * half, -0.3), spot(along, s * half, spring), 0.024, 6)
    for (let i = 0; i < 9; i++) beam(model, black, rib(i / 9, along), rib((i + 1) / 9, along), 0.024, 6)
  }
  for (let k = 1; k < arches.length; k++) {
    const [y, z] = [arches[k - 1], arches[k]]
    for (const t of [0, 0.22, 0.5, 0.78, 1]) beam(model, black, rib(t, y), rib(t, z), 0.013, 5)
    // Slanting rods weave the hoops together.
    beam(model, black, rib(k % 2 ? 0 : 0.22, y), rib(k % 2 ? 0.22 : 0, z), 0.013, 5)
    beam(model, black, rib(k % 2 ? 1 : 0.78, y), rib(k % 2 ? 0.78 : 1, z), 0.013, 5)
  }
  // A black board hangs from the first hoop.
  const { x, y } = beside(ascent, arches[0] - 0.05, 0), hold = 1.05
  for (const s of [-1, 1]) beam(model, black, spot(arches[0] - 0.05, s * hold, spring + 0.8), spot(arches[0], s * hold, spring + (top - spring) * Math.sqrt(1 - (hold / half) ** 2)), 0.014, 5)
  box(model, black, x, y, foot + spring + 0.5, 2.5, 0.05, 0.42, -THREE.MathUtils.radToDeg(Math.atan2(ascent.up.x, ascent.up.y)))
}

// Lamps with two globes stand on the lawn across the road in photo 02.
function globeLamp(model, x, y) {
  const h = terrain(x, y)
  tube(model, black, 0.05, 0.07, 3.3, x, y, h - 0.1, 8)
  box(model, black, x, y, h + 3.1, 0.06, 1, 0.06)
  for (const s of [-1, 1]) mesh(model, new THREE.SphereGeometry(0.22, 14, 10), 0xe9e7df, x, y + s * 0.5, h + 3.38)
}

export function createProps(model) {
  for (const { x, y } of lamps) plazaLamp(model, x, y)
  for (const lamp of streetLamps) roadLamp(model, ...lamp)
  if (alone) for (const lamp of [[51.8, 17.3], [58.6, -4.6]]) globeLamp(model, ...lamp)
  for (const tree of grove) if (tree[0] === 'pine1') stakes(model, tree)
  railing(model)
  roseTunnel(model)
  if (!alone) return
  court(model)
  // The orange gate across the road in photo 02.
  const gate = place(model, new THREE.Group(), 51.6, -5, terrain(51.6, -5), -88)
  for (const s of [-1, 1]) box(gate, 0xb4491c, s * 0.8, 0, -0.6, 0.3, 0.5, 3.5)
  box(gate, 0xb4491c, 0, 0, 2.6, 1.9, 0.5, 0.3)
}
