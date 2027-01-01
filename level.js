// How much the scene may ask of the machine. `high` draws all there is, as fast as
// the display shows it. The others leave out what is hard to see: they draw no more
// often than some 60 times a second, thin crowns out earlier and refresh the mirror
// of the pond every other time.
//   fps      about how often to draw, `idle` while the walker stands still
//   crowns   metres up to which a crown is drawn in full, `mirrored` in the pond
//   trees    metres from which on far ones get by with a quarter of the cards, and `bushes`
//   mirror   share of the pixels of the mirror each way, drawn every `every` frames
//   steps    internal resolutions between which `auto` chooses, `first` to begin with
//   soft     whether light without hard edges comes at half its resolution, and the
//            scans of the materials as smaller files
//   near     metres within which all is there before the first picture
//   memory   share of the memory that lightmaps may take
export const levels = {
  light: { name: '가볍게', fps: 60, idle: 30, crowns: 4, mirrored: 2.4, trees: 110, bushes: 45, mirror: 0.6, every: 2, steps: [0.66, 0.58, 0.5], first: 0, soft: true, near: 12, memory: 0.5 },
  medium: { name: '보통', fps: 60, idle: 60, crowns: 6, mirrored: 3.2, trees: 220, bushes: 100, mirror: 0.8, every: 2, steps: [0.85, 0.75, 0.66, 0.58, 0.5], first: 1, soft: true, near: 12, memory: 0.5 },
  high: { name: '고화질', fps: Infinity, idle: Infinity, crowns: 8, mirrored: 4.2, trees: Infinity, bushes: Infinity, mirror: 1, every: 1, steps: [1, 0.85, 0.75, 0.66, 0.58, 0.5], first: 3, soft: false, near: 60, memory: 1 },
}

// What to begin with: what the address says, what was chosen the last time, or what
// suits the device. `card` is the name of the graphics card, if the browser tells.
export function pick({ asked, kept, touch = false, memory = 8, card = '' } = {}) {
  for (const id of [asked, kept]) if (Object.hasOwn(levels, id ?? '')) return id
  const modest = /intel|uhd|iris|swiftshader|llvmpipe|basic render|adreno|mali|powervr|radeon\(tm\) graphics|vega \d+ graphics/i.test(card) && !/\barc\b/i.test(card)
  return touch || memory < 8 || modest ? 'light' : 'medium'
}

// Shows only every so-manieth picture of a fast display, always the same number, as
// uneven steps would look like stutter. `due(now, fps)` tells whether to draw.
export function createPace() {
  const gaps = []
  let last, period = 1000 / 60, count = 0, every = 1
  return {
    get period() { return period },
    get every() { return every },
    due(now, fps) {
      if (last !== undefined && now > last) gaps.push(now - last)
      last = now
      if (gaps.length >= 60) {
        // Late pictures make some gaps longer, none shorter: the display is as fast as the short ones.
        period = gaps.sort((a, b) => a - b)[15]
        gaps.length = 0
      }
      every = Math.max(1, Math.floor(1000 / period / fps + 0.3))
      if (++count < every) return false
      count = 0
      return true
    },
  }
}
