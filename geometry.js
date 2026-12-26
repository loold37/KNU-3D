import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const materials = new Map()
function material(color) {
  if (color.isMaterial) return color
  if (!materials.has(color)) materials.set(color, new THREE.MeshLambertMaterial({ color }))
  return materials.get(color)
}

// Model coordinates are (east, north, elevation) throughout, including groups.
export function place(parent, object, x, y, h, degrees = 0) {
  object.position.set(x, h, -y)
  object.rotation.y = THREE.MathUtils.degToRad(degrees)
  parent.add(object)
  return object
}

export function mesh(parent, geometry, color, x = 0, y = 0, h = 0, degrees = 0) {
  return place(parent, new THREE.Mesh(geometry, material(color)), x, y, h, degrees)
}

export function box(parent, color, x, y, base, width, depth, height, degrees) {
  return mesh(parent, new THREE.BoxGeometry(width, height, depth), color, x, y, base + height / 2, degrees)
}

export function slab(parent, color, loop, base, height = 0, hole) {
  const shape = new THREE.Shape(loop)
  if (hole) shape.holes.push(new THREE.Path(hole))
  const geometry = height
    ? new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false })
    : new THREE.ShapeGeometry(shape)
  return mesh(parent, geometry.rotateX(-Math.PI / 2), color, 0, 0, base)
}

// Miter adjacent counterclockwise edges so the coping has no open seams.
export function offset(loop, distance) {
  const outward = loop.map((p, i) => {
    const edge = loop[(i + 1) % loop.length].clone().sub(p).normalize()
    return new THREE.Vector2(edge.y, -edge.x)
  })
  return loop.map((p, i) => {
    const normal = outward[i].clone().add(outward.at(i - 1))
    return p.clone().addScaledVector(normal, distance / normal.dot(outward[i]))
  })
}

// A line parallel to an open one, to its right.
export function aside(line, distance) {
  const right = line.slice(1).map((p, i) => new THREE.Vector2(p.y - line[i].y, line[i].x - p.x).normalize())
  return line.map((p, i) => {
    const before = right[Math.max(0, i - 1)], after = right[Math.min(i, right.length - 1)], normal = before.clone().add(after)
    return Object.assign(p.clone().addScaledVector(normal, distance / normal.dot(after)), { level: p.level })
  })
}

// The same line with its points at most `size` metres apart.
export const finer = (line, size) => line.flatMap((p, i) => {
  const next = line[i + 1] ?? p, parts = Math.max(1, Math.ceil(p.distanceTo(next) / size))
  return Array.from({ length: parts }, (_, k) => p.clone().lerp(next, k / parts))
})

function surface(parent, color, vertices, faces) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices.flat(), 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(vertices.length * 2), 2))
  geometry.setIndex(faces.flat())
  geometry.computeVertexNormals()
  return mesh(parent, geometry, color)
}

// Heights that run straight between the points of one grid of triangles, except
// across drops. Everything draped over such a ground lies exactly parallel to
// it, so that thin layers never sink into each other where the ground bends.
export function woven(height, size = 0.8) {
  const knots = new Map()
  const knot = (i, j) => {
    const key = i * 1e5 + j
    if (!knots.has(key)) knots.set(key, height(i * size, j * size))
    return knots.get(key)
  }
  return Object.assign((x, y) => {
    const i = Math.floor(x / size), j = Math.floor(y / size), s = x / size - i, t = y / size - j, exact = height(x, y)
    const straight = s + t < 1 ? knot(i, j) * (1 - s - t) + knot(i + 1, j) * s + knot(i, j + 1) * t
      : knot(i + 1, j + 1) * (s + t - 1) + knot(i, j + 1) * (1 - s) + knot(i + 1, j) * (1 - t)
    return Math.abs(straight - exact) > 0.15 ? exact : straight
  }, { size })
}
export const lifted = (height, lift) => Object.assign((x, y) => height(x, y) + lift, { size: height.size })

// Cut convex polygons along the lines where `along` is a multiple of `size`.
function cut(polygons, along, size) {
  return polygons.flatMap(polygon => {
    const values = polygon.map(along), last = Math.max(...values), pieces = []
    let rest = polygon
    for (let k = Math.floor(Math.min(...values) / size + 1e-6) + 1; k * size < last - 1e-6; k++) {
      const below = [], above = []
      rest.forEach((p, i) => {
        const q = rest[(i + 1) % rest.length], a = along(p) - k * size, b = along(q) - k * size
        if (a < 1e-6) below.push(p)
        if (a > -1e-6) above.push(p)
        if (Math.min(a, b) >= -1e-6 || Math.max(a, b) <= 1e-6) return
        const m = p.clone().lerp(q, a / (a - b))
        below.push(m)
        above.push(m)
      })
      if (below.length > 2) pieces.push(below)
      rest = above
    }
    return rest.length > 2 ? [...pieces, rest] : pieces
  })
}
function weave(parent, color, contour, holes, height) {
  const corners = [...contour, ...holes.flat()], vertices = [], known = new Map(), faces = []
  let pieces = THREE.ShapeUtils.triangulateShape(contour, holes).map(face => face.map(i => corners[i]))
  for (const along of [p => p.x, p => p.y, p => p.x + p.y]) pieces = cut(pieces, along, height.size)
  for (const piece of pieces) {
    if (Math.abs(THREE.ShapeUtils.area(piece)) < 1e-6) continue
    const at = piece.map(p => {
      const key = `${Math.round(p.x * 1e4)},${Math.round(p.y * 1e4)}`
      if (!known.has(key)) known.set(key, vertices.push([p.x, height(p.x, p.y), -p.y]) - 1)
      return known.get(key)
    })
    for (let i = 2; i < at.length; i++) if (at[i - 1] !== at[i] && at[i] !== at[0] && at[0] !== at[i - 1]) faces.push([at[0], at[i - 1], at[i]])
  }
  return surface(parent, color, vertices, faces)
}

// Turn the border of a ground down by `depth` metres, and inwards, behind the
// face of a kerb. Where its triangles do not match those of the neighbour, no
// sky shows through the seam.
function hem(vertices, faces, depth) {
  const border = new Map()
  for (const face of faces) face.forEach((i, k) => {
    const j = face[(k + 1) % 3]
    if (!border.delete(`${j},${i}`)) border.set(`${i},${j}`, [vertices[i], vertices[j]])
  })
  for (const [a, b] of border.values()) {
    const inwards = 0.3 * depth / Math.hypot(b[0] - a[0], b[2] - a[2]), x = (b[2] - a[2]) * inwards, z = (a[0] - b[0]) * inwards
    const at = vertices.push(a, [a[0] + x, a[1] - depth, a[2] + z], [b[0] + x, b[1] - depth, b[2] + z], b) - 4
    faces.push([at, at + 1, at + 2], [at, at + 2, at + 3])
  }
}

// Spread a polygon over the ground: along the grid of a woven one, otherwise in
// triangles with edges up to `cell` metres. Splitting depends on the edge
// alone, so adjoining polygons with equal cells share vertices.
export function drape(parent, color, loop, height, { hole, cell = 1.7, seam = 0 } = {}) {
  const { ShapeUtils } = THREE, contour = [...loop], holes = hole ? [[...hole]] : []
  if (ShapeUtils.isClockWise(contour)) contour.reverse()
  if (hole && !ShapeUtils.isClockWise(holes[0])) holes[0].reverse()
  if (height.size) return weave(parent, color, contour, holes, height)
  const vertices = [...contour, ...holes.flat()], middle = new Map()
  const split = (i, j) => {
    const a = vertices[i], b = vertices[j], limit = typeof cell === 'number' ? cell : cell((a.x + b.x) / 2, (a.y + b.y) / 2)
    if (a.distanceTo(b) <= limit) return -1
    const key = Math.min(i, j) * 1e7 + Math.max(i, j)
    if (!middle.has(key)) middle.set(key, vertices.push(new THREE.Vector2(a.x + b.x, a.y + b.y).divideScalar(2)) - 1)
    return middle.get(key)
  }
  let faces = ShapeUtils.triangulateShape(contour, holes)
  for (let before = 0; before !== faces.length;) {
    before = faces.length
    faces = faces.flatMap(face => {
      const [a, b, c] = face, m = [split(a, b), split(b, c), split(c, a)], cuts = m.filter(i => i >= 0).length
      if (!cuts) return [face]
      if (cuts === 3) return [[a, m[0], m[2]], [m[0], b, m[1]], [m[2], m[1], c], m]
      // Turn the triangle until its cuts come first.
      const t = [...face]
      while (m[0] < 0 || (cuts === 2 && m[1] < 0)) {
        m.push(m.shift())
        t.push(t.shift())
      }
      return cuts === 1 ? [[t[0], m[0], t[2]], [m[0], t[1], t[2]]] : [[m[0], t[1], m[1]], [t[0], m[0], m[1]], [t[0], m[1], t[2]]]
    })
  }
  const corners = vertices.map(p => [p.x, height(p.x, p.y), -p.y])
  if (seam) hem(corners, faces, seam)
  return surface(parent, color, corners, faces)
}

// A kerb or hedge along an open line whose points know their level: its top,
// `width` metres to the left of the line, and the face on the right. For the
// bake its uv unroll both: metres along the line and from the edge between them.
export function ribbon(parent, color, line, width, depth, lift = 0) {
  const inner = aside(line, -width), vertices = [], faces = [], unrolled = []
  let along = 0
  for (let i = 1; i < line.length; i++) {
    const [a, b, c, d] = [line[i - 1], line[i], inner[i], inner[i - 1]], next = along + a.distanceTo(b)
    unrolled.push(along, 0, next, 0, next, width, along, width, along, -depth, next, -depth, next, 0, along, 0)
    along = next
    for (const quad of [[a, b, c, d].map(p => [p.x, p.level + lift, -p.y]), [[a, -depth], [b, -depth], [b, 0], [a, 0]].map(([p, h]) => [p.x, p.level + lift + h, -p.y])]) {
      const at = vertices.push(...quad) - 4
      faces.push([at, at + 1, at + 2], [at, at + 2, at + 3])
    }
  }
  const strip = surface(parent, color, vertices, faces)
  strip.geometry.attributes.uv.array.set(unrolled)
  strip.userData.strip = true
  return strip
}

// Corrugated steel along local x, facing the front (-y) of its parent.
export function corrugated(parent, color, from, to, low, high, y) {
  const pitch = 0.278, folds = [[0, 0], [0.07, 0], [0.139, 0.036], [0.209, 0.036], [pitch, 0]], vertices = [], faces = []
  const depth = x => {
    const u = THREE.MathUtils.euclideanModulo(x, pitch), k = Math.max(1, folds.findIndex(([at]) => at >= u)), [a, b] = [folds[k - 1], folds[k]]
    return y + a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0])
  }
  const line = [from]
  for (let k = Math.floor(from / pitch); k * pitch < to; k++) for (const [x] of folds.slice(0, 4)) if (k * pitch + x > from + 0.001 && k * pitch + x < to - 0.001) line.push(k * pitch + x)
  line.push(to)
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], [p, q] = [-depth(a + 1e-6), -depth(b - 1e-6)]
    const at = vertices.push([a, low, p], [b, low, q], [b, high, q], [a, high, p]) - 4
    faces.push([at, at + 1, at + 2], [at, at + 2, at + 3])
  }
  surface(parent, color, vertices, faces).userData.folded = true
}

export function beam(parent, color, from, to, radius, sides = 12) {
  const delta = to.clone().sub(from)
  const rod = mesh(parent, new THREE.CylinderGeometry(radius, radius, delta.length(), sides), color)
  rod.position.lerpVectors(from, to, 0.5)
  rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize())
}

// Freeze the static model into one draw call per kind of surface. Colours move
// to the vertices, so that all parts with the same scan share a material; only
// signs and things that mirror a place of their own (`local`) keep theirs.
export function batch(model) {
  model.updateMatrixWorld(true)
  const batches = new Map()
  model.traverse(object => {
    if (!object.isMesh) return
    const { material } = object, { decal, local } = material.userData, key = decal || local ? material : material.name
    const geometry = (object.geometry.index ? object.geometry.toNonIndexed() : object.geometry).applyMatrix4(object.matrixWorld)
    const color = new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count * 3), 3)
    for (let i = 0; i < color.count; i++) material.color.toArray(color.array, 3 * i)
    geometry.setAttribute('color', color)
    if (!batches.has(key)) batches.set(key, [])
    batches.get(key).push(geometry)
  })
  model.clear()
  for (const [key, geometries] of batches) {
    const shared = key.isMaterial ? key : key ? new THREE.MeshStandardMaterial({ name: key, vertexColors: true }) : new THREE.MeshLambertMaterial({ vertexColors: true })
    const part = mesh(model, mergeGeometries(geometries), shared)
    part.castShadow = !shared.userData.decal
    part.receiveShadow = true
  }
}

// Let triangles share equal vertices: a third of the work for the GPU.
export function weld(geometry) {
  const attributes = Object.values(geometry.attributes), { count } = attributes[0]
  const words = attributes.map(({ array }) => new Uint32Array(array.buffer, array.byteOffset, array.byteLength / 4))
  const mask = 2 ** Math.ceil(Math.log2(2 * count)) - 1, table = new Int32Array(mask + 1).fill(-1)
  const index = new Uint32Array(count), kept = []
  const same = (a, b) => words.every(w => {
    const n = w.length / count
    for (let k = 0; k < n; k++) if (w[a * n + k] !== w[b * n + k]) return false
    return true
  })
  for (let i = 0; i < count; i++) {
    let hash = 0
    for (const w of words) for (let n = w.length / count, k = 0; k < n; k++) {
      hash = Math.imul(hash ^ w[i * n + k], 0x9e3779b1)
      hash ^= hash >>> 15
    }
    let slot = hash & mask
    while (table[slot] >= 0 && !same(kept[table[slot]], i)) slot = (slot + 1) & mask
    if (table[slot] < 0) table[slot] = kept.push(i) - 1
    index[i] = table[slot]
  }
  for (const a of attributes) {
    const n = a.itemSize, array = new a.array.constructor(kept.length * n)
    kept.forEach((from, to) => { for (let k = 0; k < n; k++) array[to * n + k] = a.array[from * n + k] })
    a.array = array
    a.count = kept.length
  }
  geometry.setIndex(new THREE.BufferAttribute(index, 1))
}
