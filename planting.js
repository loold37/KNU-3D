import { alone } from './around.js'
import * as measured from './campus/plaza.js'
import { seeded } from './random.js'

// Species, metres east and north, turn in degrees, scale. Trunks are read from
// the aerial 01; photos 02 and 06 fix those by the railing, the wall and across
// the road. Under the closed crowns in the west the spacing is regular.
export const grove = [
  // The avenue between the pond and the sports field.
  ['cherry3', -27.6, -7.5, 0, 1], ['cherry0', -36.3, -2.4, 0, 1.05], ['cherry0', -33.4, 4.8, 170, 1], ['cherry1', -32.2, 11.9, 120, 1],
  ['cherry0', -39.9, 6.2, 250, 1.08], ['cherry2', -37.4, 16.2, 10, 1.05], ['cherry0', -29.4, 21.2, 70, 1], ['cherry1', -35.5, 26, 300, 1.1],
  ['cherry2', -25.4, 30.6, 160, 1], ['cherry1', -33, 32.2, 200, 1.05], ['cherry1', -23.6, 39.6, 20, 1.05], ['cherry2', -44.4, 28, 80, 1.1],
  ['cherry1', -43, -1.2, 330, 1.1], ['cherry2', -45.7, 15.4, 230, 1.1], ['cherry2', -39.6, 51.6, 280, 1.15],
  // Both sides of the south-western road.
  ['cherry2', -20.5, -16.8, 190, 0.8], ['cherry1', -36, -19.8, 200, 1.05], ['cherry0', -30.5, -23.6, 90, 1], ['cherry1', -24.2, -27.9, 30, 1.05],
  ['cherry2', -14.6, -21.8, 300, 0.95], ['cherry1', -6.8, -27.2, 140, 0.95], ['cherry0', -9.9, -37.9, 210, 1.05], ['cherry2', 2, -34.6, 100, 1],
  ['cherry1', 16, -45.4, 260, 1], ['cherry0', 24.4, -51.3, 330, 1],
  // Before the stand, on its crest and along the eastern footway.
  ['cherry0', 11.6, -31.2, 60, 0.93], ['cherry1', 15.4, -26.5, 310, 0.62], ['zelkova0', 29.9, -20.9, 60, 1.05],
  ['cherry1', 26.6, -14.5, 0, 0.95], ['cherry2', 31, -57.4, 20, 1], ['cherry0', 37.4, -54.4, 140, 0.95], ['cherry1', 41, -47, 80, 1],
  ['cherry2', 41, -41, 180, 0.95], ['cherry0', 41.4, -34.4, 285, 0.95], ['cherry2', 42.4, -20.2, 130, 0.9], ['cherry1', 42.4, -28.6, 50, 0.8], ['cherry1', 46.2, -58, 80, 1],
  // On the lawn in the north, and the clipped pines at the white wall.
  ['cherry1', -16, 35.2, 45, 0.8], ['plane1', -6.6, 38.2, 0, 0.62], ['cherry2', 2.8, 38.6, 190, 0.82], ['cherry1', 9.2, 41.6, 100, 0.78],
  ['plane1', -24.4, 76.9, 120, 0.62], ['pine1', 19.6, 15.2, 30, 0.85], ['pine1', 22.4, 10, 150, 0.86], ['pine1', 26.4, 3.8, 80, 0.88], ['pine1', 30.5, -2.6, 260, 1.02], ['plane1', 32.8, -3.4, 60, 0.74],
  // Across the eastern road: bare planes behind the hedge, pines above them.
  ['plane0', 27.6, 44.4, 0, 1.05], ['plane1', 33.4, 35.6, 70, 1.3], ['plane0', 38.8, 27.8, 200, 1.05], ['plane0', 44.6, 15.4, 140, 1.12], ['plane1', 46.3, 8.1, 20, 1.36],
  ['plane1', 48, 2.6, 310, 1.2], ['plane0', 49.8, -2.3, 250, 1.1], ['plane1', 51.4, -7, 30, 1.45], ['plane0', 52.9, -10.9, 100, 1.45], ['plane1', 54, -14.7, 260, 1.65],
  ['plane0', 56.9, -23.6, 180, 1.25], ['plane1', 60.2, -33.4, 90, 1.4], ['plane0', 64.6, -46, 40, 1.2],
  ['pine0', 60.2, -0.8, 0, 1.05], ['pine0', 65.6, -5.8, 120, 1.15], ['pine0', 59.6, -10.8, 240, 1.1], ['pine0', 65.4, -16.4, 60, 1.15], ['pine0', 62, -22.6, 330, 1.1],
  ['cedar0', 43, 33.2, 0, 0.92], ['pine0', 36.5, 45, 60, 1], ['zelkova0', 39.6, 38.6, 200, 1.05], ['cedar0', 30.5, 53, 90, 0.95], ['zelkova0', 26.4, 60, 130, 0.9],
  ['redwood0', -44, -17.2, 0, 1.2],
  // Clipped bushes on the lawn of the museum, azaleas on the crest of the stand.
  ...[[68.4, 19.2, 1.7], [69.1, 17.7, 0.8], [64.9, 16.9, 0.75], [62.7, 20.3, 0.8], [64.1, 19, 0.75], [53.6, 24.4, 1.1], [65.8, 12.4, 0.85], [67.5, 11.7, 0.8], [70.9, 8.7, 0.8], [70.9, 6.6, 0.9], [71.3, 22.8, 1.2]].map(([x, y, scale], i) => ['shrub0', x, y, i * 50, scale]),
  ...[[32.51, -54.71, 206.5], [36.38, -52.78, 206.5], ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => [38.48 + 0.29 * i, -49.85 + 3.62 * i, -94.6])].map(([x, y, turn]) => ['hedge0', x, y, turn, 1]),
].map(([name, x, y, ...rest]) => [name, ...(!alone && measured.moved[`${x},${y}`] || [x, y]), ...rest])
if (!alone) grove.push(...measured.added)
// Clipped hedges, still bare: on top of the white wall and across the road,
// with gaps at the crossings. Units of twigs stand along these lines.
export const hedges = alone ? [
  { unit: 'brush1', line: [[13.3, 40.6], [15.4, 31.2], [17.2, 25.3], [18.9, 20.5], [33.5, -1.4], [41.4, -19.8]] },
  { unit: 'brush1', line: [[35.2, -2.2], [42, -18.2]] },
  // Dry azaleas grow loosely at the foot of the wall.
  { unit: 'brush2', line: [[18.5, 18.5], [31.9, -1.6]] },
  { unit: 'brush0', line: [[62.6, -43.5], [61.6, -39.2], [58.2, -29.6]] },
  { unit: 'brush0', line: [[56.4, -23.6], [53.2, -12.1], [44.5, 10.1], [36.8, 23.1], [29, 35.1], [23.2, 46.5]] },
  { unit: 'brush0', line: [[20.7, 52.3], [18.3, 60.3], [16.9, 67]] },
] : measured.hedges
// The slope of the flower clock in the aerial 01 and photo 03: low bushes in two
// beds, each between two edges that run uphill, behind a trimmed row.
export const beds = [
  { west: [[-26.9, 74.7], [-30.3, 86], [-34, 100.6]], east: [[-18.4, 82], [-20.9, 91.4], [-23.5, 100.4]] },
  { west: [[-11.3, 84.6], [-13.8, 97.6], [-16.5, 110]], east: [[-4.6, 88.6], [-6.8, 97.8], [-11.8, 106.6]] },
  ...alone ? [] : [measured.shrubs],
]
const trimmed = [{ line: [[-26.9, 73.7], [-17.6, 81.5]] }, { line: [[-11.5, 83.5], [-9, 84.3], [-3.4, 87.6]] }, ...alone ? [] : measured.trimmed.map(line => ({ line, scale: 1.4 }))]
const length = 3.1
grove.push(...[...hedges, ...trimmed].flatMap(({ unit = 'shrub2', line, scale = 1 }) => line.slice(1).flatMap(([u, v], i) => {
  const [x, y] = line[i], count = Math.ceil(Math.hypot(u - x, v - y) / length / scale), turn = Math.atan2(v - y, u - x) * 180 / Math.PI
  return Array.from({ length: count }, (_, k) => [unit, x + (u - x) * (k + 0.5) / count, y + (v - y) * (k + 0.5) / count, turn + 180 * (k % 2), scale])
})))
for (const { west, east } of beds) {
  const random = seeded(west.length + east[0][1]), spacing = 2.3
  const along = (line, t) => { const i = Math.min(line.length - 2, Math.floor(t * (line.length - 1))), s = t * (line.length - 1) - i; return line[i].map((v, k) => v + (line[i + 1][k] - v) * s) }
  const rows = Math.round(Math.hypot(west.at(-1)[0] - west[0][0], west.at(-1)[1] - west[0][1]) / spacing)
  for (let j = 0; j < rows; j++) {
    const a = along(west, (j + 0.5) / rows), b = along(east, (j + 0.5) / rows), count = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / spacing)
    for (let k = 0; k < count; k++) {
      const [x, y] = a.map((v, i) => v + (b[i] - v) * (k + 0.5) / count + 0.3 * (random() - 0.5))
      grove.push(['shrub1', x, y, 0, 0.92 + 0.2 * random()])
    }
  }
}
// The evergreen row between the south-western road and the building behind it.
const row = Array.from({ length: 21 }, (_, i) => [i % 3 === 1 ? 'cedar' : 'redwood', -52 + 3.6 * i, -11.8 - 2.5 * i + 1.2 * Math.sin(i * 4), 1.12 + 0.2 * Math.sin(i * 7)])
  .filter(([, x, y]) => grove.every(t => Math.hypot(t[1] - x, t[2] - y) > 2))
export const trunks = grove.filter(([name]) => !/hedge|shrub|brush/.test(name))
// Grass around all trunks but those in the bed at the wall.
grove.push(['rose0', -29.2, 71.9, 15.4, 1], ...trunks.filter(([name, x]) => name !== 'pine1' && x !== 32.8 && x !== 28.2).map(([, x, y, turn, scale]) => ['tuft0', x, y, turn, Math.min(scale, 1.2)]))

// Woods beyond the site borrow the light of a similar tree in the grove.
const zones = [
  [30, -100, -40, 62, 142, 'cherry zelkova pine'], [14, -60, 44, 128, 162, 'pine zelkova cherry'], [38, 24, 104, 48, 138, 'plane pine zelkova redwood'],
  [46, 56, 134, -76, 6, 'plane pine zelkova cedar'], [18, 44, 124, -140, -84, 'plane zelkova cherry'], [16, -18, 12, -112, -58, 'pine zelkova cherry'],
  [16, -104, -48, -36, -8, 'zelkova pine cherry'], [30, -178, -134, -20, 92, 'pine zelkova cedar'],
]
const like = (name, x) => grove.findIndex(t => t[0] === name && (x === undefined || t[1] === x))
const lender = {
  cherry: [like('cherry0', -39.9), like('cherry1', -43), like('cherry2', -45.7)], cedar: [like('cedar0')], redwood: [like('redwood0')],
  zelkova: [like('zelkova0', 26.4)], pine: [like('pine0', 62)], plane: [like('plane0', 64.6), like('plane1', 60.2)],
}
export function woods(blocked) {
  const random = seeded(20260405)
  const placed = row.map(([name, x, y, scale]) => { const [light] = lender[name]; return [grove[light][0], x, y, grove[light][3], scale, light] })
  for (const [count, west, east, south, north, kinds] of zones) {
    const names = kinds.split(' ')
    for (let i = 0, tries = 0; i < count && tries < 900; tries++) {
      const x = west + random() * (east - west), y = south + random() * (north - south)
      if (blocked(x, y) || [...grove, ...placed].some(t => Math.hypot(t[1] - x, t[2] - y) < 5.6)) continue
      const lights = lender[names[Math.floor(random() * names.length)]], light = lights[Math.floor(random() * lights.length)]
      placed.push([grove[light][0], x, y, grove[light][3], 0.9 + 0.35 * random(), light])
      i++
    }
  }
  return placed
}
