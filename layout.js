import { MathUtils, Path, Vector2 } from 'three'
import { alone } from './around.js'
import * as measured from './campus/plaza.js'
import { aside } from './geometry.js'
import { grove, hedges, trunks } from './planting.js'
import survey from './ref/buildings.json' with { type: 'json' }

const { clamp, degToRad, euclideanModulo, lerp, radToDeg } = MathUtils
// What the old scene has, or what has been measured since.
const pick = (old, real) => (alone ? old : real)
// Metres east and north of the pond's centre. A third number is the height.
export const points = rows => rows.map(([x, y, level]) => Object.assign(new Vector2(x, y), { level }))
export const polar = (bearing, radius) => {
  const a = degToRad(bearing)
  return new Vector2(Math.sin(a), Math.cos(a)).multiplyScalar(radius)
}

// The plan is read from the aerial 01. Its camera is solved from the pond, the
// roofs of IT1 and the main hall, and photo 02, all in one fit.
export const fountain = new Vector2(-0.23, 0.23)
export const waterLevel = -0.62
// Two rings of nozzles lean towards the middle. The outer jets land where the
// inner ones rise, on the dotted ring of the aerial. A dozen jets in a row in
// photo 06 stand where 120 to a ring put them; the inner ring has half as many.
export const jetRings = [
  { count: 120, source: 13.9, impact: 9.9, peak: 2.75, offset: degToRad(0.5) },
  { count: 60, source: 9.6, impact: 5.2, peak: 2.75, offset: degToRad(3.5) },
]

// Five petals, counterclockwise: bearing and radius of each tip and of the
// notch after it. They fit the feet of 100 railing posts to a third of a pixel.
export const rim = [
  [[40.8, 21.35], [7.2, 17.39]], [[329.5, 21.6], [296.1, 16.67]], [[256.6, 21.12], [224.9, 16.78]],
  [[185, 21.26], [153.5, 16.62]], [[115.1, 20.51], [78.4, 16.38]],
]
const petals = rim.map(([[middle, tip], after], i) => {
  const sides = [rim.at(i - 1)[1], after].map(([bearing, radius]) => [euclideanModulo(bearing - middle + 180, 360) - 180, radius])
  return Array.from({ length: 64 }, (_, k) => {
    const t = 1 - k / 32, [turn, notch] = sides[Number(t < 0)]
    const bend = (Math.hypot(t, 0.2) - 0.2) / (Math.hypot(1, 0.2) - 0.2)
    return polar(middle + Math.abs(t) * turn, lerp(tip, notch, bend))
  })
})
export const pond = petals.flat()
// A broad post stands in every notch; from there every third one is taller.
export const posts = petals.flatMap((petal, i) => {
  const rail = new Path([...petal, petals[(i + 1) % 5][0]]), count = 3 * Math.round(rail.getLength() / 0.855 / 3)
  return Array.from({ length: count }, (_, k) => Object.assign(rail.getPoint(k / count), { tall: k % 3 === 0, corner: k === 0 }))
})
// The grey ring around the railing is as wide everywhere as in photo 02.
export const promenade = pond.map(p => p.clone().setLength(p.length() + 3.4))

// Both roads climb around the site to its southern tip: the south-western kerb,
// the tip, the eastern kerb and the bend below the main hall. The heights come
// from the wall in photo 02 and from the tiers of the stand in photo 06.
export const kerb = points(pick([
  [-150, 16, 0.1], [-52.3, -0.6, 0.3], [-45.5, -2.4, 0.4], [-31, -12.8, 0.8], [-18.5, -21.6, 1.15], [-8.7, -28.3, 1.5], [1, -35.4, 1.75],
  [12, -44.8, 2.2], [26.5, -56.7, 2.7], [34.2, -62.8, 2.9], [42, -69.2, 3], [47, -70.6, 3.05], [50.6, -68.6, 3.05], [51.8, -65, 3.02],
  [50.9, -60.7, 3], [47.5, -51.6, 2.92], [45, -34.2, 2.57], [44.4, -24.1, 2.24], [43.7, -19.1, 2.07], [42.7, -13.6, 1.92], [40.6, -7.3, 1.83],
  [38.4, -2.7, 1.8], [34.1, 4.2, 1.76], [30.2, 9.6, 1.63], [25.8, 16.6, 1.41], [22, 23.5, 1.2], [19.8, 28.5, 1.05], [16.4, 40.5, 0.8],
  [11.9, 50, 0.69], [8.4, 60, 0.64], [5.6, 70, 0.7], [3, 80, 0.9], [0, 90, 1.4],
  [-2.5, 100, 2.6], [-7.5, 109, 4], [-14, 115.5, 5.2], [-30, 121, 6.4], [-60, 126, 7], [-150, 126, 7],
], measured.kerb))
// Points of it: where the site begins, the tip, the first one of the forecourt, the
// bend, and the first one after `brow`, which lies above the slope of the flower clock.
export const { entry, tip, yard, bend, crown } = pick({ entry: 1, tip: 10, yard: 27, bend: 32, crown: 36 }, measured.turns)
export const [brow] = points([pick([-19.5, 117.4], measured.brow)])
// The far kerb of the eastern road, from the junction at the tip northwards.
export const farKerb = points(pick([
  [47, -79], [58, -76], [66, -62], [60.6, -39.5], [56, -26.6], [52.2, -12.4], [43.6, 9.6], [35.9, 22.5], [28.1, 34.6], [20.4, 49.6], [17.3, 60], [15.2, 70], [14, 80],
], measured.farKerb))

// Brick stairs under the rose tunnel, up the slope of the flower clock.
export const ascent = { foot: new Vector2(-29.2, 71.9), up: polar(344.6, 1), length: 29.5, width: 3.3, steps: 27, rise: 4.1 }
export const beside = ({ foot, up }, along, right) => new Vector2(foot.x + up.x * along + up.y * right, foot.y + up.y * along - up.x * right)
const flank = ascent.width / 2
// Everything a walker can reach.
export const curb = [
  ...kerb.slice(entry, bend + 1), ...points([[-2, 87.6], [-9, 83.5], [-17.7, 80.6]]),
  beside(ascent, 0, flank), beside(ascent, ascent.length, flank), beside(ascent, ascent.length, -flank), beside(ascent, 0, -flank),
  ...points([[-33.5, 66.5], [-35.2, 59], [-45, 51], [-46.6, 41], [-51.9, 6]]),
]
// Where it leaves the kerb.
export const parting = bend + 1 - entry
// The forecourt lies higher than the pond.
export const yardLevel = pick(0.55, measured.yardLevel)

// The grass stand folds its wings back towards the pond on both sides of an
// axis. `reach` is the distance up the stand, `tier` the edge of one level. The
// lawn behind it begins after `rear` levels.
export const stand = { origin: new Vector2(21.12, -27.01), axis: polar(153.5, 1), half: 3.76, fold: degToRad(31.1), first: 12.67, depth: 4.05, count: 4, rear: pick(4, measured.rear), top: 1.09, rise: 0.5, slope: 0.06 }
const across = new Vector2(-stand.axis.y, stand.axis.x)
export function reach(x, y) {
  const d = new Vector2(x, y).sub(stand.origin)
  return d.dot(stand.axis) + Math.max(0, Math.abs(d.dot(across)) - stand.half) / Math.tan(stand.fold)
}
// Both wings are cut off along lines: in the west by the bank of the road, in
// the east right beside the stage, where photo 06 shows all four tiers end.
export const westward = (x, y) => x + 0.4 * y + 6.7
export const eastward = (x, y) => -y - 0.16 * x - 15.9
export function tier(level, inset = 0) {
  const { origin, axis, half, fold, first, depth } = stand
  const front = origin.clone().addScaledVector(axis, first + depth * level + inset)
  const side = half + inset * (1 / Math.sin(fold) - 1) * Math.tan(fold)
  const [west, east] = [-1, 1].map(s => {
    const corner = front.clone().addScaledVector(across, s * side)
    const wing = axis.clone().multiplyScalar(-Math.cos(fold)).addScaledVector(across, s * Math.sin(fold))
    const length = s < 0 ? -westward(corner.x, corner.y) / (wing.x + 0.4 * wing.y) : eastward(corner.x, corner.y) / (wing.y + 0.16 * wing.x)
    return [corner, corner.clone().addScaledVector(wing, length)]
  })
  return [west[1], west[0], east[0], east[1]]
}

// The wall holds the footway of the eastern road above the plaza. North of the
// stone cladding it is only a low edge below a hedge.
export const wallLine = points(pick([[12.5, 40.4], [14.6, 31], [16.4, 25], [18.1, 20.1], [32.7, -1.8], [40.8, -20.6]], measured.wallLine))
// Clad pieces: from, to, height of the coping at both ends. The taller one with
// the emblem is new in photo 02; along it lie the middles of emblem and board.
export const wall = pick([[18.1, 20.1, 32.75, -2.1, 1.6, 2.02], [32.9, -1.8, 40.9, -20.8, 2.25, 2.32, { at: 9.45, board: 15.15, size: 1 }]], measured.wall)
// A paved stage lies before the emblem, a planted bed before the older part.
const steps = pick({ front: [[28.4, -2.7], [27, -5.4], [27.6, -9], [29.2, -12.6], [31.6, -16.6], [34.4, -19.9]], back: [[40.6, -20.3], [34, -4.4]] }, measured.stage)
export const stage = { top: 0.56, front: points(steps.front), loop: points([...steps.front, ...steps.back]) }
const planted = pick({ foot: [[17.5, 19.4], [18.6, 15.6], [20.2, 11.5], [20.6, 8.1], [21.5, 5.5], [23.6, 3.6], [25.6, 1], [28.4, -2.7]], back: [[34, -4.4], [32.8, -1.8], [18.1, 20.1]] }, measured.bed)
export const bed = { foot: points(planted.foot), loop: points([...planted.foot, ...planted.back]) }
// Foot of the banks below the two roads.
const bankFoot = points([pick([-52.18, 1.4], [-51.11, 1.4]), [-29.3, -10.4], [-16.2, -18.6], [-6.1, -24.9], [5.9, -31.5]])
// Low granite walls between the stage and the stand hold a strip of lawn that
// climbs to the footway.
export const strip = pick([stage.front.at(-1), stage.loop.at(-2)], points(measured.strip))
export const sill = [strip[0], ...pick([aside(stage.front, 0.8).at(-1)], []), tier(0)[3]]
// The terrace of the entrance, level with the footway, the landing beside it, and
// the flights of stairs that lead down from there and from the footway.
export const terrace = pick([], [measured.terrace, measured.landing].map(points))
export const flights = pick([], measured.flights.map(({ foot, head, ...rest }) => ({ foot: points(foot), head: points(head), ...rest })))
// How they meet: north of the wall as seen from the plaza and from the forecourt,
// along the footway, and between the stand and the stage.
const west = new Vector2(-49, 25), [north, outer, inner, around] = alone
  ? [[wallLine[3], wallLine[2]], wallLine.slice(0, 3).toReversed(), wallLine, [sill[1]]]
  : (([entrance, landing], corner) => [
    [wallLine[1], wallLine[0], corner], [corner, wallLine[0]], [...wallLine.slice(0, 3), ...entrance.slice(0, 4).toReversed(), landing[2]],
    [...strip, landing[2], entrance[0], stage.loop.at(-2)],
  ])(terrace, new Vector2(16.4, 25))
// Surfaces share the lines between them: the plaza around the pond, the
// forecourt with the oval, and the banks and footways along the roads.
export const plaza = [...bankFoot, ...tier(0), ...around, ...stage.front.slice(1).toReversed(), ...bed.foot.toReversed(), ...north, west, curb.at(-1)]
export const forecourt = [west, ...outer, ...kerb.slice(yard, bend + 1), ...curb.slice(parting, parting + 4), ...curb.slice(-6, -1)]
export const banks = [...kerb.slice(entry, yard + 1), ...inner, strip[1], ...sill, ...tier(stand.rear).toReversed(), ...bankFoot.toReversed()]

export const cafe = [-43, 41, 12.2, 2.44, 88]
export const deck = { width: 7.7, depth: 1.48, height: 0.19 }
export const cafeFront = polar(180 - cafe[4], 1)

// Local +X follows the frontage, +Z faces the plaza (south before rotation).
export function footprint(x, y, width, depth, degrees = 0) {
  const angle = degToRad(degrees)
  const center = new Vector2(x, y)
  return points([[-1, -1], [1, -1], [1, 1], [-1, 1]]).map(p =>
    p.multiply(new Vector2(width / 2, depth / 2)).rotateAround(new Vector2(), angle).add(center))
}

export function inside(loop, x, y) {
  let odd = false
  loop.forEach((a, i) => {
    const b = loop[(i + 1) % loop.length]
    if ((a.y > y) !== (b.y > y) && x < a.x + (y - a.y) / (b.y - a.y) * (b.x - a.x)) odd = !odd
  })
  return odd
}
// Distance to an open line, the height it has there, the segment and the side.
export function nearest(line, x, y) {
  let gap = Infinity, level = 0, index = 0, left = false
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], ex = b.x - a.x, ey = b.y - a.y
    const t = clamp(((x - a.x) * ex + (y - a.y) * ey) / (ex * ex + ey * ey), 0, 1), d = Math.hypot(x - a.x - t * ex, y - a.y - t * ey)
    if (d < gap) {
      gap = d
      level = lerp(a.level, b.level, t)
      index = i
      left = ex * (y - a.y) > ey * (x - a.x)
    }
  }
  return { gap, level, index, left }
}

// Beyond the site stand plain grey blocks on the surveyed outlines.
export const buildings = survey.buildings.map(([, base, height, outline]) => ({ base, height, loop: points(outline) }))

// Where woods may not grow: the site with its roads, the slope of the flower
// clock, the sports field, the lawn below the museum and all buildings.
const roads = [...aside(kerb.slice(0, tip + 1), 9), ...farKerb.map(p => p.clone().add(new Vector2(3, 0))), ...aside(kerb.slice(bend), 11), kerb[crown], ...curb.slice(parting + 4)]
const field = points([[-133, 61], [-133, 8], [-44, -8], [-44, 60]])
export function blocked(x, y) {
  const open = x < 96 && y > 0.05 * (x + 30) && y < 0.36 * (x + 30) + 2
  return open || inside(roads, x, y) || inside(field, x, y) || buildings.some(({ loop }) => inside(loop, x, y) || nearest([...loop, loop[0]], x, y).gap < 3)
}

export const seatSize = 0.46
const row = (count, x, y, u, v) => Array.from({ length: count }, (_, i) => [lerp(x, u, i / (count - 1)), lerp(y, v, i / (count - 1)), 180 + radToDeg(Math.atan2(v - y, u - x))])
export const seats = [...row(4, 3.4, -23.3, 6.6, -21.4), ...row(5, 14.3, -16.95, 18.5, -14.45)]
// Long granite blocks on the lawn before the stand: both ends of each.
export const blocks = [
  [18, -28.8, 19.5, -27.9], [20, -27.6, 21.6, -26.6], [22.5, -26.2, 24, -25.2], [25.1, -24.6, 26.05, -23.5], [26, -26, 26.9, -24.7],
].map(([x, y, u, v]) => [(x + u) / 2, (y + v) / 2, Math.hypot(u - x, v - y), 1.15, radToDeg(Math.atan2(v - y, u - x))])

// Photo 06 fixes the first lamp, the aerial and photo 02 the next two and photo
// 03 the one at the rose tunnel. Those in the west are placed at like distances.
export const lamps = points(pick([[12.7, -19.8], [27.5, -16.3], [17.1, 18.4], [-26, 73.3], [-27.6, -8.6], [-26.4, 13.6], [-14.2, 26.4], [5.2, 40.6]], measured.lamps))
// East, north, bearing of the arm and height: poles between footway and road. Some
// have a second arm over the footway.
export const streetLamps = pick([[27, 13.6, 60, 9.4], [12.4, 46.5, 66], [43.1, -19.6, 98], [46.2, -50.6, 105]], measured.streetLamps)
// Hoops over the stairs, seen in photo 03.
export const tunnel = { half: 1.98, spring: 1.35, top: 2.75, arches: Array.from({ length: 8 }, (_, i) => 0.3 + 1.12 * i) }

// Walls stand in the order in which they were put up, because one push can lead
// into the next one. Whoever walks asks only those around his square of the
// plan: each square lists all walls that come within `slack` of it.
export let walls = []
const size = 4, slack = 0.5, squares = new Map(), none = []
let serial = 0
const square = (i, j) => i * 65536 + j
function* covered({ a, edge, clearance }) {
  const gap = clearance + slack, length = Math.hypot(edge.x, edge.y) || 1
  const span = (from, along) => [Math.min(0, along) - gap, Math.max(0, along) + gap].map(v => Math.floor((from + v) / size))
  const [i0, i1] = span(a.x, edge.x), [j0, j1] = span(a.y, edge.y)
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    // A long wall does not pass through all squares between its ends.
    const x = (i + 0.5) * size - a.x, y = (j + 0.5) * size - a.y
    if (Math.abs(x * edge.y - y * edge.x) / length <= size * Math.SQRT1_2 + gap) yield square(i, j)
  }
}
function raise(a, edge, clearance) {
  const wall = { a, edge, lengthSq: edge.lengthSq(), clearance, order: serial++ }
  walls.push(wall)
  for (const key of covered(wall)) squares.has(key) ? squares.get(key).push(wall) : squares.set(key, [wall])
  return wall
}
export function barrier(line, margin = 0, closed = true) {
  return line.slice(0, closed ? undefined : -1).map((a, i) => raise(a, line[(i + 1) % line.length].clone().sub(a), 0.24 + margin))
}
// Rows of five numbers: both ends and the clearance.
export function barriers(rows) {
  const added = []
  for (let i = 0; i + 4 < rows.length; i += 5) added.push(raise(new Vector2(rows[i], rows[i + 1]), new Vector2(rows[i + 2] - rows[i], rows[i + 3] - rows[i + 1]), rows[i + 4]))
  return added
}
export function clear(gone) {
  const set = new Set(gone), keep = list => list.filter(wall => !set.has(wall))
  for (const key of new Set(gone.flatMap(wall => [...covered(wall)]))) squares.set(key, keep(squares.get(key)))
  walls = keep(walls)
}
barrier(pond, 0.21)
let brink = barrier(curb, 0.09)
barrier(wallLine, 0.16, false)
barrier(bed.loop)
barrier([tier(0)[0], tier(stand.rear)[0]], 0.1, false)
barrier([tier(0)[3], tier(stand.rear)[3]], 0.1, false)
barrier(strip, 0.1, false)
barrier(footprint(...cafe))
for (const [, x, y, angle, scale] of trunks) if (inside(curb, x, y)) barrier(footprint(x, y, 0.4 * scale, 0.4 * scale, angle))
for (const [name, x, y, angle] of grove) if (name === 'hedge0') barrier(footprint(x, y, 4, 1.1, angle))
for (const { unit, line } of hedges) if (unit === 'brush1') barrier(points(line), 0.2, false)
for (const { x, y } of lamps) barrier(footprint(x, y, 0.16, 0.16))
for (const along of tunnel.arches) for (const s of [-1, 1]) barrier(footprint(...beside(ascent, along, s * tunnel.half), 0.05, 0.05))
for (const [x, y, angle] of seats) barrier(footprint(x, y, seatSize, seatSize, angle))
for (const block of blocks) barrier(footprint(...block))
if (!alone) {
  const { wall: [, side], planter, fences, trimmed, ramp, pillar, frame, bollards, bowls, roundel, board, flights: [, { foot, head }] } = measured
  for (const line of [[side.slice(0, 2), side.slice(2, 4)], planter, ...fences, ...trimmed, [ramp[0], ramp[3]], [ramp[1], ramp[2]], [foot[0], head[0]], [foot[1], head[1]]]) barrier(points(line), 0.1, false)
  for (const [x, y, turn, width] of [[...frame, 2.4], [...board, 0.6]]) barrier(footprint(x, y, width, 0.4, turn))
  for (const [x, y] of [pillar, ...bollards]) barrier(footprint(x, y, 0.4, 0.4))
  for (const [x, y, r] of [roundel, ...bowls.map(p => [...p, 0.6])]) barrier(footprint(x, y, 1.6 * r, 1.6 * r))
}

// The walk ends at the kerb unless the campus goes on behind it. Then `way`
// tells for each half metre of the brink, given a point on it and the direction
// outwards, whether one can walk across.
export function openBrink(way) {
  clear(brink)
  brink = curb.flatMap((a, i) => {
    const b = curb[(i + 1) % curb.length], length = a.distanceTo(b), parts = Math.max(1, Math.round(length / 0.5)), shut = []
    const at = k => new Vector2().lerpVectors(a, b, k / parts), out = new Vector2(b.y - a.y, a.x - b.x).divideScalar(length)
    for (let k = 0, from = -1; k <= parts; k++) {
      const closed = k < parts && !way(at(k + 0.5), out)
      if (closed && from < 0) from = k
      if (closed || from < 0) continue
      shut.push(...barrier([at(from), at(k)], 0.09, false))
      from = -1
    }
    return shut
  })
}

// Short steps keep the player's centre on the original side of every wall.
// Remove penetration along the contact normal only, retaining tangential travel.
const separation = new Vector2()
function settle(position) {
  for (let pass = 0; pass < 3; pass++) {
    let touching = false, i, j, list
    const look = () => {
      i = Math.floor(position.x / size)
      j = Math.floor(position.y / size)
      list = squares.get(square(i, j)) ?? none
    }
    look()
    for (let k = 0; k < list.length; k++) {
      const { a, edge, lengthSq, clearance, order } = list[k]
      separation.subVectors(position, a)
      const t = clamp(separation.dot(edge) / lengthSq, 0, 1)
      separation.addScaledVector(edge, -t)
      if (separation.lengthSq() >= clearance ** 2 || t !== t) continue
      position.addScaledVector(separation, clearance / (separation.length() || 1) - 1)
      touching = true
      // Pushed out of reach of this list: go on in the one that is right now.
      const u = position.x / size - i, v = position.y / size - j
      if (Math.min(u, v) * size > -slack && Math.max(u, v) * size < size + slack) continue
      look()
      k = list.findLastIndex(wall => wall.order <= order)
    }
    if (!touching) break
  }
}
// Whether somebody can stand at (x, y) without touching a wall.
const spot = new Vector2()
export function free(x, y) {
  settle(spot.set(x, y))
  return spot.x === x && spot.y === y
}
// `passable(from, to)` may forbid a single short step, for instance over an edge.
// What remains of it along one of the axes is tried before standing still.
const before = new Vector2()
export function walk(position, delta, passable) {
  const steps = Math.ceil(delta.length() / 0.1)
  for (let i = 0; i < steps; i++) {
    before.copy(position)
    position.addScaledVector(delta, 1 / steps)
    settle(position)
    if (!passable || passable(before, position)) continue
    const axes = Math.abs(delta.x) > Math.abs(delta.y) ? ['x', 'y'] : ['y', 'x']
    if (!axes.some(axis => {
      position.copy(before)
      if (Math.abs(delta[axis]) < 0.2 * delta.length()) return false
      position[axis] += delta[axis] / steps
      settle(position)
      return passable(before, position)
    })) position.copy(before)
  }
}
