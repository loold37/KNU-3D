import { terrain } from './ground.js'
import { fountain, jetRings, pond, waterLevel } from './layout.js'
import { grove } from './planting.js'
import { rate } from './sound/synth.js'
import { gust } from './wind.js'

const { PI, cos, exp, floor, hypot, max, min, random, sin, sqrt } = Math
const between = ([a, b]) => a + (b - a) * random()

// How loud a crown of each kind rustles: needles hiss, bare twigs hardly do.
const rustle = { cherry: 0.6, pine: 1.1, cedar: 0.9, redwood: 0.8, zelkova: 0.35, plane: 0.2, hedge: 0.5, shrub: 0.1, brush: 0.15 }
const crowns = grove.filter(([name]) => rustle[name.slice(0, -1)]).map(([name, x, y, , scale]) => {
  const low = /hedge|shrub|brush/.test(name)
  return { name, x, y, power: (rustle[name.slice(0, -1)] * scale) ** 2, height: terrain(x, y) + (low ? 0.6 : 5 * scale) }
})

// Where a bird sits and how far from the walker; its loudness one metre away;
// seconds between calls, calls in a row and seconds of rest after them.
const flock = {
  bulbul: { perch: /cherry|zelkova/, near: 9, far: 46, loud: 2.2, gap: [1.6, 5], bout: [3, 9], rest: [4, 20] },
  sparrow: { perch: /pine1|cherry|brush1/, near: 7, far: 32, loud: 0.8, gap: [0.6, 2.6], bout: [4, 14], rest: [5, 24] },
  tit: { perch: /cherry|pine|zelkova/, near: 14, far: 60, loud: 1.4, gap: [2.6, 5.5], bout: [4, 9], rest: [10, 40] },
  magpie: { perch: /plane|zelkova|cedar/, near: 28, far: 90, loud: 3, gap: [1.4, 4.5], bout: [1, 4], rest: [18, 60] },
  dove: { perch: /pine0|redwood|cedar/, near: 34, far: 110, loud: 1.6, gap: [2.1, 2.5], bout: [5, 10], rest: [25, 70] },
}

// The whole soundscape on one audio context. `kit` maps each name to its
// variants, and each of those is a list of channels.
export function compose(context, kit) {
  const buffers = Object.fromEntries(Object.entries(kit).map(([name, variants]) => [name, variants.map(channels => {
    const buffer = new AudioBuffer({ length: channels[0].length, numberOfChannels: channels.length, sampleRate: rate })
    channels.forEach((data, i) => buffer.copyToChannel(data, i))
    return buffer
  })]))
  const connect = (...nodes) => nodes.reduce((from, to) => (from.connect(to), to))
  const level = gain => new GainNode(context, { gain })
  const dull = frequency => new BiquadFilterNode(context, { frequency, Q: -3 })
  const spot = (x, y, height, refDistance, panningModel = 'HRTF') => new PannerNode(context, { panningModel, refDistance, positionX: x, positionY: height, positionZ: -y })
  const play = (buffer, playbackRate = 1, loop = false, from = 0) => {
    const source = new AudioBufferSourceNode(context, { buffer, playbackRate, loop })
    source.start(0, from * buffer.duration)
    return source
  }
  const loop = (name, speed, from) => play(buffers[name][0], speed, true, from)
  const glide = (param, value, seconds = 0.1) => param.setTargetAtTime(value, context.currentTime, seconds)

  const master = level(0), mix = level(1.33), hall = new ConvolverNode(context, { buffer: buffers.echo[0], disableNormalization: true })
  connect(mix, master, new DynamicsCompressorNode(context, { threshold: -10, knee: 6, ratio: 12, attack: 0.002, release: 0.2 }), context.destination)
  connect(hall, mix)

  // The outer ring of splashes, which drowns the inner one, sounds from eight
  // places. They share one loop but run at different speeds, so that together
  // they never repeat. Every other one goes without the filtering of the outer
  // ear, which would dull loudspeakers.
  const water = level(0), [{ impact }] = jetRings
  connect(water, mix)
  const splashes = Array.from({ length: 8 }, (_, i) => {
    const a = (i + 0.5) * PI / 4, x = fountain.x + impact * cos(a), y = fountain.y + impact * sin(a), veil = dull(12000)
    connect(loop('fountain', 0.93 + 0.019 * i, i / 8), veil, spot(x, y, waterLevel + 0.3, 7, i % 2 ? 'HRTF' : 'equalpower'), water)
    return { x, y, veil }
  })
  // Close by, single drops stand out from the nearest part of the ring.
  const drops = spot(0, 0, waterLevel + 0.3, 7)
  drops.rolloffFactor = 2.2
  connect(loop('patter'), level(0.5), drops, water)
  // Ripples lap against the rim wherever the walker comes close to it.
  const brink = spot(0, 0, waterLevel, 1.5), ripples = level(0)
  connect(loop('lapping'), ripples, brink, mix)

  const split = new ChannelSplitterNode(context, { numberOfOutputs: 2 }), join = new ChannelMergerNode(context, { numberOfInputs: 2 })
  const sides = [0, 1].map(i => {
    const side = level(0)
    split.connect(side, i)
    side.connect(join, 0, i)
    return side
  })
  connect(loop('leaves'), split)
  connect(join, mix)
  const air = level(0)
  connect(loop('air'), air, mix)
  connect(loop('town'), level(0.085), mix)
  const feet = level(1)
  connect(feet, mix)
  connect(feet, level(0.12), hall)

  const singers = Object.entries(flock).map(([name, habit]) => ({ name, habit, calls: 0, next: context.currentTime + 1 + random() * habit.rest[0] }))
  // A bird that the walker comes close to has flown when it is due to sing.
  function sing(singer, eye) {
    const { name, habit } = singer, away = ({ x, y, height }) => hypot(x - eye.x, y + eye.z, height - eye.y)
    if (!singer.calls || !singer.perch || away(singer.perch) < 0.7 * habit.near) {
      const perches = crowns.filter(c => habit.perch.test(c.name) && away(c) > habit.near && away(c) < habit.far)
      singer.perch = perches[floor(random() * perches.length)]
      singer.calls = Math.round(between(habit.bout))
    }
    singer.calls--
    singer.next = context.currentTime + between(singer.calls ? habit.gap : habit.rest)
    if (!singer.perch) return
    const { x, y, height } = singer.perch, d = away(singer.perch), variants = buffers[name]
    const voice = level(habit.loud * between([0.55, 1])), call = play(variants[floor(random() * variants.length)], between([0.97, 1.03]))
    connect(call, dull(1500 + 15000 * exp(-d / 50)), voice, spot(x + between([-1, 1]), y + between([-1, 1]), height, 1), mix)
    // The further away, the greater the part that comes by way of trunks and walls.
    connect(voice, level(0.08 / sqrt(d)), hall)
    singer.next += call.buffer.duration
  }

  const { listener } = context
  let side = 1, last = -1, wait = 0
  return {
    master, mix,
    // `eye`: the camera that is drawn, with its matrix up to date.
    update(eye, running, time, dt) {
      const m = eye.matrixWorld.elements, place = { x: m[12], y: m[13], z: m[14] }
      if (listener.forwardX) {
        for (const [key, value] of Object.entries({ positionX: m[12], positionY: m[13], positionZ: m[14], forwardX: -m[8], forwardY: -m[9], forwardZ: -m[10], upX: m[4], upY: m[5], upZ: m[6] })) listener[key].value = value
      } else {
        listener.setPosition(m[12], m[13], m[14])
        listener.setOrientation(-m[8], -m[9], -m[10], m[4], m[5], m[6])
      }
      if ((wait -= dt) > 0) return
      wait = 0.05
      glide(water.gain, running ? 0.42 : 0, running ? 0.4 : 0.14)
      // Air swallows the high notes first; a little more so than in truth.
      for (const { x, y, veil } of splashes) glide(veil.frequency, 1000 + 17500 * exp(-max(0, hypot(x - place.x, y + place.z) - 7) / 27))
      const [east, north] = [place.x - fountain.x, -place.z - fountain.y], reach = impact / max(impact, hypot(east, north))
      glide(drops.positionX, fountain.x + east * reach)
      glide(drops.positionZ, -fountain.y - north * reach)
      let rim = pond[0], gap = Infinity
      for (const p of pond) {
        const d = hypot(p.x - place.x, p.y + place.z)
        if (d < gap) [rim, gap] = [p, d]
      }
      glide(brink.positionX, rim.x)
      glide(brink.positionZ, -rim.y)
      glide(ripples.gain, running ? 0.2 : 0.11, 0.8)
      const wind = max(0.1, gust(time)), power = [0, 0]
      for (const { x, y, height, power: own } of crowns) {
        const dx = x - place.x, dz = -y - place.z, flat = hypot(dx, dz), share = own * 9 / (flat ** 2 + (height - place.y) ** 2 + 9)
        const right = 0.42 * (dx * m[0] + dz * m[2]) / (flat + 1)
        power[0] += share * (0.5 - right)
        power[1] += share * (0.5 + right)
      }
      sides.forEach(({ gain }, i) => glide(gain, 0.15 * sqrt(power[i]) * wind ** 1.3, 0.15))
      glide(air.gain, 0.085 * wind ** 1.7, 0.2)
      for (const singer of singers) if (context.currentTime > singer.next) sing(singer, place)
    },
    step(ground, haste) {
      const variants = buffers[`${ground}/${Number(haste > 0.5)}`]
      last = (last + 1 + floor(random() * (variants.length - 1))) % variants.length
      side = -side
      connect(play(variants[last], between([0.93, 1.07])), level(between([0.8, 1.1]) * (0.26 + 0.13 * haste)), new StereoPannerNode(context, { pan: 0.1 * side }), feet)
    },
  }
}

// Synthesis runs beside the page from the start; the sound itself begins with
// the first click or key, as browsers demand.
export function createSound() {
  const kit = {}, worker = new Worker(new URL('./sound/worker.js', import.meta.url), { type: 'module' })
  const ready = new Promise((resolve, reject) => {
    worker.onerror = reject
    worker.onmessage = ({ data }) => {
      if (data) return void (kit[data[0]] ??= []).push(data[1])
      worker.terminate()
      resolve(kit)
    }
  }).catch(error => console.warn('소리를 만들지 못했습니다.', error.message))
  let context, scape, on = true, volume = 0.8, pause
  function settle() {
    if (!context) return
    const audible = on && !document.hidden
    clearTimeout(pause)
    if (audible) context.resume()
    else pause = setTimeout(() => context.suspend(), 300)
    scape?.master.gain.setTargetAtTime(audible ? volume ** 2 : 0, context.currentTime, audible ? 0.5 : 0.05)
  }
  async function begin() {
    if (context) return void (context.state === 'suspended' && settle())
    context = new AudioContext({ sampleRate: rate })
    if (!await ready) return
    scape = compose(context, kit)
    settle()
  }
  for (const event of ['pointerdown', 'keydown']) window.addEventListener(event, begin)
  document.addEventListener('visibilitychange', settle)
  return {
    update: (...now) => scape?.update(...now),
    step: (...how) => scape?.step(...how),
    set on(value) {
      on = value
      settle()
    },
    set volume(value) {
      volume = value
      settle()
    },
  }
}
