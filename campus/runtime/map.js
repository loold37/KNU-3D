// A small plan of the campus around the walker, north up.
const scale = 0.62, colors = { ground: '#22343f', grass: '#2f4a3c', water: '#2c5f7d', pitch: '#5b4a3f', way: '#3c515e', building: '#8fa3af', own: '#d5dee3' }
const kinds = { grass: 'grass', wood: 'grass', garden: 'grass', water: 'water', pitch: 'pitch', track: 'pitch' }

// The second argument is ref/campus.json, the third the plaza: { name, pond }.
export function createMap(canvas, { boundary, buildings, areas, ways }, plaza) {
  const context = canvas.getContext('2d')
  const bounds = axis => { const list = boundary.map(p => p[axis]); return [Math.min(...list) - 90, Math.max(...list) + 90] }
  const [x0, x1] = bounds(0), [y0, y1] = bounds(1)
  let sheet, ratio, labels
  const trace = (pen, loops, closed = true) => {
    pen.beginPath()
    for (const loop of loops) {
      loop.forEach(([x, y], i) => pen[i ? 'lineTo' : 'moveTo']((x - x0) * scale, (y1 - y) * scale))
      if (closed) pen.closePath()
    }
  }
  const middle = loop => {
    let area = 0, x = 0, y = 0
    loop.forEach(([ax, ay], i) => { const [bx, by] = loop[(i + 1) % loop.length], cross = ax * by - bx * ay; area += cross / 2; x += (ax + bx) * cross / 6; y += (ay + by) * cross / 6 })
    return { x: x / area, y: y / area, area: Math.abs(area) }
  }
  // The ground is drawn once; the names stay level and sharp on top of it.
  function draw() {
    ratio = devicePixelRatio
    sheet = new OffscreenCanvas(Math.ceil((x1 - x0) * scale * ratio), Math.ceil((y1 - y0) * scale * ratio))
    const pen = sheet.getContext('2d')
    pen.scale(ratio, ratio)
    pen.lineJoin = pen.lineCap = 'round'
    pen.fillStyle = colors.ground
    trace(pen, [boundary])
    pen.fill()
    for (const { kind, loop, holes = [] } of areas) if (kinds[kind]) {
      pen.fillStyle = colors[kinds[kind]]
      trace(pen, [loop, ...holes])
      pen.fill('evenodd')
    }
    pen.strokeStyle = colors.way
    for (const { line, width = 2, area } of ways) if (!area) {
      pen.lineWidth = Math.max(1, width * scale)
      trace(pen, [line], false)
      pen.stroke()
    }
    pen.fillStyle = colors.water
    trace(pen, [plaza.pond])
    pen.fill()
    for (const { loop, holes = [], background } of buildings) {
      pen.fillStyle = background ? '#43565f' : colors.building
      trace(pen, [loop, ...holes])
      pen.fill('evenodd')
    }
    pen.lineWidth = 1.5
    pen.strokeStyle = '#a4dafa88'
    trace(pen, [boundary])
    pen.stroke()
    // Greater buildings have their names first; those that would cover one stay out.
    labels = [{ name: plaza.name, x: 0, y: 0, area: 1e9 }, ...buildings.filter(b => !b.background && b.name && !/^이름 없는/.test(b.name)).map(b => ({ name: b.name, ...middle(b.loop) }))].sort((a, b) => b.area - a.area)
  }
  return {
    update(x, y, bearing) {
      if (canvas.hidden) return
      const width = canvas.clientWidth, height = canvas.clientHeight
      if (ratio !== devicePixelRatio || !sheet) draw()
      if (canvas.height !== Math.round(height * ratio) || canvas.width !== Math.round(width * ratio)) { canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio) }
      context.setTransform(1, 0, 0, 1, 0, 0)
      context.clearRect(0, 0, canvas.width, canvas.height)
      context.drawImage(sheet, canvas.width / 2 - (x - x0) * scale * ratio, canvas.height / 2 - (y1 - y) * scale * ratio)
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      context.font = '600 10.5px system-ui'
      context.textAlign = 'center'
      context.textBaseline = 'middle'
      context.lineWidth = 3
      context.strokeStyle = '#14202a'
      context.fillStyle = 'white'
      const taken = []
      for (const label of labels) {
        const u = width / 2 + (label.x - x) * scale, v = height / 2 - (label.y - y) * scale, half = (label.width ??= context.measureText(label.name).width) / 2 + 2
        if (u - half < 0 || u + half > width || v < 8 || v > height - 8 || taken.some(t => Math.abs(t.u - u) < t.half + half && Math.abs(t.v - v) < 13)) continue
        taken.push({ u, v, half })
        context.strokeText(label.name, u, v)
        context.fillText(label.name, u, v)
      }
      context.translate(width / 2, height / 2)
      context.rotate(bearing * Math.PI / 180)
      const view = context.createRadialGradient(0, 0, 4, 0, 0, 46)
      view.addColorStop(0, '#ffcf6baa')
      view.addColorStop(1, '#ffcf6b00')
      context.fillStyle = view
      context.beginPath()
      context.moveTo(0, 0)
      context.arc(0, 0, 46, -Math.PI / 2 - 0.6, -Math.PI / 2 + 0.6)
      context.fill()
      context.beginPath()
      context.arc(0, 0, 5, 0, 2 * Math.PI)
      context.fillStyle = '#ffb52e'
      context.strokeStyle = 'white'
      context.lineWidth = 2
      context.fill()
      context.stroke()
    },
  }
}
