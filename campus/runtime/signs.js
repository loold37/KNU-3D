// The printed signs of a zone share one canvas, which campus/kit/signs.js paints.
// Moves the coordinates of each sign to its place there and gives the picture in
// strips, like those of the lightmaps (worker.js).
export async function drawSigns(signs, { uv, first: start }, rows = 512) {
  const { drawSigns: paint } = await import('../kit/signs.js'), { canvas, places } = await paint(signs.map(({ sign }) => sign)), { width, height } = canvas
  signs.forEach(({ first, vertices }, k) => {
    const { x, y, w, h } = places[k]
    for (let i = first - start; i < first - start + vertices; i++) {
      uv[2 * i] = (x + uv[2 * i] * w) / width
      uv[2 * i + 1] = (y + (1 - uv[2 * i + 1]) * h) / height
    }
  })
  const strips = []
  for (let y = 0; y < height; y += rows) strips.push(await createImageBitmap(canvas, 0, y, width, Math.min(rows, height - y), { premultiplyAlpha: 'none' }))
  return { width, height, rows, strips }
}
