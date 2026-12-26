// Heights and surfaces of all zones. Their knots lie on one common raster, so
// where one zone ends the next one answers.
import { nowhere } from '../format.js'

const step = 0.25
export function createFloor() {
  const sheets = new Map()
  let latest
  const holds = ({ i0, j0, nx, ny }, i, j) => i >= i0 && j >= j0 && i < i0 + nx && j < j0 + ny
  // Height of one knot in metres, or NaN. Neighbours are asked one after another,
  // so the sheet that knew the last answer comes first.
  function knot(i, j) {
    if (latest && holds(latest, i, j)) {
      const h = latest.height[(j - latest.j0) * latest.nx + i - latest.i0]
      if (h !== nowhere) return h / 100
    }
    for (const sheet of sheets.values()) {
      if (sheet === latest || !holds(sheet, i, j)) continue
      const h = sheet.height[(j - sheet.j0) * sheet.nx + i - sheet.i0]
      if (h === nowhere) continue
      latest = sheet
      return h / 100
    }
    return NaN
  }
  return {
    sheets,
    add(id, walk) {
      if (walk.step !== step) throw new Error(`${id}: walk.bin 격자 ${walk.step}m`)
      sheets.set(id, { ...walk, i0: Math.round(walk.x0 / step), j0: Math.round(walk.y0 / step) })
    },
    remove(id) {
      if (latest === sheets.get(id)) latest = null
      sheets.delete(id)
    },
    // Level ground and slopes run straight between the knots, but the edge of a
    // step or terrace stays an edge: there the closest knot counts.
    height(x, y) {
      const i = Math.floor(x / step), j = Math.floor(y / step), s = x / step - i, t = y / step - j
      const a = knot(i, j), b = knot(i + 1, j), c = knot(i, j + 1), d = knot(i + 1, j + 1)
      if (Math.max(a, b, c, d) - Math.min(a, b, c, d) < 0.12) return (a * (1 - s) + b * s) * (1 - t) + (c * (1 - s) + d * s) * t
      const near = s < 0.5 ? (t < 0.5 ? a : c) : t < 0.5 ? b : d
      if (near === near) return near
      let best = NaN, gap = 1
      for (const [h, u, v] of [[a, s, t], [b, 1 - s, t], [c, s, 1 - t], [d, 1 - s, 1 - t]]) if (h === h && u * u + v * v < gap) { gap = u * u + v * v; best = h }
      return best
    },
    underfoot(x, y) {
      const i = Math.round(x / step), j = Math.round(y / step)
      if (!(knot(i, j) === knot(i, j))) return null
      return latest.kinds[latest.kind[(j - latest.j0) * latest.nx + i - latest.i0]]
    },
  }
}
