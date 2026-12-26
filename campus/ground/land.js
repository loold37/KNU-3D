// The land of ref/height.json: a smooth surface, and where it breaks off. A break is a
// polyline whose points know the drop there, the high side on its left. What it does to
// the ground is one half of the drop up on one side, the other half down on the other,
// told by the angle under which the line is seen: along the line that is a clean jump,
// round its ends the two sides meet, and beyond `far` metres nothing of it is left.
// A bank is the same with the jump drawn out over its depth.
const { abs, atan, hypot, log, max, min, PI } = Math
const near = 4, far = 30, size = 32, none = []
const smooth = t => t * t * (3 - 2 * t)

export function createBreaks(list) {
  const cells = new Map(), key = (i, j) => i * 4096 + j
  for (const { line, depth = 0 } of list) for (let k = 1; k < line.length; k++) {
    const [ax, ay, from] = line[k - 1], [bx, by, to] = line[k], l = hypot(bx - ax, by - ay), half = depth / 2
    if (l < 0.01) continue
    const tx = (bx - ax) / l, ty = (by - ay) / l, piece = { ax: ax - ty * half, ay: ay + tx * half, tx, ty, l, from, lean: (to - from) / l, half: max(half, 1e-9) }, reach = far + half, [x0, x1] = [piece.ax, piece.ax + tx * l], [y0, y1] = [piece.ay, piece.ay + ty * l]
    for (let i = Math.floor((min(x0, x1) - reach) / size); i <= (max(x0, x1) + reach) / size; i++) for (let j = Math.floor((min(y0, y1) - reach) / size); j <= (max(y0, y1) + reach) / size; j++) cells.set(key(i, j), [...cells.get(key(i, j)) ?? [], piece])
  }
  const at = (x, y) => cells.get(key(Math.floor(x / size), Math.floor(y / size))) ?? none
  // What the breaks add to the smooth surface.
  function height(x, y) {
    let sum = 0
    for (const { ax, ay, tx, ty, l, from, lean, half } of at(x, y)) {
      const u = (x - ax) * tx + (y - ay) * ty, h = (y - ay) * tx - (x - ax) * ty, gap = hypot(u < 0 ? u : u > l ? u - l : 0, h) - half
      if (gap >= far) continue
      // Within the bank the way from one edge to the other is straight.
      const c = abs(h) >= half ? h : h < 0 ? -half : half, share = abs(h) >= half ? 1 : abs(h) / half
      const seen = (from + lean * u) * (atan((l - u) / c) + atan(u / c)) + lean * c / 2 * log(((l - u) ** 2 + c * c) / (u * u + c * c))
      sum += share * seen * (gap <= near ? 1 : 1 - smooth((gap - near) / (far - near)))
    }
    return sum / 2 / PI
  }
  // How much the ground jumps up on the short way from one place to another.
  function rise(x0, y0, x1, y1) {
    let sum = 0
    for (const { ax, ay, tx, ty, l, from, lean, half } of at(x1, y1)) {
      const h = (y0 - ay) * tx - (x0 - ax) * ty, g = (y1 - ay) * tx - (x1 - ax) * ty, share = v => max(0, min(1, (v / half + 1) / 2)), by = share(g) - share(h)
      if (!by) continue
      const t = h === g ? 0 : max(0, min(1, h / (h - g))), u = (x0 + (x1 - x0) * t - ax) * tx + (y0 + (y1 - y0) * t - ay) * ty
      if (u >= 0 && u <= l) sum += by * (from + lean * u)
    }
    return sum
  }
  return { height, rise }
}

// Catmull-Rom patches through the heights of the grid: smooth slopes, no creases.
const weight = (t, k) => (k === 0 ? t * (t * (2 - t) - 1) : k === 1 ? t * t * (3 * t - 5) + 2 : k === 2 ? t * (t * (4 - 3 * t) + 1) : t * t * (t - 1)) / 2
const within = (v, most) => (v < 0 ? 0 : v > most ? most : v)
export function createLand({ x0, y0, step, nx, ny, cm, breaks = [] }) {
  const broken = createBreaks(breaks)
  function even(x, y) {
    const s = within((x - x0) / step, nx - 1.001), t = within((y - y0) / step, ny - 1.001), i = Math.floor(s), j = Math.floor(t)
    let sum = 0
    for (let l = 0; l < 4; l++) {
      const row = within(j + l - 1, ny - 1) * nx, v = weight(t - j, l)
      for (let k = 0; k < 4; k++) sum += v * weight(s - i, k) * cm[row + within(i + k - 1, nx - 1)]
    }
    return sum / 100
  }
  return { even, broken, height: (x, y) => even(x, y) + broken.height(x, y) }
}
