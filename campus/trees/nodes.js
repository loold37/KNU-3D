// Which branch nodes of a plant share one light. A cherry has 12,250 nodes, far
// too many for every tree of a campus, so a plant may store one light for every
// run of 2^merge nodes. Nodes are put in an order in which each such run is a
// compact part of the crown. The bake and the app both derive that order from
// public/trees/<name>.bin, so the number of lights tells how they are merged.
import { MathUtils } from 'three'
import { range, sunDirection } from '../../daylight.js'
import { species } from './species.js'

// The crown in the distance is lit by its clumps alone. They get this many
// places each, which keeps all their lights up to a merge of 3, half at 4, …
const room = 8, { clamp, lerp } = MathUtils

// `kind`: an unpacked tree file. → { rank: place of every node, clump: place of
// the first clump, most: highest merge, lights(merge): how many of them }
export function arrange(kind) {
  const { nodes, cards, far, nodeData, cardWords, extent } = kind, rank = new Uint16Array(nodes), clumped = new Uint8Array(nodes)
  for (let k = cards - far; k < cards; k++) { const node = cardWords[4 * k + 1] >>> 16; if (node) clumped[node] = 1 }
  const wood = [], clumps = []
  for (let i = 0; i < nodes; i++) (clumped[i] ? clumps : wood).push(i)
  // Halve along the longest side; the first half is a power of two, so that
  // every run starts where a part starts.
  const halve = list => {
    if (list.length < 3) return
    const low = [65535, 65535, 65535], high = [0, 0, 0]
    for (const i of list) for (let c = 0; c < 3; c++) {
      const v = nodeData[4 * i + c]
      if (v < low[c]) low[c] = v
      if (v > high[c]) high[c] = v
    }
    const size = extent.map((e, c) => e * (high[c] - low[c])), axis = size.indexOf(Math.max(...size)), first = 2 ** (Math.ceil(Math.log2(list.length)) - 1)
    list.sort((a, b) => nodeData[4 * a + axis] - nodeData[4 * b + axis] || a - b)
    halve(list.subarray(0, first))
    halve(list.subarray(first))
  }
  const [a, b] = [wood, clumps].map(list => Uint16Array.from(list))
  halve(a)
  halve(b)
  const most = clamp(Math.floor(Math.log2(a.length / 6)), 0, 6), clump = Math.ceil(a.length / 2 ** most) * 2 ** most
  a.forEach((node, i) => { rank[node] = i })
  b.forEach((node, i) => { rank[node] = clump + room * i })
  return { rank, clump, most, lights: merge => Math.ceil((b.length ? clump + room * b.length : a.length) / 2 ** merge) }
}
// The merge that yields so many lights, or -1.
export function merged(order, count) {
  for (let merge = 0; merge <= order.most; merge++) if (order.lights(merge) === count) return merge
  return -1
}
// The nodes behind every light at one merge: the one closest to their middle,
// its place in metres and the radius of its wood, and how far the others spread
// around that middle, all before scaling. Where a trunk shares its light with the limbs
// of its fork, the light is that of the trunk: their feet lie within it, in the dark.
// Not so where the foot of the trunk went to a limb high above it.
export function groups(kind, order, merge) {
  const count = order.lights(merge), { low, extent, nodeData } = kind, list = Array.from({ length: count }, (_, g) => ({ members: [], clump: g << merge >= order.clump }))
  const spot = i => [0, 1, 2].map(c => low[c] + nodeData[4 * i + c] / 65535 * extent[c]), away = (p, q) => p.reduce((sum, v, c) => sum + (v - q[c]) ** 2, 0)
  for (let i = 0; i < kind.nodes; i++) list[order.rank[i] >> merge].members.push(i)
  let last = 0
  return list.map(({ members, clump }) => {
    // Places between wood and clumps, and between clumps, belong to nobody.
    if (!members.length) return { at: spot(last), thick: nodeData[4 * last + 3] / 1e5, spread: 0, clump, empty: true }
    const spots = members.map(spot), middle = [0, 1, 2].map(c => spots.reduce((sum, p) => sum + p[c], 0) / spots.length), far = spots.map(p => away(p, middle))
    const girth = members.map(i => nodeData[4 * i + 3] / 1e5), most = Math.max(...girth), square = far.reduce((a, b) => a + b) / far.length
    const bole = !clump && most > 0.15 ? far.map((d, k) => (girth[k] < 0.9 * most ? Infinity : d)) : far, apt = Math.min(...bole) < 4 * square ? bole : far, best = apt.indexOf(Math.min(...apt))
    last = members[best]
    return { at: spots[best], thick: nodeData[4 * last + 3] / 1e5, spread: Math.sqrt(square), clump }
  })
}

// A whole limb or cloud of needles with one light stands out from the next one like a lamp
// or a hole. So the app gives every run of 2^finer nodes a light of its own, between those
// of the runs around it, be they of the near crown or of the distant one. Writes eight
// bytes per light to `out`, like those it reads; `from` and `to` count lights.
const around = 6
export function soften(kind, order, merge, finer, lights, from, out, to) {
  const { own, next, share } = (kind.between ??= {})[merge] ??= between(kind, order, merge, finer), count = own.length / around, light = new Float32Array(8 * count)
  for (let i = 0; i < 8 * count; i++) { const v = lights[8 * from + i] / 255; light[i] = i % 8 < 3 ? v * v : v }
  // A place that happens to lie deep in the leaves, or in a gap between them, speaks for
  // itself alone: its light keeps to what is usual next to it, and a little to that of
  // the whole crown, through which light passes on.
  for (const [first, last] of [[0, 3], [3, 4]]) {
    const all = Array.from({ length: count }, (_, g) => light.subarray(8 * g + first, 8 * g + last).reduce((a, b) => a + b)), lit = all.filter(v => v), whole = lit.reduce((a, b) => a + b, 0) / Math.max(1, lit.length)
    all.forEach((v, g) => {
      const near = Array.from(own.subarray(around * g, around * (g + 1)), k => all[k]).sort((a, b) => a - b), usual = lerp((near[2] + near[3]) / 2, whole, 0.3), wanted = lerp(clamp(v, 0.7 * usual, 1.25 * usual), usual, 0.3)
      for (let c = first; c < last; c++) light[8 * g + c] = v ? light[8 * g + c] * wanted / v : wanted / (last - first)
    })
  }
  for (let f = 0; f < order.lights(finer); f++) for (let c = 0; c < 8; c++) {
    let sum = 0
    for (let k = around * f; k < around * (f + 1); k++) sum += share[k] * light[8 * next[k] + c]
    out[8 * (to + f) + c] = Math.round(255 * Math.min(1, c < 3 ? Math.sqrt(sum) : sum))
  }
}
// The runs next to each run, and those next to each finer one with their shares.
function between(kind, order, merge, finer) {
  const [coarse, fine] = [merge, finer].map(m => groups(kind, order, m)), share = []
  const closest = ({ at }, self) => coarse.map((g, k) => [k === self || g.empty ? Infinity : Math.hypot(...g.at.map((v, c) => v - at[c])), k]).sort((a, b) => a[0] - b[0]).slice(0, around + 1)
  const own = Uint16Array.from(coarse.flatMap((g, k) => closest(g, k).slice(0, around).map(([, i]) => i)))
  const next = Uint16Array.from(fine.flatMap(g => {
    const found = closest(g), reach = found.pop()[0], worth = found.map(([d]) => (1 - d / reach) ** 2 + 1e-6), total = worth.reduce((a, b) => a + b)
    share.push(...worth.map(w => w / total))
    return found.map(([, i]) => i)
  }))
  return { own, next, share }
}

// Clipped and flowering bushes are a closed coat of leaves over a dark mound. Their
// nodes lie within that coat, where next to no light arrives, but what one sees of
// them is its outside. So they are lit from just beyond their leaves, and more finely
// than crowns: a hedge is bright on one side and in the shade on the other.
export const coated = name => Boolean(species[name]?.coat)
// A solid body stands for these in the bake: with single leaves in its way the low sun
// would reach one light and miss the next.
export const solid = name => species[name]?.coat === 2
export const coat = 2
// For every light at one merge a place before its leaves, in metres before scaling:
// the nearest one with half of all directions free of leaves, as before a wall of
// them. A gap between two mounds or the hollow inside one is no such place, nor is
// the end of a unit in a `row`, where the next one begins. `least`: height below which
// the ground may be in the way.
export function outside(kind, order, merge, { row = false, least = -Infinity } = {}) {
  const { low, extent, cards, far, cardWords } = kind, count = cards - far, spots = new Float32Array(3 * count), sums = Array.from({ length: order.lights(merge) }, () => new Float32Array(7))
  let wide = 0
  for (let k = 0; k < count; k++) {
    const [a, b, c, d] = cardWords.subarray(4 * k, 4 * k + 4), size = (d & 255) / 150, sum = sums[order.rank[b >>> 16] >> merge]
    ;[a & 65535, a >>> 16, b & 65535].forEach((v, i) => {
      spots[3 * k + i] = low[i] + v / 65535 * extent[i]
      sum[i] += size * spots[3 * k + i]
      // Leaves point the way they grow.
      sum[3 + i] += size * (c >>> 8 * i << 24 >> 24) / 127
    })
    sum[6] += size
    wide += size / count
  }
  const clear = (0.5 * wide) ** 2, near = (0.75 * wide) ** 2
  // The share of the directions in which no leaf is met.
  const open = ([x, y, z]) => {
    let free = rays.length
    for (const [u, v, w] of rays) for (let i = 0; i < spots.length; i += 3) {
      const a = spots[i] - x, b = spots[i + 1] - y, c = spots[i + 2] - z, square = a * a + b * b + c * c, along = a * u + b * v + c * w
      if (square < near) return 0
      if (along > 0 && square - along * along < clear) { free--; break }
    }
    return free / rays.length
  }
  const places = sums.map(sum => {
    if (!sum[6]) return null
    const middle = [0, 1, 2].map(i => sum[i] / sum[6]), l = Math.hypot(sum[3], sum[4], sum[5]) || 1
    if (row && Math.abs(sum[3]) > 0.7 * l) return null
    let best = middle, most = -Infinity
    for (const up of [0.1, 0.8]) {
      const out = [sum[3] / l, sum[4] / l + up, sum[5] / l], m = Math.hypot(...out)
      for (let t = 0; t < 1 && 0.5 - 0.4 * t > most; t += 0.07) {
        const p = middle.map((v, i) => v + t * out[i] / m), worth = Math.min(open(p), 0.5) - 0.4 * t
        if (worth > most) { most = worth; best = p }
      }
    }
    return [best[0], Math.max(best[1], least), best[2]]
  })
  // The others, and those without leaves, get what the next ones get.
  const away = (p, q) => p.reduce((d, v, i) => d + (v - q[i]) ** 2, 0), leafy = places.filter(Boolean)
  return places.map((p, k) => p ?? (at => leafy.reduce((a, b) => (away(b, at) < away(a, at) ? b : a)))(groups(kind, order, merge)[k].at))
}
const rays = Array.from({ length: 40 }, (_, k) => { const y = 1 - (k + 0.5) / 20, r = Math.sqrt(1 - y * y); return [r * Math.cos(2.39996 * k), y, r * Math.sin(2.39996 * k)] })

// A guess at the light in the crown of a tree that stands on its own, fitted to
// the path traced plaza: brightness of the shade, then the share of the sun,
// each as [everywhere, + at the outside, + at the top, + on the sunny side].
const moods = {
  cherry: [[0.15, 0.04, 0.15, 0.07], [0.05, 0.12, 0.16, 0.15]], bare: [[0.15, 0.04, 0.04, 0.05], [0.42, 0.18, 0.16, 0.32]],
  needle: [[0.08, 0.05, 0.03, 0.04], [0.2, 0.2, 0.08, 0.35]], bush: [[0.07, 0.03, 0.04, 0.03], [0.2, 0.2, 0.15, 0.3]],
}
const mood = name => moods[/cherry|forsythia/.test(name) ? 'cherry' : /plane|zelkova|ginkgo|maple|willow|crape|ivy/.test(name) ? 'bare' : /pine|cedar|redwood/.test(name) ? 'needle' : 'bush']
// Writes eight bytes per light as in trees.bin. `cos`, `sin`: turn of the plant.
// `sun`: per light the share of the sun that gets past everything else, if known.
export function guess(name, kind, list, cos, sin, out, at = 0, sun) {
  const [shade, lit] = mood(name), { low, extent } = kind
  list.forEach((group, g) => {
    const e = group.at.map((v, c) => 2 * (v - low[c]) / extent[c] - 1), far = Math.hypot(...e) || 1, outer = Math.min(1, far)
    const d = [(e[0] * cos + e[2] * sin) / far, e[1] / far, (e[2] * cos - e[0] * sin) / far]
    const terms = [1, outer * outer, outer * d[1], outer * d.reduce((s, v, c) => s + v * sunDirection.getComponent(c), 0)], total = list => list.reduce((s, v, i) => s + v * terms[i], 0)
    const level = Math.max(0.01, total(shade))
    for (let c = 0; c < 3; c++) {
      out[at + 8 * g + c] = 255 * Math.sqrt(Math.min(1, level * [1.06, 1, 0.95][c] / range))
      out[at + 8 * g + 4 + c] = 127.5 * (1 + clamp(0.5 * d[c] + [-0.25, 0.3, -0.04][c], -1, 1))
    }
    out[at + 8 * g + 3] = 255 * clamp(total(lit) * (sun ? sun[g] : 1), 0, 1)
  })
}
