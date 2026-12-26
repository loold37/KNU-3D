// Layout of public/zones/<id>/*, shared by the bake and the app. Runs in Node,
// on a page and in a worker: `await pack(kind, data)` and `await unpack(kind,
// buffer)`, where kind is the name of the file without its ending.
//
// near   what stands and lies in a zone, seen from close by
//   position  Float32 ×3  metres in Three.js axes (east, up, south), whole 1/1024 m
//   normal    Int8 ×4     normalized; the fourth is 0
//   color     Uint16 ×4   normalized, linear; the fourth is 1
//   uv        Float32 ×2  metres, turned as unfold() of kit/finishes.js turns them:
//             divide by the tile size of the part's surface; 0 to 1 across a sign
//   uv1       Uint16 ×2   normalized, place in the three lightmaps
//   index     Uint32
//   parts     [{ name, start, count, first, vertices, box }] one per material name:
//             a run of `index`, a run of vertices that no other part uses, and
//             the box [low x y z, high x y z]
// far    the same zone from a distance, its light already in the colours
//   position, normal, index, parts as above
//   color     Float32 ×3  light that leaves the surface, linear, may exceed 1
//   bounce    Uint8 ×1    normalized, the share of indirect light in it; zones
//             of an earlier bake have none
// walk   { x0, y0, step, nx, ny, kinds, height: Int16, kind: Uint8 }
//   The knot (i, j) lies at x0 + i·step east, y0 + j·step north, at place
//   j·nx + i. Heights in cm; `nowhere` where the zone has no ground. `kind`
//   counts in `kinds`, the names that underfoot() returns.
// walls  Float32 ×5: ax, ay, bx, by, clearance
// trees  { counts: Uint32, light: Uint8 ×8 }
//   Light at the branch nodes, as in /lightmaps/trees.bin, of those trees of
//   zone.json that have light of their own: `counts` nodes for each, in order.
// zone   { version, id, name, light: 'final' | 'preview' | 'unlit', stamp, box, atlas: [width, height],
//          maps: { direct, skylight, indirect },
//          trees: [[species, x, y, turn, scale, own, base]], signs: [{ sign, first, vertices }], views, spawn, ponds: [{ id, loop, level }] }
//   `stamp` changes with every bake: append it to the addresses of the other
//   files. `maps` names the lightmaps, of which the last two
//   have half the size of the atlas and the same places. `own` is the tree's place in trees.bin, or -1 if it has no light of
//   its own; `base` the level it stands on, null for that of the ground. Zones
//   in the background have no near.bin and no lightmaps. A sign is the `userData.sign` it was made with and its vertices in
//   near.bin, where the part `sign` holds all of them.
// public/zones/index.json lists the zones: { version, zones: [{ id, name, light, stamp, box, polygon, background }] }
export const version = 1
export const nowhere = -32768
const grain = 1024, weft = 512, glow = 4

// Numbers that hardly differ from the one before become small, and those of
// equal weight lie together: both help deflate more than anything it can find.
const zigzag = v => (v << 1) ^ (v >> 31), unzigzag = v => (v >>> 1) ^ -(v & 1)
function planes(values, size, bytes) {
  const count = values.length / size, out = new Uint8Array(values.length * bytes)
  for (let k = 0, at = 0; k < size; k++) {
    let last = 0
    for (let i = 0; i < count; i++, at++) {
      const v = values[i * size + k], d = zigzag(v - last)
      last = v
      for (let b = 0; b < bytes; b++) out[b * values.length + at] = d >>> 8 * b
    }
  }
  return out
}
function unplanes(data, size, bytes, Type = Int32Array) {
  const length = data.length / bytes, count = length / size, out = new Type(length)
  for (let k = 0, at = 0; k < size; k++) {
    let last = 0
    for (let i = 0; i < count; i++, at++) {
      let d = 0
      for (let b = 0; b < bytes; b++) d |= data[b * length + at] << 8 * b
      out[i * size + k] = last += unzigzag(d)
    }
  }
  return out
}

// Eight bytes for each node: the same one of all nodes together, as steps that
// wrap around. Files of earlier bakes hold `light` as it is.
function abreast(light) {
  const n = light.length / 8, out = new Uint8Array(light.length)
  for (let i = 0; i < light.length; i++) out[(i & 7) * n + (i >> 3)] = light[i] - (i < 8 ? 0 : light[i - 8])
  return out
}
function inTurn(steps) {
  const n = steps.length / 8, light = new Uint8Array(steps.length)
  for (let i = 0; i < light.length; i++) light[i] = steps[(i & 7) * n + (i >> 3)] + (i < 8 ? 0 : light[i - 8])
  return light
}

const through = async (data, stream) => new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer()
// A line of JSON names the sections that follow it; all of it is deflated.
async function seal(kind, meta, sections) {
  const names = Object.keys(sections), head = JSON.stringify({ kind, version, ...meta, sections: names.map(name => [name, sections[name].byteLength]) })
  const bytes = names.map(name => new Uint8Array(sections[name].buffer, sections[name].byteOffset, sections[name].byteLength))
  return new Uint8Array(await through(new Blob([`${head}\n`, ...bytes]), new CompressionStream('deflate')))
}
async function open(kind, buffer) {
  const data = new Uint8Array(await through(buffer, new DecompressionStream('deflate'))), end = data.indexOf(10)
  const { sections, ...meta } = JSON.parse(new TextDecoder().decode(data.subarray(0, end)))
  if (meta.kind !== kind || meta.version !== version) throw new Error(`구역 자료 불일치(${kind}): node bake/zone.js`)
  let at = end + 1
  // Copies, because typed arrays must start at a multiple of their size.
  const parts = Object.fromEntries(sections.map(([name, size]) => [name, data.slice(at, at += size)]))
  return { meta, parts }
}

export const toBytes = v => Math.round(255 * Math.min(1, v <= 0.0031308 ? 12.92 * Math.max(0, v) : 1.055 * v ** (1 / 2.4) - 0.055))
const linear = Uint16Array.from({ length: 256 }, (_, i) => Math.round(65535 * (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4)))

// Triangles that share no vertices, sorted by part, become welded ones. What is
// equal after rounding is equal; parts and signs keep vertices of their own.
function weld(columns, count, parts) {
  const mask = 2 ** Math.ceil(Math.log2(2 * count + 2)) - 1, table = new Int32Array(mask + 1).fill(-1), index = new Uint32Array(count), kept = []
  const ranges = []
  for (const part of parts) {
    const first = kept.length
    for (let i = part.start; i < part.start + part.count; i++) {
      let hash = 0
      for (const { data, size } of columns) for (let k = 0; k < size; k++) {
        hash = Math.imul(hash ^ data[i * size + k], 0x9e3779b1)
        hash ^= hash >>> 15
      }
      let slot = hash & mask, found = -1
      for (; table[slot] >= 0; slot = (slot + 1) & mask) {
        const j = kept[table[slot]]
        if (table[slot] >= first && columns.every(({ data, size }) => { for (let k = 0; k < size; k++) if (data[i * size + k] !== data[j * size + k]) return false; return true })) { found = table[slot]; break }
      }
      if (found < 0) found = table[slot] = kept.push(i) - 1
      index[i] = found
    }
    ranges.push({ first, vertices: kept.length - first })
  }
  for (const column of columns) {
    const { data, size } = column
    column.data = new Int32Array(kept.length * size)
    kept.forEach((from, to) => { for (let k = 0; k < size; k++) column.data[to * size + k] = data[from * size + k] })
  }
  return { index, ranges }
}
// A triangle mostly uses new vertices or recent ones: count back from the next.
function countBack(index) {
  let next = 0
  return Uint32Array.from(index, i => { const back = next - i; if (i === next) next++; return back })
}
function countForth(back) {
  let next = 0
  return Uint32Array.from(back, b => { const i = next - b; if (!b) next++; return i })
}
function bytesOf(values) {
  let most = 0
  for (const v of values) most = Math.max(most, Math.abs(v))
  return most < 64 ? 1 : most < 16384 ? 2 : most < 4194304 ? 3 : 4
}

// data: { position, normal, color, [uv, uv1], parts: [{ name, start, count }] },
// plain arrays of three vertices per triangle; colours linear, uv1 from 0 to 1.
async function packMesh(kind, { position, normal, color, bounce, uv, uv1, parts }) {
  const count = position.length / 3, low = [Infinity, Infinity, Infinity]
  for (let i = 0; i < position.length; i++) low[i % 3] = Math.min(low[i % 3], position[i])
  const base = low.map(v => (Number.isFinite(v) ? Math.floor(v) : 0)), round = (array, size, by) => ({ data: Int32Array.from(array, by), size })
  const columns = {
    position: round(position, 3, (v, i) => Math.round((v - base[i % 3]) * grain)),
    normal: round(normal, 3, v => Math.round(127 * Math.max(-1, Math.min(1, v)))),
    color: round(color, 3, kind === 'far' ? v => Math.round(255 * Math.sqrt(Math.min(1, Math.max(0, v) / glow))) : toBytes),
  }
  if (bounce) columns.bounce = round(bounce, 1, v => Math.round(255 * v))
  if (kind === 'near') {
    columns.uv = round(uv, 2, v => Math.round(v * weft))
    columns.uv1 = round(uv1, 2, v => Math.round(65535 * v))
  }
  for (const { data } of Object.values(columns)) if (data.length % count || count % 3) throw new Error('Incomplete triangles')
  const { index, ranges } = weld(Object.values(columns), count, parts), sections = {}, sizes = {}
  for (const [name, { data, size }] of Object.entries(columns)) {
    sizes[name] = bytesOf(data)
    sections[name] = planes(data, size, sizes[name])
  }
  const back = countBack(index)
  sizes.index = bytesOf(back)
  // The way back is never negative, so it needs no sign and no difference.
  sections.index = new Uint8Array(back.length * sizes.index)
  for (let b = 0; b < sizes.index; b++) for (let i = 0; i < back.length; i++) sections.index[b * back.length + i] = back[i] >>> 8 * b
  return seal(kind, {
    base, sizes,
    parts: parts.map((part, i) => {
      const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
      for (let j = 3 * part.start; j < 3 * (part.start + part.count); j++) {
        box[j % 3] = Math.min(box[j % 3], position[j])
        box[3 + j % 3] = Math.max(box[3 + j % 3], position[j])
      }
      return { ...part, ...ranges[i], box: box.map((v, k) => (k < 3 ? Math.floor(v * 1000) : Math.ceil(v * 1000)) / 1000) }
    }),
  }, sections)
}
async function unpackMesh(kind, buffer) {
  const { meta: { base, sizes, parts }, parts: data } = await open(kind, buffer)
  const whole = (name, size, Type) => unplanes(data[name], size, sizes[name], Type)
  const spots = whole('position', 3), bent = whole('normal', 3), paint = whole('color', 3), vertices = spots.length / 3
  const position = new Float32Array(spots.length), normal = new Int8Array(4 * vertices)
  const color = kind === 'far' ? new Float32Array(3 * vertices) : new Uint16Array(4 * vertices).fill(65535)
  for (let i = 0; i < vertices; i++) for (let k = 0; k < 3; k++) {
    position[3 * i + k] = base[k] + spots[3 * i + k] / grain
    normal[4 * i + k] = bent[3 * i + k]
    if (kind === 'far') color[3 * i + k] = glow * (paint[3 * i + k] / 255) ** 2
    else color[4 * i + k] = linear[paint[3 * i + k]]
  }
  const n = data.index.length / sizes.index, back = new Uint32Array(n)
  for (let b = 0; b < sizes.index; b++) for (let i = 0; i < n; i++) back[i] |= data.index[b * n + i] << 8 * b
  const mesh = { position, normal, color, index: countForth(back), parts }
  if (data.bounce) mesh.bounce = whole('bounce', 1, Uint8Array)
  if (kind === 'near') {
    mesh.uv = Float32Array.from(whole('uv', 2), v => v / weft)
    mesh.uv1 = Uint16Array.from(whole('uv1', 2))
  }
  return mesh
}

export async function pack(kind, data) {
  if (kind === 'near' || kind === 'far') return packMesh(kind, data)
  if (kind === 'walk') {
    const { height, kind: kinds, ...meta } = data, steps = new Int32Array(height.length)
    // Take the row below as the forecast; along a row the rest hardly changes.
    for (let i = 0; i < steps.length; i++) steps[i] = height[i] - (i < meta.nx ? 0 : height[i - meta.nx])
    return seal(kind, meta, { height: planes(steps, 1, 3), floor: kinds })
  }
  if (kind === 'walls') return seal(kind, {}, { walls: new Float32Array(data) })
  if (kind === 'trees') return seal(kind, {}, { counts: Uint32Array.from(data.counts), steps: abreast(data.light) })
  if (kind === 'zone') return new TextEncoder().encode(JSON.stringify(data))
  throw new Error(`Unknown file: ${kind}`)
}

export async function unpack(kind, buffer) {
  if (kind === 'near' || kind === 'far') return unpackMesh(kind, buffer)
  if (kind === 'zone') return JSON.parse(new TextDecoder().decode(buffer))
  const { meta: { kind: _, version: __, ...meta }, parts } = await open(kind, buffer)
  if (kind === 'walls') return new Float32Array(parts.walls.buffer)
  if (kind === 'trees') return { counts: new Uint32Array(parts.counts.buffer), light: parts.light ?? inTurn(parts.steps) }
  if (kind !== 'walk') throw new Error(`Unknown file: ${kind}`)
  const steps = unplanes(parts.height, 1, 3), height = new Int16Array(steps.length)
  for (let i = 0; i < height.length; i++) height[i] = steps[i] + (i < meta.nx ? 0 : height[i - meta.nx])
  return { ...meta, height, kind: parts.floor }
}
