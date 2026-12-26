import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { alone } from './around.js'
import { createEntrance } from './campus/entrance.js'
import { footway } from './campus/plaza.js'
import { aside, batch, beam, box, corrugated, drape, finer, lifted, mesh, offset, place, ribbon, slab, woven } from './geometry.js'
import { bank, onStand, terrain, tread } from './ground.js'
import {
  ascent, banks, bed, bend, beside, blocks, brow, buildings, cafe, cafeFront, crown, curb, deck, entry, farKerb, footprint, forecourt, inside, kerb, nearest, parting, plaza, points, pond, posts,
  promenade, reach, seats, seatSize, sill, stage, stand, strip as sloping, tier, tip, wall, wallLine, waterLevel, yard,
} from './layout.js'
import { beds, grove, hedges } from './planting.js'
import { createProps } from './props.js'
import { anniversary, flower, hedgeSides, joints, knu, menu, octagon, prompt, sign, wallBoard, wallMark } from './signs.js'

function finish(name, color) {
  return new THREE.MeshStandardMaterial({ name, color })
}

const stone = finish('granite', 0xc7c5bf), basinStone = finish('basin', 0x938974)
const brick = finish('pavers', 0xa97d6e), path = finish('pavers', 0x8b8b89), walkway = finish('pavers', 0x9e897f), pale = finish('pavers', 0xb6b7b6)
const lawn = finish('grass', 0x9a9658), straw = finish('grass', 0xa2976c), turf = finish('grass', 0xa19e5c), soil = finish('grass', 0x675848), twigs = finish('grass', 0x2b211a), shade = finish('grass', 0x3f3228), moss = finish('grass', 0x5d6636)
const granite = finish('stand', 0xaaa9a6), rosy = finish('stand', 0xb79a8f), red = finish('paint', 0xc4463e)
const road = finish('stand', 0x646567)
const concrete = 0xb5b6b5, white = 0xc9cac8, amber = 0xc28a2c, gold = 0xc99a3a, canvas = 0xd3d3cf
// Coated window glass; main.js gives it a view of its surroundings to reflect.
export const glass = new THREE.MeshPhysicalMaterial({ color: 0x0a1211, roughness: 0.06, ior: 2.2, specularColor: 0xa9e2da, userData: { local: true } })

const near = woven((x, y) => bank(x, y, alone && (y > 40.4 || (x > 12.45 && y > 39.5)), true)), above = woven((x, y) => bank(x, y, true))
// Behind the stand the lawn begins exactly where its uppermost tread ends.
const crest = tier(stand.rear), summit = tread(stand.rear * stand.depth - 1e-6)
const behind = Object.assign((x, y) => (nearest(crest, x, y).gap < 1e-4 ? summit : above(x, y)), { size: above.size })
const oval = (x, y, rx, ry) => new THREE.EllipseCurve(x, y, rx, ry).getPoints(72).slice(0, -1)

// With the campus around it the plaza ends at the kerb and, in the north, at the
// road above the slope of the flower clock. The lawn of that slope and the
// edgings belong to the campus, what lies and stands on it to the plaza.
const rampart = [...curb.slice(0, parting), ...kerb.slice(bend + 1, crown), brow, ...curb.slice(parting + 4)]
const within = (x, y, margin) => inside(rampart, x, y) || nearest([...rampart, rampart[0]], x, y).gap < margin
// Of its kerbs and footways only those beside the plaza itself stay: further up the slope
// the campus draws what has been measured there.
const further = (x, y) => !inside(curb, x, y) && nearest([...curb, curb[0]], x, y).gap > 1
// Notes for the bake, and in `outside` whether the campus replaces this: yes, or
// those triangles for a corner of which a function says so.
const tag = ({ userData }, notes) => Object.assign(userData, notes)

function basin(model) {
  slab(model, basinStone, offset(pond, 0.16), waterLevel - 0.4, 0.4 - waterLevel, offset(pond, -0.16))
  slab(model, stone, offset(pond, 0.21), 0, 0.065, offset(pond, -0.21))
  posts.forEach((p, i) => {
    const next = posts[(i + 1) % posts.length], { tall, corner } = p
    const [ahead, behind] = [next.clone().sub(p).normalize(), p.clone().sub(posts.at(i - 1)).normalize()]
    const post = place(model, new THREE.Group(), p.x, p.y, 0, THREE.MathUtils.radToDeg(ahead.add(behind).angle()))
    const height = tall ? 0.89 : 0.86, width = tall ? 0.23 : 0.21, breadth = corner ? 0.36 : width
    mesh(post, new RoundedBoxGeometry(breadth, height, width, 1, 0.018), stone, 0, 0, height / 2)
    if (tall) {
      box(post, concrete, 0, 0, height, breadth - 0.035, 0.195, 0.02)
      mesh(post, new RoundedBoxGeometry(breadth + 0.01, 0.19, 0.24, 1, 0.014), stone, 0, 0, 1.005)
      sign(post, flower, 0, -0.121, 1.005, 0.16)
    }
    beam(model, stone, new THREE.Vector3(p.x, 0.69, -p.y), new THREE.Vector3(next.x, 0.69, -next.y), 0.068)
  })
}

// What covers the ground, in the order in which it is laid.
const covers = [['pavers', plaza], ['pavers', forecourt], ['grass', banks]]
// What a walker treads on. The café stands on boards; seams count as stone.
export function underfoot(x, y) {
  const along = reach(x, y) - stand.first, front = cafeFront.clone().multiplyScalar(cafe[3] / 2 + deck.depth / 2)
  if (inside(footprint(cafe[0] + front.x, cafe[1] + front.y, deck.width, deck.depth, cafe[4]), x, y)) return 'wood'
  if (inside(stage.loop, x, y) || nearest(stage.front, x, y).gap < 0.8) return 'stone'
  if (onStand(x, y)) return along % stand.depth < 0.36 ? 'stone' : 'grass'
  return covers.findLast(([, loop]) => inside(loop, x, y))?.[0] ?? 'pavers'
}

function paving(model) {
  drape(model, walkway, plaza, near, { hole: offset(promenade, -0.05) })
  drape(model, brick, forecourt, near).userData.share = 0.35
  // Behind the stand its fine lawn goes on until azaleas hide the coarser one.
  const rear = tier(stand.rear, 1.1).toReversed(), end = banks.findIndex(p => p.distanceTo(crest[3]) < 1e-6)
  drape(model, lawn, banks.toSpliced(end + 1, 2, ...rear), behind).userData.share = 0.45
  drape(model, turf, [...crest, ...rear], behind)
  slab(model, path, promenade, 0.008, 0, pond)
  slab(model, stone, offset(promenade, 0.11), 0.01, 0, promenade)

  const patch = (color, loop, lift = 0.014, share = 1) => {
    const outline = Array.isArray(loop[0]) ? points(loop) : loop
    covers.push([color.name === 'granite' ? 'stone' : color.name, outline])
    drape(model, color, outline, lifted(near, lift)).userData.share = share
  }
  // Lawns west and north of the pond, with brick paths left between them.
  patch(lawn, [[-26.2, 2.3], [-21.6, 7.3], [-25.6, 12.9], [-29, 10.6], [-29.8, 7.5]])
  patch(lawn, [[-20.6, 10.4], [-16.6, 19.4], [-18.7, 25.1], [-22.3, 23.2], [-24.8, 15.3]])
  patch(lawn, [[-13.6, 23], [-8.2, 25.3], [-2.1, 24.4], [2.6, 22.1], [10.4, 23.6], [7.4, 34.6], [5.1, 36.2], [1.9, 34.6], [-7, 33.2], [-12, 34.2], [-16.2, 28.3]])
  if (alone) patch(pale, [[12.4, 22.4], [15.6, 20.5], [17, 20.3], [15.9, 25], [14.1, 31], [12, 40], [5.6, 38.4], [7.7, 34.8], [10.8, 23.7]], 0.012)
  else {
    patch(pale, [[19.3, 22.7], [18.2, 24.2], [11, 27.6], [11.7, 25.6], [12.6, 25.4], [18.9, 22.9]], 0.012)
    patch(walkway, [[18.2, 24.2], [16.4, 27.1], [13, 39.2], [5.6, 38.4], [7.7, 34.8], [9.6, 30], [11, 27.6]], 0.012)
  }
  // The avenue of cherries: brick between strips of thin grass.
  const avenue = new THREE.SplineCurve(points([[-41.05, -4.6], [-39.3, -2], [-36.6, 6], [-35.1, 12], [-33.9, 16.4], [-32.7, 21], [-31.2, 26], [-29.4, 30.5], [-28.2, 35], [-28, 41], [-27.2, 47]])).getPoints(40)
  const strip = (from, to, first, last) => [...aside(avenue, from).slice(first, last), ...aside(avenue, to).slice(first, last).reverse()]
  patch(brick, strip(1.9, -1.9, 0, 41), 0.012, 0.8)
  patch(lawn, strip(5.6, 2, 9, 34))
  for (const side of [-1, 1]) patch(stone, side < 0 ? strip(-1.88, -2.02, 4, 35) : strip(2.02, 1.88, 9, 34), 0.02, 0.6)
  patch(lawn, [...aside(avenue, -2).slice(4, 35), ...points([[-40.2, 35.2], [-47.2, 34.4], [-49.6, 20], [-51.2, 5], [-45, 1.6]])], 0.014, 0.6)
  // The lawn, the paths and the paved hexagon before the grass stand.
  patch(brick, [[5.2, -25.4], [11.7, -21.4], [12.3, -30.1], [14, -33], [22, -38.8], [25.2, -38.2], [28.6, -36.1], [29.9, -33.6], [30.8, -22.6], [29, -22.6], [26.7, -24.6], [15.6, -31.3], [6.3, -27.8]], 0.012)
  // With the campus a path runs along the wall of the entrance to its stairs.
  if (!alone) patch(brick, [[23.2, -14.7], [33, -13.4], [33, -16.6], [22.2, -17.6], [20.6, -16]], 0.012)
  patch(turf, [[12.3, -30.1], [11.7, -21.6], [12.4, -20.8], [19.5, -15.6], ...alone ? [[22.2, -19.6], [25.3, -15.5], [31, -20.4]] : [[22.2, -17.6], [33, -16.6], [33, -18.5], [31.4, -20.7]], [30.9, -22.6], [29, -22.6], [26.7, -24.6], [15.6, -31.3]])
  patch(pale, [[15.6, -31.5], [23.1, -37], [27.8, -34.8], [27.2, -28.9], [26.9, -24.9]])
  // Moss and thin grass on the mounds around the trunks in the paving, loose
  // soil around the pines at the wall.
  const mound = (color, x, y, r, height, level, every = 3) => drape(model, color, oval(x, y, r, r).filter((_, i) => i % every === 0).map((p, i) => p.sub({ x, y }).multiplyScalar(1 + 0.13 * Math.sin(i * every * 0.263 + x) + 0.09 * Math.sin(i * every * 0.437 + y)).add({ x, y })), (u, v) => level(u, v) + 0.016 + height * Math.max(0, 1 - Math.hypot(u - x, v - y) / r), { cell: 0.4 })
  for (const [name, x, y, , scale] of grove) {
    if (name.startsWith('cherry') && inside(curb, x, y) && !onStand(x, y) && !covers.some(([name, loop]) => name === 'grass' && inside(loop, x, y))) mound(moss, x, y, 0.62 * scale, 0.09, near)
    if (name === 'pine1') mound(soil, x, y, 0.6 * scale, 0.16, (u, v) => bank(u, v, false), 2)
  }
  // The oval in the north.
  patch(path, [[-33, 67.5], [-30.8, 71.4], [-27.4, 72.6], [-17.7, 80.4], [-9, 83.3], [-2, 87.4], [2.2, 80], [-4, 76.5], [-16, 77.4], [-26, 73]], 0.012, 0.35)
  patch(pale, oval(-16.2, 54, 11.9, 12.6), 0.012, 0.35)
  patch(path, [[-41.2, 34.6], [-34.8, 34.6], [-30.6, 40], [-29.6, 48], [-41.2, 49]], 0.012, 0.5)

  // Both footways: a pale gutter along the kerb, then brick. In truth the brick begins
  // right behind the kerb.
  const east = kerb.slice(tip, bend + 1), along = (color, line, from, to) => {
    const strip = [...aside(line, -from), ...aside(line, -to).reverse()]
    covers.push([color.name, strip])
    drape(model, color, strip, lifted(above, 0.014)).userData.share = 0.45
  }
  if (alone) {
    along(pale, east, 0.17, 0.95)
    along(brick, east, 0.95, 2.75)
    along(pale, kerb.slice(entry, tip + 1), 0.17, 0.8)
  } else [kerb.slice(tip, yard + 1), kerb.slice(yard, bend + 1), kerb.slice(entry, tip + 1)].forEach((line, i) => along(brick, line, 0.17, footway[i]))
  for (const line of [kerb.slice(0, tip + 1), east, kerb.slice(bend)]) tag(ribbon(model, granite, line, 0.18, 0.3, 0.02), { outside: further })

  const [first, ...rest] = [aside(stage.front, 0), aside(stage.front, 0.4), aside(stage.front, 0.8)]
  slab(model, granite, stage.loop, -0.1, stage.top + 0.1)
  rest.forEach((edge, i) => slab(model, granite, [...(i ? rest[0] : first), ...edge.toReversed()], -0.1, 0.1 + stage.top * (2 - i) / 3))
  // Low walls hold the lawn that climbs beside the stage to the footway.
  const [b, a] = sloping, flank = Array.from({ length: 6 }, (_, i) => a.clone().lerp(b, alone ? 0.22 * i - 0.1 : 0.2 * i))
  for (const line of [flank, sill]) ribbon(model, stone, line.map(p => Object.assign(p.clone(), { level: above(p.x, p.y - 0.02) })), 0.34, 2.4, alone ? 0.03 : 0.25)
  drape(model, soil, bed.loop, (x, y) => bank(x, y, false), { cell: 0.6 })
  ribbon(model, stone, bed.foot.map(p => Object.assign(p.clone(), { level: near(p.x - 0.05, p.y) + 0.12 })), 0.16, 0.15)

  for (const [x, y, a] of seats) {
    const chair = place(model, new THREE.Group(), x, y, near(x, y), a)
    const size = seatSize
    mesh(chair, new RoundedBoxGeometry(size, size, size, 1, 0.014), stone, 0, 0, size / 2)
    sign(chair, knu, 0, -size / 2 - 0.001, 0.23, 0.34)
    sign(chair, anniversary, size / 2 + 0.001, 0, 0.23, 0.32, 90)
  }
  for (const [x, y, length, width, a] of blocks) {
    mesh(model, new RoundedBoxGeometry(length, 0.62, width, 1, 0.02), stone, x, y, near(x, y) + 0.18, a)
  }
}

// Four broad grass treads behind granite risers, open towards the pond.
function grassStand(model) {
  const { first, depth, count, rear, top, rise } = stand
  for (let k = 0; k < count; k++) {
    const level = top + k * rise, base = k ? level - rise - 0.08 : -0.1, back = tier(k, 0.36), next = tier(Math.min(k + 1, rear))
    slab(model, k ? granite : rosy, [...tier(k), ...back.toReversed()], base, level - base)
    // The lawn ends at the walls on both sides.
    const between = (line, other) => line.map((p, i) => {
      if (i % 3) return p
      const along = line[i ? 2 : 1].clone().sub(p).normalize(), end = other[i].clone().sub(p).normalize()
      return along.multiplyScalar(0.14 / Math.abs(along.cross(end))).add(p)
    })
    // It starts a little below its coping, or the sky would show in between.
    drape(model, turf, [...between(back, next), ...between(next, back).toReversed()], (x, y) => {
      const along = THREE.MathUtils.clamp(reach(x, y) - first, k * depth, (k + 1) * depth - 1e-6)
      return along % depth < 0.8 ? level - 0.012 : tread(along)
    })
    for (const end of [0, 3]) {
      const a = tier(k)[end], b = next[end]
      box(model, granite, (a.x + b.x) / 2, (a.y + b.y) / 2, 0.1, a.distanceTo(b), 0.3, level - 0.035, THREE.MathUtils.radToDeg(b.clone().sub(a).angle()))
    }
  }
  // Something green below the seam between the uppermost tread and the lawn.
  slab(model, turf, [...crest, ...tier(rear, 0.03).toReversed()], 2, summit - 2.03)
  const { foot, up, length, steps, width: broad } = ascent, turn = -THREE.MathUtils.radToDeg(Math.atan2(up.x, up.y))
  for (let i = 0; i < steps; i++) {
    const p = beside(ascent, (i + 0.5) * length / steps, 0)
    box(model, brick, p.x, p.y, near(foot.x, foot.y) + (i + 1) * ascent.rise / steps - 0.6, broad, length / steps + 0.02, 0.6, turn)
  }
}

// The container café of photos 08 to 10. Local x runs to its right-hand end,
// and the open hatch lets the sports field behind it shine through.
function kiosk(model) {
  const [x, y, w, d, angle] = cafe, front = place(model, new THREE.Group(), x, y, near(x, y), angle)
  const dark = 0x34363a, wood = 0x2c1d15, black = 0x1b1c1f, top = 2.9, face = -d / 2, hatch = [0.18, 1.05], counter = 1.25, lintel = 2.32
  const put = (color, from, to, low, high, at = 0, depth = d - 0.08) => box(front, color, (from + to) / 2, at, low, to - from, depth, high - low)
  // The ground of the campus falls a little along it.
  if (!alone) put(concrete, -w / 2, w / 2, -0.4, 0)
  // Four bars around an opening.
  const surround = (color, from, to, low, high, bar, at, depth, sill = bar) => {
    put(color, from, to, low, low + sill, at, depth)
    put(color, from, to, high - bar, high, at, depth)
    put(color, from, from + bar, low + sill, high - bar, at, depth)
    put(color, to - bar, to, low + sill, high - bar, at, depth)
  }
  put(red, 0.04 - w / 2, hatch[0], 0, top)
  put(red, hatch[1], w / 2 - 0.04, 0, top)
  put(red, ...hatch, 0, counter)
  put(red, ...hatch, lintel, top)
  for (const [from, to, low, high, at, depth] of [
    [hatch[0], hatch[0] + 0.02, counter, lintel, 0, 2.3], [hatch[1] - 0.02, hatch[1], counter, lintel, 0, 2.3], [...hatch, lintel - 0.02, lintel, 0, 2.3],
    [...hatch, counter, 1.55, 1.1, 0.08], [...hatch, 2.14, lintel, 1.1, 0.08], [0.59, 0.64, 1.55, 2.14, 1.1, 0.05],
  ]) put(wood, from, to, low, high, at, depth)
  put(0x8f9396, 0.3, 0.74, counter, 1.63, 0.35, 0.4)
  put(black, 0.32, 0.72, 1.63, 1.73, 0.35, 0.36)
  put(black, 0.82, 0.96, counter, 1.59, 0.3, 0.2)

  const wing = w / 2 - 0.12
  for (const [from, to, low, high] of [[-wing, -0.42, 0.13, 2.78], [1.62, wing, 0.13, 2.78], [-0.42, 1.62, 0.13, 1.2], [-0.42, 1.62, 2.44, 2.78]]) corrugated(front, red, from, to, low, high, face)
  const back = place(front, new THREE.Group(), 0, 0, 0, 180)
  for (const [from, to, low, high] of [[-wing, -hatch[1], 0.13, 2.78], [-hatch[0], wing, 0.13, 2.78], [-hatch[1], -hatch[0], 0.13, 1.55], [-hatch[1], -hatch[0], 2.14, 2.78]]) corrugated(back, red, from, to, low, high, face)
  corrugated(place(front, new THREE.Group(), -w / 2, 0, 0, -90), red, 0.12 - d / 2, d / 2 - 0.12, 0.13, 2.78, 0)
  for (const [low, high] of [[0, 0.14], [2.77, top]]) {
    for (const s of [-1, 1]) put(red, -w / 2, w / 2, low, high, s * (d / 2 - 0.03), 0.07)
    for (const s of [-1, 1]) put(red, s * (w / 2 - 0.03) - 0.035, s * (w / 2 - 0.03) + 0.035, low, high, 0, d)
  }
  for (const s of [-1, 1]) for (const t of [-1, 1]) put(red, s * (w / 2 - 0.07) - 0.075, s * (w / 2 - 0.07) + 0.075, 0, top, t * (d / 2 - 0.07), 0.15)
  // Cargo doors with their lock rods at the northern end.
  for (const s of [-1, 1]) {
    put(red, w / 2 - 0.05, w / 2, 0.16, 2.75, s * 0.54, 1.05)
    for (let k = 0; k < 4; k++) put(red, w / 2, w / 2 + 0.022, 0.32 + k * 0.61, 0.76 + k * 0.61, s * 0.54, 0.9)
    for (const at of [0.24, 0.84]) beam(front, 0x8d3a35, new THREE.Vector3(w / 2 + 0.05, 0.1, s * at), new THREE.Vector3(w / 2 + 0.05, 2.8, s * at), 0.018, 8)
  }

  // Folding windows in a flat red frame; the middle one is the hatch.
  for (const [at, width, leaves] of [[-2.54, 2.7, 5], [0.6, 2, 0], [3.56, 2.73, 5]]) {
    const from = at - width / 2, to = at + width / 2, out = face - 0.045
    surround(red, from - 0.09, to + 0.09, 1.15, 2.55, 0.11, face, 0.05)
    surround(dark, from, to, 1.23, 2.46, 0.08, out, 0.1, 0.12)
    for (const [a, b] of leaves ? [[from, to]] : [[from, hatch[0]], [hatch[1], to]]) put(glass, a + 0.05, b - 0.02, 1.33, 2.4, face - 0.03, 0.02)
    if (leaves) {
      put(dark, from + 0.08, to - 0.08, 2.31, 2.38, out - 0.012, 0.06)
      put(dark, from + 0.08, to - 0.08, 1.35, 1.43, out - 0.012, 0.06)
      for (let i = 0; i <= leaves; i++) {
        const u = from + 0.12 + i * (width - 0.24) / leaves
        put(dark, u - 0.055, u + 0.055, 1.35, 2.38, out - 0.01, 0.06)
      }
    } else for (const u of hatch) put(dark, u - 0.035, u + 0.035, 1.35, 2.38, out, 0.08)
  }
  put(dark, -4.12, 5.08, 1.215, 1.26, face - 0.2, 0.36)
  // Speakers, a sound bar and the lit menu beside the hatch.
  for (const u of [-4.06, 5.02]) put(black, u - 0.09, u + 0.09, 2.48, 2.74, face - 0.1, 0.18)
  put(black, 1.4, 2.36, 2.62, 2.74, face - 0.05, 0.09)
  put(black, 1.76, 2.12, 1.35, 2.17, face - 0.05, 0.1)

  // Striped awning, let down from the edge of the roof.
  const slope = 0.11, length = 1.24, stripes = 47, step = 11 / stripes, hinge = 3.14, awning = place(front, new THREE.Group(), -0.6, face, hinge)
  awning.rotation.x = slope
  box(awning, canvas, 0, -length / 2, -0.012, 11, length, 0.02)
  const rim = face - length * Math.cos(slope), hem = hinge - 0.01 - length * Math.sin(slope)
  put(canvas, -6.1, 4.9, hem - 0.24, hem + 0.02, rim, 0.02)
  put(concrete, -6.1, 4.9, top, hinge + 0.03, face + 0.05, 0.12)
  for (let i = 0; i < stripes; i++) {
    const u = (i + 0.5 - stripes / 2) * step
    box(awning, black, u, -length / 2, -0.016, step / 2, length + 0.006, 0.028)
    put(black, u - 0.6 - step / 4, u - 0.6 + step / 4, hem - 0.244, hem + 0.024, rim, 0.028)
  }
  for (const u of [-5.6, -2.2, 1.2, 4.6]) beam(front, concrete, new THREE.Vector3(u, 2.83, 1.24), new THREE.Vector3(u, hem - 0.03, -rim - 0.06), 0.02, 6)

  put(0x4a4c50, -deck.width / 2, deck.width / 2, alone ? 0 : -0.3, deck.height, face - deck.depth / 2, deck.depth)
  put(canvas, -1.9, 3.1, 3.17, 4.12, face + 0.2, 0.18)
  for (const u of [-1.6, 0.6, 2.8]) put(concrete, u - 0.04, u + 0.04, top, 3.2, face + 0.24, 0.06)
  sign(front, prompt, 0.6, face + 0.1, 3.645, 5)
  sign(front, octagon, 5.42, face - 0.07, 2.27, 0.62)
  put(gold, 5.2, 5.64, 2.05, 2.49, face - 0.03, 0.06)
  for (const [u, h] of [[-4.95, 1.5], [5.42, 1.29]]) {
    put(black, u - 0.335, u + 0.335, h - 0.59, h + 0.59, face - 0.02, 0.05)
    sign(front, menu, u, face - 0.05, h, 0.64)
  }
}

// White slabs of stone, 40 cm wide, below a coping that follows the footway.
function cladding(model, felled) {
  for (const [x, y, u, v, from, to, emblem] of wall) {
    const length = Math.hypot(u - x, v - y), piece = place(model, new THREE.Group(), (x + u) / 2, (y + v) / 2, 0, THREE.MathUtils.radToDeg(Math.atan2(v - y, u - x)))
    const course = (color, depth, ...heights) => {
      const shape = new THREE.Shape(points(heights.map((h, i) => [i % 3 ? length / 2 : -length / 2, h])))
      mesh(piece, new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2), color).userData.share = 2
    }
    course(white, 0.3, -0.1, -0.1, to - 0.08, from - 0.08)
    course(concrete, 0.34, from - 0.08, to - 0.08, to, from)
    joints(piece, length, from - 0.08, to - 0.08, 0.154)
    if (!emblem) continue
    const { at, board, size } = emblem
    sign(piece, wallMark, at - length / 2, -0.158, 1.4, 6.45 * size)
    box(piece, 0x434a46, board - length / 2, -0.14, 1.315 - 0.615 * size, 2.33 * size, 0.06, 1.23 * size)
    sign(piece, wallBoard, board - length / 2, -0.174, 1.315, 2.33 * size)
  }
  // Low edge below the hedge further north.
  const edge = wallLine.slice(0, alone ? 4 : 2).map(p => Object.assign(p.clone(), { level: above(p.x, p.y) }))
  ribbon(model, granite, edge, 0.3, 1.4, 0.1)
  // The dark inside of the hedges; trees.js puts the twigs around it and leaves
  // out the felled ones.
  for (const { unit, line } of hedges) {
    if (unit === 'brush2') continue
    const units = grove.filter(([name]) => name === unit), before = model.children.length, away = ([, u, v], x, y) => Math.hypot(u - x, v - y)
    const [half, height] = unit === 'brush0' ? [0.17, 0.8] : [0.11, 0.38], [from, ...rest] = points(line), last = rest.pop()
    const short = (end, next) => end.clone().lerp(next, 0.1 / end.distanceTo(next))
    const middle = finer([short(from, rest[0] ?? last), ...rest, short(last, rest.at(-1) ?? from)], 2)
    for (const p of middle) p.level = terrain(p.x, p.y)
    hedgeSides(model, middle, half + 0.09, unit === 'brush0' ? 1.14 : 0.58)
    for (const p of middle) p.level += height
    // Little light gets through the twigs to the side away from the sun.
    const sunny = Math.sign(line[0][1] - line.at(-1)[1]), edge = s => (s > 0 ? aside(middle, half) : aside(middle, -half).reverse())
    ribbon(model, twigs, edge(sunny), 2 * half, height + 0.1)
    ribbon(model, shade, edge(-sunny), 0.02, height + 0.1)
    if (felled) for (const part of model.children.slice(before)) tag(part, { outside: (x, y) => { const [, u, v] = units.reduce((a, b) => (away(b, x, y) < away(a, x, y) ? b : a)); return felled(u, v) } })
  }
}

// The slope of the flower clock in the aerial 01: brick steps between two beds
// of bushes, letters at the top and the footway along the road.
const letters = [
  [[0, 0], [0.26, 0], [0.26, 0.36], [0.4, 0.51], [0.68, 0], [0.98, 0], [0.58, 0.71], [0.95, 1.1], [0.63, 1.1], [0.26, 0.7], [0.26, 1.1], [0, 1.1]],
  [[0, 0], [0.25, 0], [0.25, 0.68], [0.72, 0], [0.97, 0], [0.97, 1.1], [0.72, 1.1], [0.72, 0.42], [0.25, 1.1], [0, 1.1]],
  [[0, 1.1], [0, 0.32], [0.1, 0.1], [0.3, 0], [0.65, 0], [0.85, 0.1], [0.95, 0.32], [0.95, 1.1], [0.69, 1.1], [0.69, 0.36], [0.6, 0.25], [0.35, 0.25], [0.26, 0.36], [0.26, 1.1]],
]
function flowerClock(model) {
  for (const { west, east } of beds) tag(drape(model, shade, offset(points([...east, ...west.toReversed()]), -0.9), lifted(terrain, 0.04), { cell: 1.5 }), { texels: 64, outside: west[0][0] < 0 })
  // In 2023 a garden of roses has taken its place, which zone Z01 lays. The parts stay
  // in the model, since the light belongs to them in this order.
  const first = model.children.length
  const [foot, head] = points([[-16.35, 81.75], [-21.15, 99.6]]), steps = 18, tread = foot.distanceTo(head) / steps, turn = THREE.MathUtils.radToDeg(head.clone().sub(foot).angle()) - 90
  for (let i = 0; i < steps; i++) {
    const { x, y } = foot.clone().lerp(head, (i + 0.5) / steps)
    box(model, brick, x, y, terrain(x, y) - 0.4, 1.5, tread + 0.02, 0.5, turn)
  }
  const board = place(model, new THREE.Group(), -22.3, 112.75, terrain(-22.3, 112.75), 14.7)
  box(board, concrete, 0, 0, -0.3, 4.5, 0.6, 0.52)
  letters.forEach((outline, i) => { mesh(board, new THREE.ExtrudeGeometry(new THREE.Shape(points(outline)), { depth: 0.24, bevelEnabled: false }).scale(1.28, 0.95, 1).translate(1.5 * i - 2.11, 0.22, -0.12), white) })
  for (const part of model.children.slice(first)) tag(part, { outside: true })
  const road = kerb.slice(bend, crown + 1)
  for (const [color, from, to] of alone ? [[pale, 0.17, 0.95], [brick, 0.95, 2.75]] : [[brick, 0.17, footway[1]]]) tag(drape(model, color, [...aside(road, -from), ...aside(road, -to).reverse()], lifted(terrain, 0.03), { cell: 1.5 }), { share: 0.3, outside: further })
}

function surroundings(model) {
  for (const { base, height, loop } of buildings) tag(slab(model, 0x57524e, loop, base - 3, height + 3), { texels: 40, outside: true })

  const low = lifted(terrain, -0.14), far = (color, loop, height, cell, texels, { hole, seam = 0.6, outside = true } = {}) => tag(drape(model, color, loop, height, { cell, hole, seam }), { texels, outside })
  const south = aside(kerb.slice(0, tip + 1), 7), north = aside(kerb.slice(bend), 9)
  far(road, [...kerb.slice(0, tip + 1), ...south.toReversed()], low, 4, 260)
  far(road, [...kerb.slice(tip, bend + 1), north[0], ...farKerb.toReversed(), south.at(-1)], low, 4, 300)
  far(road, [...kerb.slice(bend), ...north.toReversed()], low, 5, 90)
  // Lines on the eastern road.
  const middle = new THREE.SplineCurve(points([[56.2, -47], [51.2, -28.6], [46.6, -11.4], [38.6, 5.4], [29.4, 21], [22.6, 34.4], [18.4, 44.5]])).getPoints(60)
  far(amber, [...middle, ...aside(middle, 0.16).reverse()], lifted(low, 0.012), 4, 60, { seam: 0 })
  for (const [x, y, u, v, n] of [[45.6, -24.6, 54.6, -26.4, 9], [13.6, 48.6, 20.2, 46.6, 8]]) {
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, p = new THREE.Vector2(THREE.MathUtils.lerp(x, u, t), THREE.MathUtils.lerp(y, v, t)), a = new THREE.Vector2(u - x, v - y).normalize(), b = new THREE.Vector2(-a.y, a.x)
      far(white, [[-0.25, -2], [0.25, -2], [0.25, 2], [-0.25, 2]].map(([s, t]) => p.clone().addScaledVector(a, s).addScaledVector(b, t)), lifted(low, 0.012), 2, 6, { seam: 0 })
    }
  }
  // Their far kerbs.
  const verge = finer([...south, ...farKerb, ...north], 3).map(p => Object.assign(p, { level: terrain(p.x, p.y) }))
  tag(ribbon(model, granite, verge.toReversed(), 0.2, 0.4, 0.02), { texels: 40, outside: true })

  // The lawn below the museum, the slope of the flower clock and the rest.
  const meadow = [...farKerb.slice(2), ...points([[60, 84], [150, 60], [150, -62]])], clock = curb.slice(bend - 1, bend + 5)
  const slope = [...clock, ...points([[-19.5, 117.4]]), ...kerb.slice(bend + 1, bend + 4).reverse()]
  // Equal cells, so that the lawns meet without a step.
  const { clamp } = THREE.MathUtils, flush = lifted(terrain, -0.02)
  const fine = (x, y) => Math.min(clamp(0.25 * (Math.hypot(x, y) - 60), 3, 24), clamp(0.5 * Math.min(nearest(farKerb, x, y).gap, nearest(slope, x, y).gap), 1.5, 24))
  // Still in its winter colour in photo 02.
  far(straw, meadow, flush, fine, 240)
  far(lawn, slope, flush, fine, 120)
  // A thin edging holds the paving in the north and west.
  for (const line of [clock.slice(0, 5), curb.slice(-6)]) {
    const edge = finer(line, 0.8), levels = edge.map(p => Math.max(near(p.x, p.y), terrain(p.x, p.y)))
    edge.forEach((p, i) => { p.level = Math.max(...levels.slice(Math.max(0, i - 1), i + 2)) })
    tag(ribbon(model, stone, edge.toReversed(), 0.12, 0.4, 0.04), { share: 0.6, outside: true })
  }
  const site = [
    ...south, ...farKerb.slice(0, 3), ...points([[150, -62], [150, 60], [60, 84]]), farKerb.at(-1), ...north, ...kerb.slice(bend + 4).reverse(),
    ...points([[-19.5, 117.4]]), ...curb.slice(bend + 4), kerb[1], kerb[0],
  ]
  far(lawn, points([[-310, -310], [310, -310], [310, 310], [-310, 310]]), flush, fine, 200, { hole: site })
}

// `felled(x, y)`: see trees.js.
export function createModel(prepareLightmaps, felled) {
  const model = new THREE.Group()
  paving(model)
  basin(model)
  grassStand(model)
  kiosk(model)
  cladding(model, felled)
  if (alone) surroundings(model)
  flowerClock(model)
  if (!alone) createEntrance(model, { above, stone, granite, pale, brick, moss })
  const first = model.children.length
  createProps(model)
  for (const { position: { x, z }, userData } of model.children.slice(first)) userData.outside = !within(x, -z, 3)
  prepareLightmaps?.(model)
  const parts = outer(model)
  batch(model)
  model.children.forEach((mesh, i) => { mesh.userData.outside = parts[i] })
  return model
}

// Which vertices of the batches to come belong to things outside: runs of
// [first, count]. batch() lines up everything of one kind in this same order.
function outer(model) {
  const batches = new Map(), p = new THREE.Vector3()
  for (const child of model.children) child.traverse(({ isMesh, geometry, material }) => {
    if (!isMesh) return
    const { outside } = child.userData, { decal, local } = material.userData, key = decal || local ? material : material.name, { index, attributes: { position } } = geometry
    const count = (index ?? position).count, part = batches.get(key) ?? { total: 0, runs: [] }
    batches.set(key, part)
    if (outside === true) part.runs.push([part.total, count])
    // Kerbs and footways run on beyond the site.
    else if (outside) for (let i = 0; i < count; i += 3) {
      if ([i, i + 1, i + 2].some(j => { const { x, z } = p.fromBufferAttribute(position, index ? index.getX(j) : j); return outside(x, -z) })) part.runs.push([part.total + i, 3])
    }
    part.total += count
  })
  return [...batches.values()].map(part => part.runs)
}
// Takes away what the campus replaces. The light belongs to the vertices in
// their old order, so this comes after uv1 has been handed out.
export function trim({ geometry, userData: { outside } }) {
  if (!outside.length) return
  const attributes = Object.values(geometry.attributes), { count } = attributes[0], keep = new Uint8Array(count).fill(1)
  for (const [first, length] of outside) keep.fill(0, first, first + length)
  const kept = keep.reduce((sum, v) => sum + v, 0)
  for (const attribute of attributes) {
    const { array, itemSize: n } = attribute, rest = new array.constructor(kept * n)
    for (let i = 0, at = 0; i < count; i++) if (keep[i]) for (let k = 0; k < n; k++) rest[at++] = array[i * n + k]
    attribute.array = rest
    attribute.count = kept
  }
}
