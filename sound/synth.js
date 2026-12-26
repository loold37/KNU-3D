import { seeded } from '../random.js'

// Every sound is calculated here from noise and dying tones; nothing is
// recorded. Loops run in a circle: what rings on at their end begins them.
export const rate = 48000
const { PI, SQRT1_2, cos, exp, max, min, sin } = Math
const count = seconds => Math.round(seconds * rate)
const mix = (a, b, t) => a + (b - a) * t
const silence = seconds => new Float32Array(count(seconds))

function noise(random, n) {
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) out[i] = 2 * random() - 1
  return out
}

// Second-order filters in series. A loop first runs through its last half
// second, so that they are in motion when its beginning comes round.
function filter(x, loop, ...stages) {
  const n = x.length
  for (const [kind, hertz, q = SQRT1_2] of stages) {
    const w = 2 * PI * hertz / rate, c = cos(w), a = sin(w) / (2 * q), whole = 1 + a
    const gain = { low: (1 - c) / 2, high: (1 + c) / 2, band: a }[kind] / whole
    const middle = { low: 2, high: -2, band: 0 }[kind], last = kind === 'band' ? -1 : 1
    const p = -2 * c / whole, r = (1 - a) / whole
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0
    for (let i = loop ? -min(n, count(0.5)) : 0; i < n; i++) {
      const v = x[i < 0 ? i + n : i], y = gain * (v + middle * x1 + last * x2) - p * y1 - r * y2
      x2 = x1
      x1 = v
      y2 = y1
      y1 = y
      if (i >= 0) x[i] = y
    }
  }
  return x
}

// A slow random curve through about `hertz` turns a second, closed in a circle.
function drift(random, n, hertz) {
  const knots = Array.from({ length: max(3, Math.round(n / rate * hertz)) }, () => 2 * random() - 1), k = knots.length
  return i => {
    const at = i / n * k, a = Math.floor(at), t = at - a
    return mix(knots[a % k], knots[(a + 1) % k], t * t * (3 - 2 * t))
  }
}

// A burst of noise that dies away.
function tick(out, source, at, level, seconds) {
  const n = out.length, fade = exp(-1 / (seconds * rate)), length = min(n, count(6 * seconds))
  for (let i = 0, a = level, to = at % n, from = at * 7919 % source.length; i < length; i++, a *= fade) {
    out[to] += a * source[from]
    if (++to === n) to = 0
    if (++from === source.length) from = 0
  }
}

// A bubble of air closed in by a drop rings at 3/r hertz, and higher while it
// rises to the surface (K. van den Doel, "Physically based models for liquid
// sounds", 2005).
function bubble(out, at, level, radius, rise = 0.1) {
  const n = out.length, decay = 0.13 / radius + 0.0072 * radius ** -1.5, length = min(n, count(6 / decay))
  const turn = 2 * PI * 3 / radius / rate, fade = exp(-decay / rate)
  for (let i = 0, a = level, phase = 0, to = at % n; i < length; i++, a *= fade) {
    phase += turn * (1 + rise * decay * i / rate)
    out[to] += a * sin(phase)
    if (++to === n) to = 0
  }
}

// Bring to a given loudness (root mean square) or to a given peak.
function level(out, loudness) {
  let sum = 0
  for (const v of out) sum += v * v
  return scale(out, loudness / Math.sqrt(sum / out.length))
}
function peak(out, height) {
  let most = 0
  for (const v of out) most = max(most, Math.abs(v))
  return scale(out, height / most)
}
function scale(out, by) {
  for (let i = 0; i < out.length; i++) out[i] *= by
  return out
}
function add(out, by, ...layers) {
  layers.forEach((layer, k) => { for (let i = 0; i < out.length; i++) out[i] += by[k] * layer[i] })
  return out
}

// Jets breaking up on the pond: fine spray, heavier drops, the bubbles that they
// drag under, and the rush of all that is too dense to be told apart.
function fountain(random) {
  const out = silence(14), n = out.length, source = noise(random, n), [spray, drops, wet, rush] = [0, 1, 2, 3].map(() => new Float32Array(n))
  const at = () => Math.floor(random() * n), burst = power => (0.06 + random()) ** power
  for (let i = 0; i < 5200 * 14; i++) tick(spray, source, at(), burst(3), mix(0.0003, 0.0009, random()))
  for (let i = 0; i < 700 * 14; i++) tick(drops, source, at(), burst(3), mix(0.0015, 0.005, random()))
  for (let i = 0; i < 2600 * 14; i++) {
    const radius = 0.00036 / (1 - random() * 0.92)
    bubble(wet, at(), 900 * radius * burst(3), radius)
  }
  const surge = drift(random, n, 5), swell = drift(random, n, 0.6)
  for (let i = 0; i < n; i++) rush[i] = source[(i + 1234) % n] * (1 + 0.22 * surge(i) + 0.14 * swell(i))
  filter(spray, true, ['high', 1900], ['low', 11000])
  filter(drops, true, ['high', 420], ['low', 2600])
  filter(rush, true, ['high', 480], ['low', 2800, 0.5], ['low', 8500])
  return level(add(out, [0.75, 0.9, 1, 0.8], level(spray, 1), level(drops, 1), level(wet, 1), level(rush, 1)), 0.1)
}

// What stands out of that rush close by: single drops and their bubbles.
function patter(random) {
  const seconds = 9, out = silence(seconds), n = out.length, source = noise(random, n), at = () => Math.floor(random() * n)
  for (let i = 0; i < 260 * seconds; i++) tick(out, source, at(), 0.5 * (0.15 + random()) ** 3, mix(0.0003, 0.0013, random()))
  for (let i = 0; i < 380 * seconds; i++) {
    const radius = mix(0.0004, 0.0019, random() ** 1.7)
    bubble(out, at(), 420 * radius * (0.2 + random()) ** 3, radius, mix(0.05, 0.25, random()))
  }
  return level(filter(out, true, ['high', 1100], ['low', 12000]), 0.1)
}

// Ripples running up against the stone rim: each is a soft rush of water that
// leaves a few slow, round bubbles behind.
function lapping(random) {
  const out = silence(12), n = out.length, source = noise(random, n), wash = new Float32Array(n)
  for (let k = 0; k < 40; k++) {
    const at = Math.floor(random() * n), force = mix(0.2, 1, random() ** 2), length = count(mix(0.18, 0.55, random()))
    for (let i = 0; i < length; i++) wash[(at + i) % n] += force * source[(at + i) % n] * sin(PI * Math.sqrt(i / length)) ** 2
    for (let b = 1 + 6 * force * random(); b > 0; b--) bubble(out, at + Math.floor(length * mix(0.2, 1.1, random())), force * mix(0.2, 1, random() ** 2), mix(0.0026, 0.0075, random() ** 1.3), mix(0.03, 0.14, random()))
  }
  filter(wash, true, ['high', 340], ['low', 1500, 0.5])
  return level(add(level(out, 1), [1.1], level(wash, 1)), 0.1)
}

// Petals, leaves and needles touching: crisp ticks in flurries over a hush.
function leaves(random) {
  const seconds = 13, out = silence(seconds), n = out.length, source = noise(random, n), flurry = drift(random, n, 2.2), hush = new Float32Array(n)
  for (let i = 0; i < 2400 * seconds; i++) {
    const at = Math.floor(random() * n)
    if (random() < (0.55 + 0.45 * flurry(at)) ** 2) tick(out, source, at, (0.12 + random()) ** 3, mix(0.0002, 0.0016, random()))
  }
  for (let i = 0; i < n; i++) hush[i] = source[(i + 4321) % n] * (1 + 0.4 * flurry(i))
  filter(out, true, ['high', 1700], ['low', 7800])
  filter(hush, true, ['high', 900], ['low', 4200, 0.5])
  return level(add(level(out, 1), [0.8], level(hush, 1)), 0.1)
}

// Moving air at the ear.
function air(random) {
  const out = noise(random, count(11)), puff = drift(random, out.length, 0.9)
  for (let i = 0; i < out.length; i++) out[i] *= 1 + 0.6 * puff(i)
  return level(filter(out, true, ['high', 70], ['low', 260, 0.5], ['low', 700]), 0.1)
}

// The town beyond the campus: engines too far away to be told apart, and the
// tyres of single cars, which carry a little further.
function town(random) {
  const out = noise(random, count(20)), tyres = noise(random, out.length), pass = drift(random, out.length, 0.2)
  for (let i = 0; i < tyres.length; i++) tyres[i] *= (0.62 + 0.5 * pass(i)) ** 2
  filter(out, true, ['high', 45], ['low', 130, 0.5], ['low', 420])
  filter(tyres, true, ['high', 420], ['low', 1100, 0.5])
  return level(add(level(out, 1), [0.42], level(tyres, 1)), 0.1)
}

// One footfall: the heel lands, the sole rolls over what lies there and the
// toes push off. `modes` are the tones of whatever rings below: hertz, seconds.
const grounds = {
  pavers: { modes: [[104, 0.018, 1], [226, 0.012, 0.8], [415, 0.007, 0.5]], slap: [260, 1500, 0.0055, 1], grit: [150, 2100, 8200, 0.0004, 0.2] },
  stone: { modes: [[122, 0.015, 0.9], [296, 0.01, 0.8], [540, 0.006, 0.5]], slap: [380, 2400, 0.0042, 1], grit: [56, 2500, 9000, 0.00035, 0.15] },
  wood: { modes: [[92, 0.05, 1], [158, 0.042, 0.9], [251, 0.03, 0.7], [408, 0.018, 0.4]], slap: [260, 1500, 0.005, 0.7], grit: [36, 1900, 7000, 0.0004, 0.08] },
  grass: { modes: [[72, 0.03, 0.6], [138, 0.02, 0.4]], slap: [200, 800, 0.014, 0.4], grit: [620, 800, 5200, 0.0008, 0.8], soft: true },
}
function step(random, { modes, slap, grit, soft }, haste) {
  const out = silence(0.45), n = out.length, source = noise(random, n), [flat, rough] = [new Float32Array(n), new Float32Array(n)]
  const heel = 0.012, toe = heel + mix(0.13, 0.065, haste) * mix(0.9, 1.1, random())
  for (const [at, force] of [[heel, 1], [toe, mix(0.36, 0.6, haste) * mix(0.7, 1.2, random())]]) {
    const pitch = mix(0.92, 1.1, random()) * (at > heel ? 1.2 : 1), rise = soft ? 0.007 : 0.0012
    for (const [hertz, seconds, share] of modes) {
      for (let i = count(at), end = min(n, i + count(9 * seconds)); i < end; i++) {
        // The blow gives way a little: every tone falls in the first moments.
        const t = i / rate - at
        out[i] += force * share * (1 - exp(-t / rise)) * exp(-t / seconds) * sin(2 * PI * hertz * pitch * (t + 0.0035 * (1 - exp(-t / 0.007))))
      }
    }
    tick(flat, source, count(at), force * (soft ? 0.6 : 1), slap[2] * mix(0.8, 1.25, random()))
  }
  // Grains and blades give way in two waves, as the weight comes down and as
  // the toes turn, and each wave thins out.
  const [pieces, low, high, seconds] = grit, spread = soft ? 0.085 : 0.05
  for (let k = pieces * mix(0.75, 1.25, random()); k > 0; k--) {
    const first = random() < 0.55, u = random() * random(), at = first ? heel + 0.004 + spread * 1.5 * u : toe + spread * (soft ? 1.7 : 1.9) * (random() + random() - 0.55) * 0.75
    tick(rough, source, max(count(heel), count(at)), (0.05 + random()) ** 3 * (first ? 1 - 0.75 * u : 0.7), seconds * mix(0.5, 2, random()))
  }
  filter(flat, false, ['high', slap[0]], ['low', slap[1]])
  filter(rough, false, ['high', low], ['low', high])
  add(peak(out, 1), [slap[3], grit[4]], peak(flat, 1), peak(rough, 1))
  for (let i = 0; i < count(0.05); i++) out[n - 1 - i] *= i / count(0.05)
  return peak(out, soft ? 0.6 : 1)
}

// Birds. A note glides through its pitches (in kilohertz) while it swells and
// fades; overtones, a fast beat and some breath tell a rasp from a whistle.
function sing(random, notes, { overtones = [1, 0.06], beat = 0, depth = 0, breath = 0 } = {}) {
  const out = silence(max(...notes.map(note => note.at + note.length)) + 0.01)
  for (const { at, length, pitch, loud = 1, attack = 0.2, release = 0.45, growl = depth } of notes) {
    const n = count(length), last = pitch.length - 1, sway = drift(random, n, 30)
    for (let i = 0, phase = random(); i < n; i++) {
      const t = i / n, k = min(last - 1, Math.floor(t * last)), u = t * last - k
      const [a, b, c, d] = [k - 1, k, k + 1, k + 2].map(j => pitch[max(0, min(last, j))])
      const glide = b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)))
      phase += 2 * PI * 1000 * glide * (1 + 0.004 * sway(i)) / rate
      let voice = breath * (2 * random() - 1)
      for (let h = 0; h < overtones.length; h++) voice += overtones[h] * sin((h + 1) * phase)
      const swell = sin(PI / 2 * min(1, t / attack)) ** 2 * cos(PI / 2 * max(0, (t - release) / (1 - release))) ** 2
      out[count(at) + i] += loud * swell * voice * (1 - growl * (0.5 + 0.5 * sin(2 * PI * beat * i / rate)))
    }
  }
  return peak(out, 1)
}
const range = random => (a, b) => mix(a, b, random())
const repeat = (times, gap, notes) => Array.from({ length: Math.round(times) }, (_, i) => notes(i).map(note => ({ ...note, at: note.at + i * gap }))).flat()

const birds = {
  // 박새: clear pairs or triplets, high and low, over and over.
  tit(random) {
    const pick = range(random), high = pick(5.9, 6.6), low = pick(3.9, 4.5), pace = pick(0.35, 0.43)
    if (random() < 0.5) return sing(random, repeat(pick(4, 7), pace, () => [{ at: 0, length: 0.08, pitch: [high, high * 0.985, high * 0.94], loud: 0.75 }, { at: 0.13, length: 0.13, pitch: [low * 0.97, low * 1.02, low] }]))
    return sing(random, repeat(pick(3, 5), pace + 0.12, () => [
      { at: 0, length: 0.06, pitch: [low * 1.2, low * 1.16], loud: 0.7 }, { at: 0.1, length: 0.06, pitch: [low * 1.2, low * 1.16], loud: 0.8 }, { at: 0.2, length: 0.15, pitch: [high * 0.97, high, high * 0.95] },
    ]))
  },
  // 직박구리: loud, squeaky and drawn out, the bird of the cherry blossom.
  bulbul(random) {
    const pick = range(random), base = pick(0.9, 1.1), voice = { overtones: [1, 0.55, 0.3, 0.14, 0.05], beat: pick(70, 95), depth: 0.35, breath: 0.05 }
    const p = (...pitches) => pitches.map(k => k * base * pick(0.97, 1.03)), kind = random()
    if (kind < 0.4) return sing(random, [{ at: 0, length: pick(0.34, 0.5), pitch: p(2.7, 3.7, 4.15, 4.05, 3.1, 2.3), release: 0.6 }], voice)
    if (kind < 0.75) return sing(random, repeat(pick(2, 3.4), pick(0.32, 0.4), i => [{ at: 0, length: pick(0.2, 0.26), pitch: p(3, 3.8, 3.3, 2.4), loud: 1 - 0.12 * i }]), voice)
    return sing(random, repeat(pick(3, 6), pick(0.13, 0.17), () => [{ at: 0, length: pick(0.065, 0.085), pitch: p(3.2, 4.1, 3.2), loud: pick(0.6, 1) }]), voice)
  },
  // 참새: short chirps at odd moments, several birds together.
  sparrow(random) {
    const pick = range(random), notes = []
    for (let at = 0, k = Math.round(pick(4, 9)); k > 0; k--, at += pick(0.13, 0.42)) {
      const base = [0.88, 1, 1.13][Math.floor(3 * random())] * pick(0.96, 1.04)
      notes.push({ at, length: pick(0.055, 0.1), pitch: (random() < 0.6 ? [3.3, 5.1, 4.5, 3] : [5.3, 4.4, 3.5]).map(f => f * base), loud: pick(0.35, 1), attack: 0.15 })
    }
    return sing(random, notes, { overtones: [1, 0.42, 0.16, 0.05], beat: 130, depth: 0.2, breath: 0.05 })
  },
  // 멧비둘기: two growling and two clear low notes, far away.
  dove(random) {
    const pick = range(random), f = pick(0.94, 1.05)
    return sing(random, [
      { at: 0, length: 0.28, pitch: [0.41 * f, 0.47 * f, 0.45 * f], loud: 0.75, growl: 0.85 }, { at: 0.38, length: 0.33, pitch: [0.42 * f, 0.48 * f, 0.45 * f], loud: 0.85, growl: 0.85 },
      { at: 0.86, length: 0.2, pitch: [0.5 * f, 0.53 * f, 0.51 * f] }, { at: 1.15, length: 0.36, pitch: [0.5 * f, 0.515 * f, 0.48 * f], loud: 0.9 },
    ], { overtones: [1, 0.22, 0.09, 0.03], beat: pick(26, 31) })
  },
  // 까치: a dry rattle from the bare planes.
  magpie(random) {
    const pick = range(random), base = pick(1.15, 1.35)
    return filter(sing(random, repeat(pick(4, 9), pick(0.115, 0.14), i => [{ at: 0, length: pick(0.06, 0.078), pitch: [base, base * 1.12, base * 0.92], loud: pick(0.7, 1), attack: 0.12, release: 0.3 }]),
      { overtones: [0.7, 1, 0.9, 0.55, 0.35, 0.2], beat: pick(150, 190), depth: 0.6, breath: 0.9 }), false, ['high', 900], ['low', 5200])
  },
}

// The answer of trunks and house fronts to a sharp sound: a thin, dull tail.
function echo(random) {
  const out = noise(random, count(1.3))
  for (let i = 0; i < out.length; i++) out[i] *= min(1, i / count(0.035)) * exp(-i / rate / 0.19) * (random() < 0.4 ? 1 : 0.25)
  for (const [at, loud] of [[0.21, 0.5], [0.34, 0.36], [0.52, 0.2]]) tick(out, noise(random, count(0.1)), count(at * mix(0.95, 1.05, random())), loud, 0.006)
  // What goes through it comes out about as loud as it went in.
  return level(filter(out, false, ['high', 220], ['low', 3600, 0.5]), 1 / Math.sqrt(out.length))
}

// Yields a name and its channels; the same name again is one more variant.
export function* sounds() {
  const loops = { fountain, patter, lapping }, pairs = { leaves, air, town, echo }
  for (const [name, make] of Object.entries(loops)) yield [name, [make(seeded(name.length * 101))]]
  for (const [name, make] of Object.entries(pairs)) yield [name, [make(seeded(name.length * 211)), make(seeded(name.length * 223))]]
  for (const [name, ground] of Object.entries(grounds)) for (const haste of [0, 1]) for (let k = 0; k < 7; k++) yield [`${name}/${haste}`, [step(seeded(31 * k + 7 * haste + name.length), ground, haste)]]
  for (const [name, bird] of Object.entries(birds)) for (let k = 0; k < 6; k++) yield [name, [bird(seeded(1009 * k + 17 * name.length))]]
}
