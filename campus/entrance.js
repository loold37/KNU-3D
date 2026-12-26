// What stands along the eastern road of the plaza since the finished scene was made:
// the terrace of the entrance with its stairs, the paved corner at the tip and what
// belongs to them. All places are in plaza.js, all levels come from the ground.
import * as THREE from 'three'
import { aside, beam, box, drape, finer, lifted, mesh, place, ribbon, slab, woven } from '../geometry.js'
import { groundHeight, terraceLevel } from '../ground.js'
import { flights, kerb, nearest, points, terrace, tip } from '../layout.js'
import { board, bollards, bowls, corner, court, fences, frame, pillar, pits, planter, ramp, roundel } from './plaza.js'

const { degToRad, lerp, radToDeg } = THREE.MathUtils
const black = 0x1c1d1f, brown = 0x6b4025, scarlet = 0xc22a2e, teal = 0x1c8fa0, white = 0xd6d7d3, cream = 0xb9ab95, petals = [0xb8892a, 0x9c3a24]
const at = (x, y, h) => new THREE.Vector3(x, h, -y)
const between = ([p, q], [u, v], t) => [p.clone().lerp(u, t), q.clone().lerp(v, t)]

// Short posts of granite carry a handrail.
function handrail(model, stone, from, to, level) {
  const posts = Array.from({ length: 5 }, (_, i) => { const { x, y } = from.clone().lerp(to, i / 4); return at(x, y, level(x, y, i / 4)) })
  posts.forEach((p, i) => {
    box(model, stone, p.x, -p.z, p.y, 0.2, 0.2, 0.86)
    if (i) beam(model, stone, posts[i - 1].clone().setY(posts[i - 1].y + 0.68), p.clone().setY(p.y + 0.68), 0.06)
  })
}

// One slab for each step, and at the open sides a low wall that climbs with them.
function stairs(model, { foot, head, low, high, steps }, { granite, stone }, open) {
  for (let i = 0; i < steps; i++) {
    const [a, b] = between(foot, head, i / steps), [d, c] = between(foot, head, Math.min(1, (i + 1.1) / steps)), top = lerp(low, high, (i + 1) / steps)
    slab(model, granite, [a, b, c, d], low - 0.4, top - low + 0.4)
  }
  if (!open) return
  for (const k of [0, 1]) {
    const line = [foot[k], head[k]].map((p, i) => Object.assign(p.clone(), { level: (i ? high : low) + 0.16 }))
    ribbon(model, stone, k ? line : line.toReversed(), 0.24, 1.2)
    ribbon(model, stone, aside(k ? line.toReversed() : line, 0.24), 0.02, 1.2)
  }
  handrail(model, stone, foot[1], head[1], (x, y, t) => lerp(low, high, t) + 0.1)
}

// Black steel along the kerb: stout posts and four rails.
function fence(model, line) {
  const path = new THREE.Path(points(line)), count = Math.round(path.getLength() / 2.6)
  const posts = Array.from({ length: count + 1 }, (_, i) => aside([path.getPoint(i / count), path.getPoint(i / count).add(path.getTangent(i / count))], -0.45)[0]).map(p => at(p.x, p.y, groundHeight(p.x, p.y)))
  posts.forEach((p, i) => {
    box(model, black, p.x, -p.z, p.y - 0.1, 0.1, 0.1, 1.12)
    if (i) for (const h of [0.25, 0.48, 0.71, 0.96]) beam(model, black, posts[i - 1].clone().setY(posts[i - 1].y + h), p.clone().setY(p.y + h), h > 0.9 ? 0.03 : 0.015, 6)
  })
}

export function createEntrance(model, { above, stone, granite, pale, brick, moss }) {
  for (const loop of terrace) drape(model, pale, loop, lifted(woven(terraceLevel), 0.014))
  flights.forEach((flight, i) => stairs(model, flight, { granite, stone }, i > 0))
  const [x, y, turn] = frame, arch = place(model, new THREE.Group(), x, y, groundHeight(x, y), turn)
  for (const s of [-1, 1]) box(arch, scarlet, s * 1.05, 0, -0.1, 0.3, 0.36, 2.5)
  for (const h of [0, 2.1]) box(arch, scarlet, 0, 0, h, 1.8, 0.36, 0.3)
  box(model, brown, ...pillar, groundHeight(...pillar) - 0.1, 0.42, 0.3, 2.45)
  for (const p of bollards) {
    box(model, black, ...p, groundHeight(...p) - 0.1, 0.16, 0.16, 0.8)
    box(model, white, ...p, groundHeight(...p) + 0.7, 0.16, 0.16, 0.24)
  }

  ribbon(model, stone, points(planter).map(p => Object.assign(p, { level: above(p.x, p.y) + 0.4 })), 0.3, 0.6)
  drape(model, brick, [...points(corner), ...aside(kerb.slice(tip, tip + 9), -0.17).toReversed()], lifted(above, 0.013))
  for (const p of pits) {
    const { index } = nearest(kerb, ...p), along = radToDeg(kerb[index].clone().sub(kerb[index - 1]).angle()), pit = place(model, new THREE.Group(), p[0], p[1], above(...p), along)
    box(pit, moss, 0, 0, -0.1, 1.2, 1.2, 0.13)
    for (const s of [-1, 1]) {
      box(pit, stone, 0, s * 0.65, -0.1, 1.4, 0.1, 0.14)
      box(pit, stone, s * 0.65, 0, -0.1, 0.1, 1.2, 0.14)
    }
  }
  // The way down from the south-western footway, with a railing on its left, and the
  // brick between that road and the avenue of cherries.
  const [left, right, ...foot] = points(ramp), low = finer([right, foot[0]], 1)
  drape(model, pale, [left, right, ...foot], lifted(above, 0.02), { cell: 1 })
  handrail(model, stone, left, foot[1], (x, y) => above(x, y) - 0.1)
  ribbon(model, stone, low.map(p => Object.assign(p, { level: above(p.x, p.y) + 0.2 })), 0.3, 0.6)
  drape(model, brick, points(court), lifted(above, 0.013))
  const [u, v, r] = roundel, base = above(u, v)
  mesh(model, new THREE.CylinderGeometry(r, r, 0.3, 48), stone, u, v, base)
  mesh(model, new THREE.SphereGeometry(r - 0.12, 32, 8, 0, 2 * Math.PI, 0, Math.PI / 2).scale(1, 0.12, 1), moss, u, v, base + 0.14)
  const sheet = place(model, new THREE.Group(), board[0], board[1], above(board[0], board[1]), board[2])
  box(sheet, teal, 0, 0, -0.1, 0.62, 0.12, 1.75)
  box(sheet, white, 0, 0, 1.65, 0.62, 0.12, 0.2)

  // Bowls of flowers and the railing between the forecourt and the road.
  const bowl = new THREE.LatheGeometry([[0.28, 0], [0.3, 0.06], [0.58, 0.3], [0.74, 0.62], [0.68, 0.62], [0.6, 0.55]].map(([a, h]) => new THREE.Vector2(a, h)), 24)
  bowls.forEach(([x, y], i) => {
    mesh(model, bowl, cream, x, y, groundHeight(x, y))
    mesh(model, new THREE.SphereGeometry(0.68, 16, 6, 0, 2 * Math.PI, 0, Math.PI / 2).scale(1, 0.35, 1), petals[i % 2], x, y, groundHeight(x, y) + 0.56)
  })
  for (const line of fences) fence(model, line)
}
