// How plants stand on any ground; ground.js does the same for the plaza. The
// height function may answer nothing where the ground is not known.
import { MathUtils } from 'three'
import { species } from './species.js'

// A plant that leans says so in its turn, which every list of plants hands on, from the zones
// through their bakes to the page: whole turns, which change nothing else, count 360 × its
// lean in degrees + the bearing it leans to. The lean is that of the stem at its foot; further
// up a stem rises more steeply, as those of pines do.
export const leaning = (turn, angle, bearing) => (turn % 360 + 360) % 360 + 360 * (360 * Math.round(MathUtils.clamp(angle, 0, 50)) + (Math.round(bearing) % 360 + 360) % 360)
// → metres aside per metre up at the foot, to the east and to the south
export function leanOf(turn) {
  const count = Math.floor(turn / 360), a = MathUtils.degToRad(count % 360), far = Math.tan(MathUtils.degToRad(Math.floor(count / 360)))
  return count < 360 ? [0, 0] : [far * Math.sin(a), -far * Math.cos(a)]
}
// How far aside a stem of the height `top` is at `up` for each metre of that lean; the shader
// in trees.js does the same.
export const bend = (up, top) => up * (1 - 0.3 * up / top)

// The ground a leaning trunk stands over up to the height of a head, for the barrier that
// keeps walkers off: how far to move it from the foot, [to the east, to the north], and how
// much wider it gets all around.
export function overhang(turn, scale, top, head = 1.9) {
  const [east, south] = leanOf(turn), far = bend(Math.min(head / scale, top), top) * scale / 2
  return { shift: [far * east, -far * south], more: far * Math.hypot(east, south) }
}

const low = name => /hedge|shrub|brush|rose|forsythia|ivy/.test(name)
// The level at which a plant stands. On a slope a trunk sinks in until its
// lower side meets the ground.
export function rooted(name, x, y, scale, height) {
  const level = height(x, y)
  if (!Number.isFinite(level)) return NaN
  if (name === 'tuft0') return level + 0.02
  if (low(name)) return level - 0.04
  const r = 0.42 * scale
  let least = level
  for (let k = 0; k < 6; k++) {
    const rim = height(x + r * Math.cos(k * Math.PI / 3), y + r * Math.sin(k * Math.PI / 3))
    if (rim < least) least = rim
  }
  return Math.max(least, level - 0.15) - 0.04
}
// How far the ground rises per metre to the east and to the south.
export function gradient(x, y, height) {
  const rise = [height(x + 0.5, y) - height(x - 0.5, y), height(x, y - 0.5) - height(x, y + 0.5)]
  return rise.map(v => (Number.isFinite(v) ? MathUtils.clamp(v, -0.6, 0.6) : 0))
}
// Units of a row lean with the ground between their ends, so that each begins where
// the last one stops. → { level, rise: metres up per metre along the unit }
export function laid(name, x, y, degrees, scale, height) {
  const level = rooted(name, x, y, scale, height), { length } = species[name] ?? {}
  if (!length) return { level, rise: 0 }
  const far = 0.45 * length * scale, a = MathUtils.degToRad(degrees), [from, to] = [-far, far].map(d => height(x + d * Math.cos(a), y + d * Math.sin(a))), rise = (to - from) / (2 * far)
  // Not over a step or a wall.
  if (!(Math.abs(rise) < 0.4) || Math.abs((from + to) / 2 - level) > 0.25) return { level, rise: 0 }
  return { level: (from + to) / 2 - 0.04, rise }
}
// Bushes grown for a slope turn with it; where it is nearly level they lie as
// they were laid.
export function heading(name, x, y, degrees, height) {
  if (name !== 'shrub1') return degrees
  const [east, south] = gradient(x, y, height)
  return Math.hypot(east, south) < 0.03 ? degrees : -MathUtils.radToDeg(Math.atan2(east, -south))
}
