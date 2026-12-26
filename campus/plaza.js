// What the finished scene of the plaza had otherwise than it is: the numbers that
// layout.js, ground.js and planting.js take instead of their own as soon as the
// campus lies around it (../around.js). Metres as there: east, north and, as a third
// number, the height above the paving at the pond. How each was measured, and how far
// it can be trusted, is told in the notes on the plaza.

// Top of the kerb: the south-western road from the west, the tip, the eastern road,
// the bend below the main hall and the northern road.
export const kerb = [
  [-150, 9.3, 0.3], [-123.6, 3.5, 0.6], [-93.9, -1.2, 0.9], [-64.4, -6.5, 1], [-49.3, -9.2, 1.12], [-40, -11.2, 1.22], [-33.5, -13, 1.32], [-27, -16.9, 1.48],
  [-18.5, -23.1, 1.72], [-8.7, -30.4, 1.98], [1, -37.5, 2.15], [12, -45.6, 2.33], [26.5, -56.7, 2.52], [34.2, -62, 2.62], [42.5, -67.7, 2.74], [48, -70.6, 2.85],
  [50.1, -70.4, 2.9], [51.9, -69.4, 2.95], [53.6, -67.5, 3], [54.6, -65, 3.05], [54.75, -62.8, 3.09], [54.2, -60.7, 3.12], [51, -51.6, 3.1], [48.2, -34.2, 3], [46.6, -24.1, 2.9], [45.6, -19.1, 2.82], [44.2, -13.6, 2.72],
  [41.9, -7.3, 2.61], [39.6, -2.7, 2.53], [35.6, 4.2, 2.38], [31.8, 9.6, 2.2], [27.5, 16.6, 1.96], [22.9, 23.5, 1.74], [19.8, 28.5, 1.62], [16.4, 40.5, 1.5],
  [11.9, 50, 1.47], [8.4, 60, 1.48], [5.6, 70, 1.54], [3, 80, 1.72], [-0.8, 90, 2.2], [-2.5, 94.3, 2.52], [-4.3, 100, 3], [-6.5, 104, 3.4],
  [-9.5, 108.7, 3.9], [-12.4, 112, 4.3], [-15.2, 115.4, 4.72], [-18.8, 118.8, 5.15], [-23.2, 121.3, 5.58], [-30, 122.8, 6.12], [-45, 123.8, 7.02], [-60, 124.2, 7.66],
  [-83, 124.6, 8.05], [-103, 125.8, 8.15], [-150, 128.8, 8.05],
]
export const farKerb = [
  [46.8, -78.5], [58, -76], [66, -62], [62.5, -39.5], [59.4, -26.6], [56, -12.9], [46, 11.5], [36.5, 24.5], [29.5, 35], [23.2, 49.6], [19.5, 60], [17.5, 70], [16.8, 80], [19.9, 88], [22.4, 94.5],
]
// Where among the points of the kerb the site begins, turns and ends: see layout.js.
export const turns = { entry: 4, tip: 14, yard: 32, bend: 39, crown: 47 }
export const brow = [-21, 120.05]
// Width of the carriageways in the south-west and in the north, and of the footways:
// the eastern one south and north of the first point of the forecourt, and the south-western one.
export const widths = { south: 7.8, north: 10.5 }, footway = [3.6, 2.6, 3.2]
// Level of the oval in the north.
export const yardLevel = 1.25

// The eastern entrance: a terrace level with the footway between three retaining
// walls. The one with the emblem looks to the pond, and beside the southern one
// broad stairs lead down from a landing to the lawn before the stand.
export const terrace = [[39.91, -12.33], [38.59, -8.73], [36.43, -4.41], [33.41, 0.83], [25.55, -2.6], [25, -14.4]]
export const landing = [[37.6, -12.65], [39.91, -12.33], [40.76, -14.66], [41.2, -16.42], [37.6, -17.33]]
// Its level: that at the origin and how much it rises per metre east and north.
export const plane = [1.7072, 0.0238, 0.0036]
// Flights between two edges, the lower one first, and their levels: from the
// landing, and in the north-east from the footway down to the pond.
export const flights = [
  { foot: [[33, -13.29], [33, -18.5]], head: [[37.6, -12.65], [37.6, -17.33]], low: 0.8, high: 2.6, steps: 12 },
  { foot: [[16.3, 19.6], [11.3, 21.3]], head: [[18.9, 22.9], [12.6, 25.4]], low: 0, high: 1.66, steps: 11 },
]

// Along the old wall the lawn and its shrubs come down from the footway to just
// below the coping.
export const wallLine = [[19.3, 22.7, 1.7], [18.1, 20.1, 1.5], [31.4, -0.05, 1.9], [25.55, -2.6], [25, -14.4], [39.4, -12.4]]
// Clad pieces, as in layout.js. The third one bears the emblem and the board.
export const wall = [
  [18.1, 20.1, 31.4, -0.05, 1.6, 1.98], [33.2, 0.75, 25.55, -2.6, 2.93, 2.47], [25.55, -2.6, 25, -14.4, 2.47, 2.52, { at: 6.3, board: 10.3, size: 0.82 }], [25, -14.4, 39.4, -12.4, 2.52, 3.01],
]
export const stage = { front: [[23.4, -3.6], [23.1, -6], [23, -9], [23, -12], [23.2, -14.5]], back: [[25, -14.5], [25.5, -3.6]] }
export const bed = { foot: [[17.5, 19.4], [18.6, 15.6], [20.2, 11.5], [20.6, 8.1], [21.5, 5.5], [22.6, 3], [23.2, 0], [23.4, -3.6]], back: [[25.5, -3.6], [25.55, -2.6], [31.4, -0.05], [18.1, 20.1]] }
// The uppermost level of the grass stand ends before the hedge of the south-western footway.
export const rear = 3.4
// The low wall south of the stairs, from their foot up to the footway.
export const strip = [[33, -18.5], [41.2, -16.42]]

export const lamps = [[12.7, -19.8], [25.8, -15.9], [17.1, 18.4], [-26, 73.3], [-27.6, -8.6], [-26.4, 13.6], [-14.2, 26.4], [5.2, 40.6]]
export const streetLamps = [[30.8, 10.3, 60, 9.4, true], [12.4, 46.5, 66, 8.04, true], [44.7, -19.4, 98], [49.6, -50.8, 105], [3.4, 74.3, 75, 9.4, true], [-9.4, 107.3, 58, 9.4, true], [-10.4, -28.6, 216], [16.2, -47.3, 216]]

// Trees that stand elsewhere than in the old scene, by their places there.
export const moved = {
  // The cherries of the eastern footway stand in it, a metre behind the kerb.
  '42.4,-20.2': [44.2, -17.5], '42.4,-28.6': [45.9, -27], '41.4,-34.4': [47.3, -36.3], '41,-41': [48.6, -45.6], '41,-47': [50.6, -54.6], '46.2,-58': [49.6, -61.6],
  '26.6,-14.5': [27.2, -17.7], '32.8,-3.4': [28.2, -3.2], '30.5,-2.6': [24.3, -1.7],
  // So do those of the south-western one.
  '-20.5,-16.8': [-22.7, -18.1], '-14.6,-21.8': [-14.8, -24], '-6.8,-27.2': [-4.7, -32], '2,-34.6': [0.3, -35.2], '16,-45.4': [13.8, -45.2], '24.4,-51.3': [23.8, -52.6], '31,-57.4': [28.6, -56.3],
  // Behind the far kerbs.
  '-44,-17.2': [-45.4, -20.7], '-36,-19.8': [-38.2, -22.5], '-30.5,-23.6': [-31.9, -26.2], '-24.2,-27.9': [-25.4, -30.9], '-9.9,-37.9': [-11.2, -41.4],
  '27.6,44.4': [29.6, 44.4], '33.4,35.6': [35, 36], '44.6,15.4': [46.8, 16.5], '46.3,8.1': [49.5, 10], '52.9,-10.9': [57.8, -14], '54,-14.7': [59.6, -18.4],
  '56.9,-23.6': [60.6, -25.4], '60.2,-33.4': [63.4, -33.4], '64.6,-46': [66.6, -46],
}
// Two more at the tip, the others in the south-west. Those in the footways grow in square pits.
export const added = [
  ['cherry2', 52.5, -67.2, 200, 0.9], ['cherry1', 44.9, -63.6, 40, 0.6], ['cherry2', -37, -7.5, 130, 0.8], ['cherry1', -31.8, -12.2, 60, 0.9], ['cherry0', -27.9, -14.4, 170, 0.8], ['cherry2', -19.4, -20.8, 250, 0.9],
  ['cherry1', -8.7, -28.5, 20, 0.7], ['cherry2', 6.5, -39.7, 80, 0.95], ['cherry1', 18.2, -48.6, 310, 0.8],
]
export const pits = [
  [44.2, -17.5], [45.9, -27], [47.3, -36.3], [48.6, -45.6], [50.6, -54.6], [49.6, -61.6], [52.5, -67.2], [-31.8, -12.2], [-27.9, -14.4], [-22.7, -18.1], [-19.4, -20.8], [-14.8, -24],
  [-8.7, -28.5], [-4.7, -32], [0.3, -35.2], [6.5, -39.7], [13.8, -45.2], [18.2, -48.6], [23.8, -52.6], [28.6, -56.3],
]
export const hedges = [
  { unit: 'brush1', line: [[18.9, 20], [32, 0.4]] },
  // The upper of two tiers behind the low wall along the eastern footway.
  { unit: 'brush0', line: [[39.9, -17.6], [40.3, -20.3], [41.2, -25.1], [42.8, -35.1], [43.6, -40.1]] },
  { unit: 'brush2', line: [[18.5, 18.5], [30.7, 0]] },
  { unit: 'brush0', line: [[31.2, 35.1], [25.4, 47.5]] },
  { unit: 'brush0', line: [[23.8, 52.3], [21, 60.3], [19.4, 67]] },
  { unit: 'brush0', line: [[16.4, -43.4], [29.2, -53]] },
]
// Evergreen ones: the lower tier there, and behind the south-western footway on both
// sides of a ramp of granite that leads down to the pond.
export const trimmed = [
  [[41, -17.4], [41.3, -20.1], [42.2, -24.9], [43.8, -34.9], [44.6, -40]],
  [[-34, -7.5], [-28.4, -10.9], [-22, -15.9], [-16.4, -20.3], [-6.6, -27.6], [-3.6, -29.8]],
  [[0.4, -32.7], [3.1, -34.7], [14.1, -42.8], [28.6, -53.9], [32.6, -56.8]],
]
export const ramp = [[-2.6, -31], [-0.6, -32.6], [6.4, -27.5], [4.9, -25.6]]
// Brick between that road and the avenue of cherries.
export const court = [[-48.6, -8.6], [-40.1, -10.7], [-35, -12.1], [-35.2, -7.9], [-38.7, -4], [-41.6, -3.6], [-49, -3.8]]
// The low wall before those two tiers, from south to north.
export const planter = [[44.9, -40.2], [44.1, -34.8], [42.5, -24.8], [41.6, -20], [41.4, -17.2]]
// Shrubs between the footway and the old wall.
export const shrubs = { west: [[19.7, 21.2], [26.6, 9.4], [33, -0.2]], east: [[20.8, 22], [27.9, 10], [33.4, 1.6]] }

// The brown pillar, the red frame and the low lamps at the entrance, the bowls of
// flowers along the forecourt, and the black railing that follows the kerb between
// the crossings.
export const pillar = [33, -0.9], frame = [32, -1.4, 21], bollards = [[36.6, -12.2], [30.9, -13], [28.5, -4.8]]
export const bowls = [[11.4, 41.6], [8.3, 48.6], [6.8, 55.2], [4.6, 61.3], [2.2, 68], [0.8, 73.4]]
export const fences = [[[11.2, 52], [8.4, 60], [5.6, 70], [4.5, 74.3]], [[2.2, 82.1], [-0.8, 90], [-2.5, 94.3], [-4.2, 99.7]], [[-6.7, 104.4], [-9.5, 108.7], [-10, 109.3]]]
// The whole corner at the tip is paved. In it lie a round bed and a board with the
// buildings of the quarter.
export const corner = [[38.2, -64.7], [40.8, -58.6], [45.9, -56], [47.6, -52.5]], roundel = [44.9, -63.6, 1.9], board = [46.2, -68.6, 62]
