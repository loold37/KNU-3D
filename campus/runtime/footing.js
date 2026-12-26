// What carries the walker: the plaza as ever, and around it the ground of the
// zones. The two meet along the curb.
import { ShapeUtils, Vector2 } from 'three'
import { groundHeight as plazaHeight } from '../../ground.js'
import { barrier, curb, footprint, free, inside, openBrink, points } from '../../layout.js'
import { beds, grove, hedges, trunks } from '../../planting.js'
import { felled, terrain } from '../ground/terrain.js'
import { createFloor } from './floor.js'

// Nobody climbs higher than this in one step.
export const stride = 0.45
export const floor = createFloor()
// The ground outside the plaza, or NaN as long as no zone has told.
export function level(x, y) {
  if (!floor.sheets.size) return NaN
  const h = floor.height(x, y)
  return h === h ? h : terrain(x, y)
}
export function groundHeight(x, y) {
  if (inside(curb, x, y)) return plazaHeight(x, y)
  const h = level(x, y)
  return h === h ? h : terrain(x, y)
}
// For walk(): over the plaza one goes as ever, elsewhere wherever a zone has
// ground, but over no edge that is higher than a stride.
export function passable(from, to) {
  const home = inside(curb, to.x, to.y)
  if (home && inside(curb, from.x, from.y)) return true
  const h = home ? plazaHeight(to.x, to.y) : floor.height(to.x, to.y)
  return h === h && !(Math.abs(h - groundHeight(from.x, from.y)) > stride)
}

// The parts of a hedge between the units that are gone. The units are those of
// planting.js, 3.1 m long at most.
export function rows(line) {
  const parts = []
  let last
  line.slice(1).forEach((b, i) => {
    const a = line[i], count = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3.1), at = t => a.map((v, k) => v + (b[k] - v) * t)
    for (let k = 0; k < count; k++) {
      if (felled(...at((k + 0.5) / count))) { last = null; continue }
      if (!last) parts.push(last = [at(k / count)])
      // Straight on, the row only grows longer.
      if (last.side === i) last.pop()
      last.side = i
      last.push(at((k + 1) / count))
    }
  })
  return parts
}

// Rows of walls.bin that close around a building, a trunk or a field: nobody
// should be set down in there.
export function yards(walls) {
  const loops = []
  let line = []
  for (let i = 0; i + 4 < walls.length; i += 5) {
    const [ax, ay, bx, by] = walls.subarray(i, i + 4), end = line.at(-1)
    if (end?.x !== ax || end.y !== ay) line = [new Vector2(ax, ay)]
    line.push(new Vector2(bx, by))
    if (line.length < 4 || line[0].x !== bx || line[0].y !== by) continue
    line.pop()
    // The wall around a whole quarter is no yard.
    if (Math.abs(ShapeUtils.area(line)) < 30000) loops.push(line)
    line = []
  }
  return loops
}
export const stands = (x, y) => inside(curb, x, y) || floor.height(x, y) === floor.height(x, y)
// The place closest to (x, y) where one can stand and walk away, with some room
// around it, or null.
const around = [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]]
export function landing(x, y, yards = [], most = 400) {
  for (let r = 0; r <= most; r += r < 30 ? 0.5 : 2) for (let k = 0, n = Math.max(1, Math.ceil(2 * Math.PI * r)); k < n; k++) {
    const a = 2 * Math.PI * k / n, u = x + r * Math.sin(a), v = y + r * Math.cos(a)
    if (around.every(([p, q]) => stands(u + p, v + q) && free(u + p, v + q)) && !yards.some(loop => inside(loop, u, v))) return { x: u, y: v }
  }
  return null
}

// Once the ground of all zones is there: what stands around the plaza without
// belonging to a zone, and the ways out.
export function openPlaza() {
  if (!floor.sheets.size) return
  const out = ([, x, y]) => !inside(curb, x, y) && !felled(x, y)
  for (const [, x, y, angle, scale] of trunks.filter(out)) barrier(footprint(x, y, 0.4 * scale, 0.4 * scale, angle))
  for (const [, x, y, angle] of grove.filter(([name]) => name === 'shrub2').filter(out)) barrier(footprint(x, y, 3.1, 0.7, angle))
  for (const { unit, line } of hedges) if (unit === 'brush0') for (const row of rows(line)) barrier(points(row), 0.25, false)
  // Those of the old flower clock have made way for the roses of Z01.
  for (const { west, east } of beds) if (!felled(...west[0].map((v, k) => (v + east.at(-1)[k]) / 2))) barrier(points([...west, ...east.toReversed()]))
  openBrink((p, side) => {
    const own = plazaHeight(p.x - 0.35 * side.x, p.y - 0.35 * side.y)
    return [0.2, 0.5].every(d => Math.abs(floor.height(p.x + d * side.x, p.y + d * side.y) - own) <= stride)
  })
}
