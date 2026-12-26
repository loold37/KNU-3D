import { MathUtils, Vector2 } from 'three'
import { alone } from './around.js'
import { footway, plane } from './campus/plaza.js'
import { aside } from './geometry.js'
import {
  ascent, banks, barrier, bed, bend, cafe, cafeFront, curb, deck, eastward, farKerb, flights, inside, kerb, nearest, parting, points, promenade, reach, stage, stand, terrace, tier, tip, wallLine, westward,
  yardLevel,
} from './layout.js'

const { clamp, lerp, smoothstep } = MathUtils

// The plaza itself is level. It rises gently to the oval in the north and to
// the foot of the grass stand in the south-east. Paving leaves out the bed.
function floor(x, y, paved) {
  const along = (x - stand.origin.x) * stand.axis.x + (y - stand.origin.y) * stand.axis.y
  let level = yardLevel * smoothstep(y, 22, alone ? 44 : 38) + 0.62 * smoothstep(along, -12, 10)
  // The lawn before the stairs of the entrance climbs to their foot.
  if (!alone) level += 0.65 * smoothstep(x, 22.2, 29) * smoothstep(y, -22, -18) * (1 - smoothstep(y, -5, -3))
  if (!paved && inside(bed.loop, x, y)) {
    const back = nearest(wallLine, x, y).gap, front = nearest(bed.foot, x, y).gap, end = nearest([bed.loop.at(-1), bed.loop[0]], x, y).gap
    level += lerp(0.5, 0.74, smoothstep(y, -4, 18)) * (1 - smoothstep(back / (back + front), 0, 1)) * smoothstep(end, 0, 2.5)
  }
  return level
}

// With the campus the eastern footway is as high above the plaza as it really is.
// Shrubs come down from it to just below the coping of the old wall. North of that
// the paving stays level for some metres before it falls to the forecourt and,
// under the stairs, to the pond.
const ledge = wallLine.slice(0, 3), ring = [...promenade, promenade[0]]
function shoulder(x, y, above, paved, { gap, level }) {
  if (above) {
    const wall = nearest(ledge, x, y), off = Math.max(0, gap - footway[0])
    return off ? lerp(level, wall.level, smoothstep(off / (off + wall.gap), 0, 1)) : level
  }
  const inner = floor(x, y, paved), narrow = smoothstep(y, 40, 72)
  const paving = y < 18.5 ? inner : lerp(level, inner, smoothstep(gap, lerp(9, footway[1], narrow), lerp(16, 8, narrow)))
  if (y < 18.5 || y > 40) return paving
  const { gap: off, left } = nearest(ring, x, y)
  return lerp(inner, Math.min(paving, inner + (left ? 0 : 0.42 * off)), smoothstep(y, 18.5, 21.5))
}

// Where the roads meet at the tip no kerb is the nearest one for long: there the level
// is a mean of all three sides, and `south` the share of the first.
const sides = [kerb.slice(0, tip + 1), kerb.slice(tip, tip + 4), kerb.slice(tip + 3)]
function brink(x, y) {
  const edge = nearest(kerb, x, y)
  if (alone) return edge
  const near = sides.map(line => nearest(line, x, y)), shares = near.map(({ gap }) => Math.max(gap, 1e-3) ** -4), all = shares[0] + shares[1] + shares[2]
  return { ...edge, south: shares[0] / all, level: near.reduce((sum, { level }, i) => sum + level * shares[i] / all, 0) }
}

// Banks fall from the footways of both roads to the plaza. Along the wall and
// the stage the eastern one ends at a drop instead: `above` picks its top.
export function bank(x, y, above, paved) {
  const edge = brink(x, y), { gap, level, index } = edge, beyond = index > tip && y < (alone ? -19.9 - 0.11 * (x - 34.4) : -18.5 + 0.2537 * (x - 33))
  if (!alone && index > tip && !(beyond && above)) return shoulder(x, y, above, paved, edge)
  const up = reach(x, y) - (stand.rear - stand.count) * stand.depth, crest = smoothstep(up, 24, 27.6) * smoothstep(eastward(x, y), -1.4, -0.1) * smoothstep(westward(x, y), -2.4, -0.1)
  const inner = lerp(floor(x, y, paved) + (beyond && above ? 0.4 : 0), stand.top + (stand.count - 1) * stand.rise + (stand.rear - stand.count + 1) * stand.slope, crest)
  let from = 1, to = 1 + 2.2 * level
  if (!alone) {
    // In the south-west behind the hedge, and gently where the avenue of cherries begins.
    const hedge = footway[2] + 0.7
    from = lerp(2.8, hedge, edge.south)
    to = lerp(12.6, hedge + lerp(2.2, 9, smoothstep(-x, 30, 37)) * level, edge.south)
  } else if (index > tip) {
    const past = y > 0 ? smoothstep(y, 40.4, 49) : Number(beyond && above)
    if (!past) return above ? level : inner
    to = y > 0 ? lerp(4.1, 8, past) : 12.6
    from = y > 0 ? to - lerp(0.2, 5.4, past) : 2.8
  }
  // Behind the stand the bank starts at its uppermost tread, but not on a footway.
  const upper = crest * (1 - smoothstep(up, 28.9, 31)) * (alone ? 1 : smoothstep(gap, footway[2], footway[2] + 0.6))
  return lerp(level, inner, Math.max(smoothstep(gap, from, to), upper))
}

export function onStand(x, y) {
  const along = reach(x, y) - stand.first
  return along >= 0 && along < stand.rear * stand.depth && westward(x, y) >= 0 && eastward(x, y) >= 0
}
export const tread = along => {
  const { top, rise, slope, depth } = stand
  return top + Math.floor(along / depth) * rise + along % depth / depth * slope
}

// The terrace leaves the level of the footway for a plane of its own.
export function terraceLevel(x, y) {
  const { gap, level } = nearest(kerb, x, y), [base, east, north] = plane
  return lerp(level, base + east * x + north * y, smoothstep(gap, footway[0], 8))
}
// How far up a flight of stairs a point lies, from 0 to 1.
const off = ([p, q], x, y) => Math.abs((q.x - p.x) * (y - p.y) - (q.y - p.y) * (x - p.x)) / p.distanceTo(q)
const rising = ({ foot, head }, x, y) => { const a = off(foot, x, y), b = off(head, x, y); return a / (a + b) }

const center = new Vector2(cafe[0], cafe[1])
export function groundHeight(x, y) {
  const p = new Vector2(x, y)
  const s = p.clone().sub(ascent.foot), up = s.dot(ascent.up), off = Math.abs(s.cross(ascent.up))
  if (up > 0 && up <= ascent.length && off < ascent.width / 2 + 0.3) return floor(x, y) + Math.ceil(up / ascent.length * ascent.steps) * ascent.rise / ascent.steps
  if (onStand(x, y)) return tread(reach(x, y) - stand.first)
  if (inside(stage.loop, x, y)) return stage.top
  const flight = flights.find(({ foot, head }) => inside([...foot, ...head.toReversed()], x, y))
  if (flight) return lerp(flight.low, flight.high, Math.ceil(rising(flight, x, y) * flight.steps) / flight.steps)
  if (terrace.some(loop => inside(loop, x, y))) return terraceLevel(x, y)
  const steps = nearest(stage.front, x, y).gap, above = inside(banks, x, y)
  if (steps < 0.8 && !above) return stage.top * (steps < 0.4 ? 2 / 3 : 1 / 3)
  const relative = p.sub(center), front = relative.dot(cafeFront) - cafe[3] / 2
  if (front >= 0 && front <= deck.depth && Math.abs(relative.cross(cafeFront)) <= deck.width / 2) return floor(...center) + deck.height
  return bank(x, y, above)
}

// The wings of the lowest tier end too high above the ground to be climbed.
tier(0).slice(1).forEach((end, i) => {
  const start = tier(0)[i], parts = Math.ceil(start.distanceTo(end) / 0.5), at = k => start.clone().lerp(end, k / parts)
  for (let k = 0; k < parts; k++) {
    const { x, y } = at(k + 0.5).addScaledVector(stand.axis, -0.3)
    if (stand.top - groundHeight(x, y) > 0.6) barrier([at(k), at(k + 1)], 0, false)
  }
})

// Beyond the kerbs: the roads, the bank and lawn below the museum, and the
// slope of the flower clock with the hill of the main hall behind it.
const hillFoot = [...points([[-150, 77], [-64, 61.6]]), ...curb.slice(-6, -3).reverse(), ...curb.slice(parting, parting + 4).reverse(), kerb[bend]]
const hill = [...aside(hillFoot, 0.3), ...kerb.slice(bend)]
// The lawn starts level with the paving and meets the stairs just below them.
function hillside(x, y) {
  const { gap, level } = nearest(kerb, x, y), climb = nearest(hillFoot, x, y).gap
  const s = new Vector2(x, y).sub(ascent.foot), up = s.dot(ascent.up), away = Math.max(0, Math.abs(s.cross(ascent.up)) - ascent.width / 2, up - ascent.length)
  const rise = lerp(up / ascent.length * ascent.rise - 0.1, Math.min(0.14 * climb, 1.3 + 0.1 * climb, 6.5), smoothstep(away, 0, 5))
  return lerp(level, yardLevel + smoothstep(climb, 0, 1.5) * Math.max(0, rise), smoothstep(gap, 2.6, 8))
}
export function terrain(x, y) {
  const s = new Vector2(x, y).sub(ascent.foot), stairs = s.dot(ascent.up) > -0.01 && Math.abs(s.cross(ascent.up)) < ascent.width / 2 + 0.01
  if (inside(curb, x, y) && !stairs) return groundHeight(x, y)
  const { gap, level, index, left } = nearest(kerb, x, y), far = 1 - smoothstep(Math.hypot(x, y), 190, 300)
  if (inside(hill, x, y)) return hillside(x, y) * far
  if (index > bend) return (level + 3 * smoothstep(gap - 9, 0, 25)) * far
  if (index > tip + 1 && x > 0) {
    const beyond = nearest(farKerb, x, y), away = beyond.left ? 0 : beyond.gap
    const lawn = alone ? smoothstep(y, -75, -40) * (1 - smoothstep(y, 45, 75)) : 0
    return (level + (1.1 * smoothstep(away, 1.5, 3) + 4.6 * smoothstep(away, 3, 44)) * lawn) * far
  }
  // The courts in the west lie as low as the pond.
  return (left && gap > 0.01 && y > (alone ? 0 : -9) && x < -40 ? level * (1 - smoothstep(gap, 0, 5)) - 0.16 : level) * far
}

// The level at which a plant stands. On a slope a trunk sinks in until its
// lower side meets the ground.
export function rooted(name, x, y, scale) {
  const level = terrain(x, y)
  if (name === 'tuft0') return level + 0.02
  if (/hedge|shrub|brush|rose/.test(name)) return level - 0.04
  const r = 0.42 * scale, rim = [0, 1, 2, 3, 4, 5].map(k => terrain(x + r * Math.cos(k * Math.PI / 3), y + r * Math.sin(k * Math.PI / 3)))
  return Math.max(Math.min(level, ...rim), level - 0.15) - 0.04
}
// How far the ground rises per metre to the east and to the south.
export const gradient = (x, y) => [terrain(x + 0.5, y) - terrain(x - 0.5, y), terrain(x, y - 0.5) - terrain(x, y + 0.5)]
// Bushes grown for a slope turn with it.
export function heading(name, x, y, degrees) {
  if (name !== 'shrub1') return degrees
  const [east, south] = gradient(x, y)
  return -MathUtils.radToDeg(Math.atan2(east, -south))
}
