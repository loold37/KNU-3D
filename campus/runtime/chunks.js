// Cuts the mesh of a zone into pieces that are small enough to be sent to the
// graphics card in one frame and to be left out when they are not in view.
// `trees`: how high above the foot of a tower its glass mirrors them.
const most = 40000, few = 5000, wide = 70, trees = 20

// near: see format.js. → [{ name, position, normal, color, uv, uv1, index,
// sphere: [x, y, z, radius], facade?, first? }]
export function cutUp({ parts, index, ...columns }) {
  const { position } = columns, seen = new Int32Array(position.length / 3), pieces = []
  let stamp = 0
  let lofty = false
  const piece = (name, triangles, first, vertices) => {
    // Vertices are renumbered in the order of their first use; those of signs
    // keep their order, because each sign is known by the place of its own.
    const order = [], base = stamp, list = new Uint32Array(3 * triangles.length)
    if (vertices) for (let i = 0; i < vertices; i++) seen[first + i] = base + order.push(first + i)
    triangles.forEach((t, k) => {
      for (let c = 0; c < 3; c++) {
        const v = index[3 * t + c]
        if (seen[v] <= base) seen[v] = base + order.push(v)
        list[3 * k + c] = seen[v] - base - 1
      }
    })
    stamp += order.length
    const result = { name, index: order.length < 65536 ? Uint16Array.from(list) : list }
    for (const [key, data] of Object.entries(columns)) {
      const n = data.length / seen.length, own = result[key] = new data.constructor(order.length * n)
      order.forEach((from, to) => { for (let k = 0; k < n; k++) own[to * n + k] = data[from * n + k] })
    }
    const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity], { position: p } = result
    for (let i = 0; i < p.length; i++) { const k = i % 3; if (p[i] < low[k]) low[k] = p[i]; if (p[i] > high[k]) high[k] = p[i] }
    const middle = low.map((v, k) => (v + high[k]) / 2)
    result.sphere = [...middle, Math.hypot(...low.map((v, k) => high[k] - middle[k]))]
    if (vertices) result.first = first
    if (name === 'glass') result.facade = facade(result)
    if (lofty && result.facade) result.facade.lofty = true
    pieces.push(result)
  }
  const middle = (t, axis) => position[3 * index[3 * t] + axis] + position[3 * index[3 * t + 1] + axis] + position[3 * index[3 * t + 2] + axis]
  // Halve along the longer side until a piece is small and compact.
  const divide = (name, triangles, depth = 0) => {
    let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity]
    for (const t of triangles) {
      const x = middle(t, 0) / 3, z = middle(t, 2) / 3
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (z < z0) z0 = z
      if (z > z1) z1 = z
    }
    if (depth > 12 || triangles.length <= few || (triangles.length <= most && Math.max(x1 - x0, z1 - z0) < wide)) return piece(name, triangles)
    const axis = x1 - x0 > z1 - z0 ? 0 : 2, half = 1.5 * (axis ? z0 + z1 : x0 + x1), below = triangles.filter(t => middle(t, axis) < half)
    if (!below.length || below.length === triangles.length) return piece(name, triangles)
    divide(name, below, depth + 1)
    divide(name, triangles.filter(t => middle(t, axis) >= half), depth + 1)
  }
  const bySide = triangles => {
    const { color } = columns, groups = [[], [], [], [], []]
    for (const t of triangles) {
      const [a, b, c] = [index[3 * t], index[3 * t + 1], index[3 * t + 2]]
      if (!color || color[4 * a] || color[4 * a + 2] || !color[4 * a + 1]) { groups[4].push(t); continue }
      const [ux, uy, uz, vx, vy, vz] = [b, c].flatMap(j => [0, 1, 2].map(k => position[3 * j + k] - position[3 * a + k])), east = uy * vz - uz * vy, south = ux * vy - uy * vx
      groups[Math.abs(east) > Math.abs(south) ? (east > 0 ? 0 : 1) : south > 0 ? 2 : 3].push(t)
    }
    return groups.map(group => Uint32Array.from(group))
  }
  for (const { name, start, count, first, vertices } of parts) {
    if (!count) continue
    const triangles = Uint32Array.from({ length: count / 3 }, (_, i) => start / 3 + i)
    if (name === 'sign') piece(name, triangles, first, vertices)
    else if (name !== 'glass') divide(name, triangles)
    // Coated glass is a mirror: each side of a tower needs a picture of its own, and
    // what stands above the trees one from up there.
    else for (const [i, group] of bySide(triangles).entries()) {
      if (!group.length) continue
      const levels = group.map(t => middle(t, 1) / 3), foot = levels.reduce((a, b) => Math.min(a, b), Infinity), top = levels.reduce((a, b) => Math.max(a, b), -Infinity), tower = i < 4 && top - foot > 30
      for (const above of tower ? [false, true] : [false]) {
        lofty = above
        divide(name, tower ? group.filter((_, k) => levels[k] > foot + trees === above) : group)
      }
      lofty = false
    }
  }
  return pieces
}

// The side of a group of windows that shows the most glass, for a picture of
// what it mirrors: { x, y, z, nx, nz, area, front }. `front`: how far its foremost pane
// stands before the middle of them all.
function facade({ position: p, index }) {
  const sides = Array.from({ length: 16 }, () => ({ x: 0, y: 0, z: 0, nx: 0, nz: 0, area: 0, corners: [] }))
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [3 * index[i], 3 * index[i + 1], 3 * index[i + 2]], u = [0, 1, 2].map(k => p[b + k] - p[a + k]), v = [0, 1, 2].map(k => p[c + k] - p[a + k])
    const nx = (u[1] * v[2] - u[2] * v[1]) / 2, nz = (u[0] * v[1] - u[1] * v[0]) / 2, area = Math.hypot(nx, nz)
    if (!area) continue
    const side = sides[Math.floor((Math.atan2(nz, nx) / (2 * Math.PI) + 1) * 16) % 16]
    for (const [k, key] of ['x', 'y', 'z'].entries()) side[key] += area * (p[a + k] + p[b + k] + p[c + k]) / 3
    side.nx += nx
    side.nz += nz
    side.area += area
    side.corners.push(a, b, c)
  }
  const best = sides.reduce((a, b) => (b.area > a.area ? b : a)), { area } = best, turn = Math.hypot(best.nx, best.nz) || 1
  if (!area) return null
  const [x, y, z, nx, nz] = [best.x / area, best.y / area, best.z / area, best.nx / turn, best.nz / turn]
  return { x, y, z, nx, nz, area, front: best.corners.reduce((most, a) => Math.max(most, (p[a] - x) * nx + (p[a + 2] - z) * nz), 0) }
}
