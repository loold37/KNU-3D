// The bare ground of the campus, and where the finished plaza lies in it. Small
// and free of tools, so that the page can load it without the rest.
import { MathUtils, Vector2 } from 'three'
import { aside, finer } from '../../geometry.js'
import { groundHeight, terrain as legacy } from '../../ground.js'
import { ascent, bend, beside, crown, curb, entry, farKerb, inside, kerb, nearest, parting, points, tip, yardLevel } from '../../layout.js'
import { footway, widths } from '../plaza.js'
import relief from '../../ref/height.json' with { type: 'json' }
import { createLand } from './land.js'

const { clamp, lerp, smoothstep } = MathUtils

// The plaza keeps everything inside its kerbs and edgings. New ground begins
// exactly at this line: at the face of the kerb along the roads.
export const plazaHole = curb

// The roads around the plaza between their two kerbs. Here they rule, and the lines
// of the survey end.
const south = kerb.slice(entry, tip + 1), turn = aside(south, widths.south), upper = kerb.slice(bend, crown + 3)
export const plazaRoads = [
  [...south, ...turn.toReversed()],
  [...kerb.slice(tip, bend + 1), aside(upper, widths.north)[2], ...farKerb.toReversed(), turn.at(-1)],
  [...upper, ...aside(upper, widths.north).reverse()],
]
// Where they go on into roads of the survey, between their two kerbs.
export const plazaMouths = [[south[0], turn[0]], [farKerb[1], turn.at(-1)], [upper.at(-1), aside(upper, widths.north).at(-1)]]
// Within this line the ground is that of the plaza's own scene: up to a little beyond the
// far kerbs of these roads and the sports field in the west.
const core = [
  ...points([[-107, 2], [-60, -2], [-53, -5.5]]), ...aside(south, widths.south + 1), ...aside(farKerb.slice(1), 2.4), ...aside(upper, widths.north + 0.5),
  ...points([[-43, 98], [-41, 72], [-52, 57], [-107, 57]]),
]
const line = [...core, core[0]]
export const fromCore = (x, y) => (inside(core, x, y) ? 0 : nearest(line, x, y).gap)
// The nearest place on it, a hair inside.
function foothold(x, y) {
  const { index, gap } = nearest(line, x, y), a = line[index - 1], b = line[index], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy), t = clamp(((x - a.x) * dx + (y - a.y) * dy) / l / l, 0, 1)
  return { u: a.x + dx * t - dy / l * 1e-3, v: a.y + dy * t + dx / l * 1e-3, gap }
}

// Level of the paving along the open sides of the plaza: west of the pond and
// around the stairs, where no kerb gives it.
const edge = finer([...curb.slice(-6), kerb[entry]], 0.5), rim = edge.map(p => {
  const { x, y } = p.clone().lerp(new Vector2(-20, 40), 1e-3)
  return Object.assign(p, { level: groundHeight(x, y) })
})
rim[0].level = yardLevel
rim.at(-1).level = kerb[entry].level
export const plazaEdges = [rim, [kerb[bend], ...curb.slice(parting, parting + 3), beside(ascent, 0, ascent.width / 2)].map(p => Object.assign(p.clone(), { level: legacy(p.x, p.y) }))]

// The slope of the flower clock starts on the level of the paving, well above the
// sports field. There the old scene has a step under its far lawn,
// and another one along the kerb in the west: here both are slopes.
const foot = points([[-300, 103.7], [-64, 61.6], [-35.2, 59]])
function around(x, y) {
  let level = legacy(x, y)
  const side = nearest(kerb, x, y)
  if (x < -33.5 && (y > 0 || side.left)) {
    const { gap, left } = nearest(foot, x, y)
    // The far line of the slope runs westwards here, so its right is uphill.
    if (!left) {
      if (side.index <= tip) level = lerp(side.level, -0.16, side.left ? smoothstep(side.gap, footway[2], 8) : 0)
    } else level -= (yardLevel + 0.16) * (1 - smoothstep(gap, 0, 9)) * smoothstep(-x, 36, 52)
    const { gap: near, level: paved } = nearest(rim, x, y)
    level = lerp(paved, level, smoothstep(near, 0, 7))
  }
  return level
}

// The same on the line and a little way beyond it, whatever the campus does there.
export function plazaLevel(x, y) {
  if (inside(core, x, y)) return around(x, y)
  const { u, v } = foothold(x, y)
  return around(u, v)
}

// The survey was fitted to that line; what is still missing there fades out beyond it.
export const land = createLand(relief), survey = land.height
const reach = 12
export function terrain(x, y) {
  if (x < -120 || x > 85 || y < -95 || y > 150) return survey(x, y)
  if (inside(curb, x, y)) return legacy(x, y)
  if (inside(core, x, y)) return around(x, y)
  const { u, v, gap } = foothold(x, y)
  return survey(x, y) + (gap < reach ? (1 - smoothstep(gap, 0, reach)) * (around(u, v) - survey(u, v)) : 0)
}

// Plants of the old scene that stand where a road of the survey runs, or right
// beside one in ground that had to move: whoever shows the campus leaves them
// out. A test keeps this list up to date.
const places = new Set([
  '38.8,27.8', '48.0,2.6', '49.8,-2.3', '51.4,-7.0', '59.6,-10.8', '65.4,-16.4', '64.9,16.9',
  '65.8,12.4', '67.5,11.7',
])
// 옛 장면이 그린 뒤로 실제가 새로 바뀐 곳. 이제 그 땅의 구역이 심고 짓는다.
// 꽃시계 비탈: 2023년부터 장미 정원이다.
export const rosary = points([[-26.9, 73.2], [-17.6, 80.8], [-9.1, 83.7], [-2.4, 87.7], [-0.8, 90], [-2.5, 100], [-7.5, 109], [-14, 115.5], [-30, 121], [-37.2, 107.4], [-35.2, 100.9]])
// 월파원과 박물관 뜰: Z07이 심는다.
const garden = new Set(['29.6,44.4', '35.0,36.0', '43.0,33.2', '36.5,45.0', '39.6,38.6', '30.5,53.0', '26.4,60.0', '53.6,24.4', '62.7,20.3', '64.1,19.0', '68.4,19.2', '69.1,17.7', '70.9,8.7', '70.9,6.6', '71.3,22.8'])
// 그 앞 벽돌 보도에는 생울타리가 없고 연석에 난간만 있다.
const rows = [[[31.2, 35.1], [25.4, 47.5]], [[23.8, 52.3], [21, 60.3], [19.4, 67]]].map(points)
export const renewed = (x, y) => (x < 0 ? y > 70 && inside(rosary, x, y) : garden.has(`${x.toFixed(1)},${y.toFixed(1)}`) || x < 32 && y > 35 && rows.some(line => nearest(line, x, y).gap < 0.1))
export const felled = (x, y) => places.has(`${x.toFixed(1)},${y.toFixed(1)}`) || renewed(x, y)
