// Brings the compiled zones of public/zones into the scene: all of them in a
// simple shape with their light in the colours, those around the walker in full
// with lightmaps. Everything that takes time happens in workers, or in small
// turns between two frames.
import * as THREE from 'three'
import { at } from '../../address.js'
import { barriers, inside, nearest, points, walk } from '../../layout.js'
import { bakeLight, captureSides, lightmap } from '../../lighting.js'
import { dressFinish } from '../../materials.js'
import { felled } from '../ground/terrain.js'
import { glazing, surfaces } from '../kit/finishes.js'
import { allowance, choose, weight } from './budget.js'
import { floor, groundHeight, landing, level, openPlaza, passable, stands, yards } from './footing.js'
import { findZones } from './find.js'
import { createLoader } from './loader.js'
import { createPonds } from './ponds.js'
import { drawSigns } from './signs.js'

const { clamp } = THREE.MathUtils
export { felled, level }

// The files that every zone needs from the start. Asking for them can begin while
// the page still prepares its materials. A folder with trial bakes needs to hold
// only some of the zones: the others come from the usual place.
export async function openZones({ base, zones }) {
  if (base !== at('zones')) {
    // Workers would look for a relative path beside themselves.
    base = new URL(base, location.href).href
    const own = new Map(zones.map(zone => [zone.id, zone])), usual = await findZones(), rest = usual?.zones ?? []
    zones = [...rest.map(zone => own.get(zone.id) ?? { ...zone, base: usual.base }), ...zones.filter(({ id }) => !rest.some(zone => zone.id === id))]
  }
  const ask = createLoader(), failed = (id, what) => error => { console.warn(`구역 ${id} ${what}: ${error.message}`); return null }
  return { ask, failed, zones: zones.map(entry => {
    const { id, stamp = '', background, polygon, base: from = base } = entry, loop = points(polygon), url = name => `${from}/${id}/${name}?${stamp}`
    const get = (task, name = `${task}.bin`) => ask({ task, url: url(name) }).catch(failed(id, name)), nothing = Promise.resolve(null)
    const info = get('zone', 'zone.json')
    const files = Promise.all([info, get('far'), background ? nothing : get('walk'), background ? nothing : get('walls'), get('trees'), background ? info.then(info => (info?.city ? get('far', 'city.bin') : null)) : nothing])
    return { ...entry, loop, edge: [...loop, loop[0]], url, files, share: { value: 0 }, state: 'far', wanted: false }
  }) }
}

export async function createCampus({ renderer, scene, camera, scans, trees, light, opened, water, reach = 150, budget = allowance(navigator.deviceMemory), without = [] }) {
  const { zones, ask, failed } = await opened, group = new THREE.Group(), flicker = { value: 0 }, pmrem = new THREE.PMREMGenerator(renderer)
  scene.add(group)

  // Near and far models change places behind a veil of noise that is different
  // in every frame. FADE is only set for that while, because a shader that may
  // discard costs more.
  const veil = (share, near) => shader => {
    Object.assign(shader.uniforms, { share, flicker })
    shader.fragmentShader = `#ifdef FADE\n uniform float share, flicker;\n#endif\n${shader.fragmentShader}`.replace('#include <clipping_planes_fragment>', /* glsl */`
      #ifdef FADE
        if (fract(52.9829189 * fract(dot(gl_FragCoord.xy + flicker * 5.588238, vec2(.06711056, .00583715)))) ${near ? '>=' : '<'} share) discard;
      #endif
      #include <clipping_planes_fragment>`)
  }
  const plainly = (share, name) => {
    const material = new THREE.MeshBasicMaterial({ vertexColors: true })
    material.defines = {}
    // `bounce` is the share of reflected light in the colour of a vertex.
    material.onBeforeCompile = shader => {
      shader.uniforms.reflected = light.bounce
      shader.vertexShader = `attribute float bounce; uniform float reflected;\n${shader.vertexShader}`.replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb *= 1. - bounce * (1. - reflected);')
      veil(share, false)(shader)
    }
    material.customProgramCacheKey = () => name
    return material
  }
  const still = plainly({ value: 0 }, 'far')
  // The blocks of the city get rows of dark panes, a storey apart, which fade into
  // their mean where they would be smaller than a few pixels.
  const city = plainly({ value: 0 }, 'city'), { onBeforeCompile } = city
  city.onBeforeCompile = shader => {
    onBeforeCompile(shader)
    shader.vertexShader = `varying vec3 wallAt;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n wallAt = position;')
    shader.fragmentShader = `varying vec3 wallAt;\n${shader.fragmentShader}`.replace('#include <color_fragment>', /* glsl */`
      #include <color_fragment>
      vec3 face = normalize(cross(dFdx(wallAt), dFdy(wallAt)));
      if (abs(face.y) < .3) {
        vec2 at = vec2(dot(wallAt, normalize(vec3(face.z, 0., -face.x))) / 3.4, wallAt.y / 3.2), blur = fwidth(at) + .04, off = abs(fract(at) - .5);
        vec2 pane = smoothstep(vec2(.29, .24) + blur, vec2(.29, .24) - blur, off);
        float share = mix(pane.x * pane.y, .278, smoothstep(.25, .6, max(blur.x, blur.y)));
        diffuseColor.rgb *= 1. - .72 * share;
      }`)
  }

  // Behind every pane lies a room: side walls and distance shade it, its ceiling
  // is a little brighter than its floor. The colour of the vertices is the
  // darkness of that room; pale ones are blinds, which hide it.
  const rooms = shader => {
    shader.vertexShader = `varying vec3 paneAt, paneOut;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n paneAt = position; paneOut = normal;')
    shader.fragmentShader = `varying vec3 paneAt, paneOut;\n${shader.fragmentShader}`.replace('#include <color_fragment>', /* glsl */`
      #include <color_fragment>
      vec3 ray = normalize(paneAt - cameraPosition), side = normalize(vec3(paneOut.z, 1e-4, -paneOut.x));
      float width = 4.4, place = dot(paneAt, side), across = dot(ray, side), inwards = max(.05, -dot(ray, normalize(paneOut)));
      vec2 cell = floor(vec2(place / width, paneAt.y / 3.7));
      float dice = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453), wall = place - cell.x * width;
      float depth = min(6.5, (across > 0. ? width - wall : wall) / max(abs(across), .001) * inwards);
      // Without any red it is mirror glass (kit.mirrorGlass), which shows no room.
      float dark = step(1e-5, diffuseColor.r) * (1. - smoothstep(.02, .06, dot(diffuseColor.rgb, vec3(.3, .6, .1))));
      diffuseColor.rgb += dark * vec3(.062, .056, .047) * exp(-.33 * depth) * (.35 + 1.1 * dice) * (1. + 1.2 * smoothstep(0., .5, ray.y));`)
  }
  const pane = (maps, share, envMap) => {
    const material = new THREE.MeshPhysicalMaterial({ name: 'glass', vertexColors: true, ...glazing, envMap, userData: { local: true } }), hide = veil(share, true)
    bakeLight(material, maps, light, '-pane', shader => { rooms(shader); hide(shader) })
    return material
  }
  const dress = (name, maps, share) => {
    const material = dressFinish(name, scans)
    bakeLight(material, maps, light, '-zone', veil(share, true))
    return material
  }
  const printed = (map, maps, share) => {
    const material = new THREE.MeshLambertMaterial({ name: '', map, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
    bakeLight(material, maps, light, '-sign', veil(share, true))
    return material
  }

  // Turns wait here for their frame. Several small ones share a frame, but what
  // goes to the graphics card is spread out.
  const turns = []
  const turn = job => new Promise((resolve, reject) => turns.push(() => { try { resolve(job()) } catch (error) { reject(error) } }))
  function work(time = 2.5, most = 3) {
    const until = performance.now() + time
    for (let n = 0; n < most && turns.length && performance.now() < until; n++) turns.shift()()
  }

  // Shaders are translated in the background, both of each kind, before anything
  // needs them. What is drawn first (`last`) comes last. The target only says
  // that the picture is a linear one, as all of them are here.
  const stage = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
  const veiled = ({ defines }, on) => { on ? defines.FADE = '' : delete defines.FADE }
  async function prepare(mesh, last, when = turn) {
    for (const on of [!last, last]) await when(() => {
      veiled(mesh.material, on)
      mesh.material.needsUpdate = true
      renderer.setRenderTarget(stage)
      const ready = renderer.compileAsync(mesh, camera, scene)
      renderer.setRenderTarget(null)
      return ready
    })
  }

  const geometryOf = ({ position, normal, color, bounce, uv, uv1, index, sphere }) => {
    const geometry = new THREE.BufferGeometry(), size = color.length / (position.length / 3)
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
    if (uv1) geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true))
    else geometry.setAttribute('bounce', new THREE.BufferAttribute(bounce ?? new Uint8Array(position.length / 3), 1, true))
    geometry.setAttribute('color', new THREE.BufferAttribute(color, size, color instanceof Uint16Array))
    if (uv) geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    if (uv1) geometry.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2, true))
    geometry.setIndex(new THREE.BufferAttribute(index, 1))
    if (sphere) geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(...sphere), sphere[3])
    else geometry.computeBoundingSphere()
    return geometry
  }

  // Whatever one can walk on, see from afar or run into comes first, for all zones.
  await Promise.all(zones.map(async zone => {
    const [info, far, ground, walls, woods, houses] = await zone.files
    delete zone.files
    Object.assign(zone, { info, woods, bytes: weight(info?.atlas) })
    if (ground?.nx) floor.add(zone.id, ground)
    if (walls) {
      barriers(walls)
      zone.walls = walls
    }
    if (far?.index.length) {
      const geometry = geometryOf(far)
      zone.far = new THREE.Mesh(geometry, plainly(zone.share, 'far'))
      zone.far.layers.set(1)
      // Mirrors and polished things always show the simple model.
      zone.echo = new THREE.Mesh(geometry, still)
      zone.echo.layers.set(2)
      group.add(zone.far, zone.echo)
    }
    // The city further out, which no mirror shows.
    if (houses?.index.length) {
      const blocks = new THREE.Mesh(geometryOf(houses), city)
      blocks.layers.set(1)
      group.add(blocks)
    }
  }))
  // Trees need the ground of all zones, because some stand on the border.
  for (const zone of zones) {
    const rows = zone.info?.trees ?? [], { counts = [], light: bytes } = zone.woods ?? {}, first = []
    counts.reduce((sum, n, i) => (first[i] = sum, sum + n), 0)
    try { trees.add(zone.id, rows.map(([name, x, y, turn, scale, own, base]) => [name, x, y, turn, scale, base, first[own] ?? -1]), bytes) } catch (error) { failed(zone.id, '나무')(error) }
    delete zone.woods
  }
  openPlaza()
  // The pond of the plaza has water of its own.
  const ponds = zones.flatMap(({ info }) => info?.ponds ?? [])
  if (ponds.length) group.add(createPonds(ponds, { ...water, environment: light.environment }))
  const [first] = zones.filter(zone => zone.far)
  if (first) await prepare(first.far, false, job => job())

  const maps = ['direct', 'skylight', 'indirect']
  // Sets aside the memory for a picture first; then its strips move in, one at a
  // time. `look` holds the settings of the texture, `list` takes it in at once.
  async function hang({ width, height, rows, strips }, look, list) {
    const texture = look(new THREE.DataTexture(null, width, height))
    list.push(texture)
    texture.magFilter = THREE.LinearFilter
    texture.source.dataReady = false
    texture.needsUpdate = true
    await turn(() => renderer.initTexture(texture))
    for (const [i, strip] of strips.entries()) await turn(() => {
      const source = new THREE.Texture(strip)
      texture.mipmapsAutoUpdate = i === strips.length - 1
      renderer.copyTextureToTexture(source, texture, null, new THREE.Vector2(0, i * rows))
      source.dispose()
      strip.close()
    })
    return texture
  }
  const picture = async (zone, name) => hang(await ask({ task: 'picture', url: zone.url(zone.info?.maps?.[name] ?? `${name}.png`) }), lightmap, zone.pictures)
  const poster = texture => Object.assign(texture, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 })

  // One look around from in front of the largest fronts of glass, and from the other side of a
  // house as well: a street front would else show the yard behind it.
  async function mirror(zone, pieces) {
    const { spots } = zone
    for (const { facade } of pieces.toSorted((a, b) => (b.facade?.area ?? 0) - (a.facade?.area ?? 0))) {
      if (!facade || spots.length === 4 || facade.area < 6 || spots.some(s => Math.hypot(s.x - facade.x, s.z - facade.z) < (s.nx * facade.nx + s.nz * facade.nz > 0.3 ? 35 : 8))) continue
      for (const away of [8, 5, 3, 1.5]) {
        const x = facade.x + away * facade.nx, z = facade.z + away * facade.nz, h = floor.height(x, -z)
        if (h !== h && away > 1.5) continue
        spots.push({ x, y: clamp(facade.y, (h === h ? h : facade.y) + 1.8, (h === h ? h : facade.y) + 9), z, nx: facade.nx, nz: facade.nz })
        break
      }
    }
    for (const spot of spots) {
      const sides = captureSides(renderer, scene, trees, new THREE.Vector3(spot.x, spot.y, spot.z), 512, 1200)
      for (let step = {}; !step.done;) step = await turn(() => {
        const shown = without.map(object => object.visible)
        for (const object of without) object.visible = false
        const step = sides.next()
        without.forEach((object, i) => { object.visible = shown[i] })
        if (step.done) {
          spot.target = pmrem.fromCubemap(step.value.texture)
          step.value.dispose()
        }
        return step
      })
    }
  }

  // All that arrives is noted in the zone at once, so that leave() can clear it
  // away again, also when something else is missing.
  async function approach(zone) {
    const near = new THREE.Group(), materials = new Map(), spots = []
    Object.assign(zone, { state: 'loading', near, materials, spots, pictures: [], meshes: [] })
    const files = await Promise.allSettled([ask({ task: 'near', url: zone.url('near.bin'), sizes: Object.fromEntries(Object.entries(surfaces).map(([name, [size]]) => [name, size])) }), ...maps.map(name => picture(zone, name))])
    for (const { reason } of files) if (reason) throw reason
    const [pieces, ...pictures] = files.map(file => file.value), light = Object.fromEntries(maps.map((name, i) => [name, pictures[i]])), { share } = zone
    await mirror(zone, pieces.filter(p => p.name === 'glass'))
    const signs = pieces.find(p => p.name === 'sign'), sheet = signs && zone.info?.signs?.length ? await drawSigns(zone.info.signs, signs).then(sheet => hang(sheet, poster, zone.pictures)).catch(failed(zone.id, '표지')) : null
    const materialOf = ({ name, facade, sphere: [x, , z] }) => {
      // The nearest spot, but rather one some way off whose glass looks the same way.
      const gap = s => Math.hypot(s.x - x, s.z - z) + 45 * (1 - (facade ? s.nx * facade.nx + s.nz * facade.nz : 1))
      const spot = name === 'glass' ? spots.toSorted((a, b) => gap(a) - gap(b))[0] : null, key = spot ? `glass ${spots.indexOf(spot)}` : name
      if (!materials.has(key)) {
        const material = name === 'glass' ? pane(light, share, spot?.target.texture) : name === 'sign' ? printed(sheet, light, share) : dress(name, light, share)
        material.defines ??= {}
        materials.set(key, material)
      }
      return materials.get(key)
    }
    const meshes = zone.meshes = pieces.filter(piece => piece.name !== 'sign' || sheet).map(piece => {
      const mesh = new THREE.Mesh(geometryOf(piece), materialOf(piece))
      mesh.layers.set(1)
      mesh.renderOrder = piece.name === 'sign' ? 0.2 : 0
      // Drawn with nothing in it, a mesh is sent to the graphics card.
      mesh.geometry.setDrawRange(0, 0)
      mesh.frustumCulled = false
      return mesh
    })
    await Promise.all([...materials.values()].map(material => prepare(meshes.find(mesh => mesh.material === material), true)))
    group.add(near)
    for (const mesh of meshes) await turn(() => { near.add(mesh) })
    for (const mesh of near.children) {
      mesh.geometry.setDrawRange(0, Infinity)
      mesh.frustumCulled = true
    }
    near.visible = false
    zone.state = 'ready'
    zone.misses = 0
  }
  function leave(zone) {
    group.remove(zone.near)
    for (const { geometry } of zone.meshes) geometry.dispose()
    for (const material of zone.materials.values()) material.dispose()
    for (const texture of zone.pictures) texture.dispose()
    for (const { target } of zone.spots) target?.dispose()
    zone.near = zone.materials = zone.pictures = zone.spots = zone.meshes = null
    zone.state = 'far'
  }

  // FADE on or off for both models of a zone, and which of them are drawn.
  function show(zone) {
    const { near, far, share: { value }, materials } = zone, between = value > 0 && value < 1
    if (near) near.visible = value > 0
    if (far) far.visible = value < 1
    for (const material of [far?.material, ...value > 0 ? materials.values() : []]) {
      if (!material || 'FADE' in material.defines === between) continue
      veiled(material, between)
      material.needsUpdate = true
    }
  }

  // The worker has tried each file several times, but the network may come back.
  function miss(zone, error) {
    failed(zone.id, '상세 모델')(error)
    leave(zone)
    zone.misses = (zone.misses ?? 0) + 1
    zone.rest = performance.now() + 1000 * Math.min(300, 5 * 3 ** zone.misses)
  }

  let settled = false, busy = 0
  const away = (zone, x, y) => (inside(zone.loop, x, y) ? 0 : nearest(zone.edge, x, y).gap)
  return {
    group, zones, floor, groundHeight, trees,
    get settled() { return settled },
    get budget() { return budget },
    set budget(bytes) { budget = bytes },
    // After a jump nothing is settled before the next frame has looked around.
    jump() { settled = false },
    walk: (position, delta) => walk(position, delta, passable),
    underfoot: (x, y) => floor.underfoot(x, y),
    // Where to set foot when leaving a view: right there or, from up in the air,
    // where the visit of that zone begins, or else on the ground below.
    land({ x, y, bearing, id }, aloft) {
      const { spawn } = zones.find(zone => id.startsWith(`${zone.id}-`))?.info ?? {}
      if (!aloft && stands(x, y)) return { x, y, bearing }
      if (spawn && stands(spawn[0], spawn[1])) return { x: spawn[0], y: spawn[1], bearing: spawn[2] ?? bearing, pitch: 0 }
      const spot = landing(x, y, zones.flatMap(({ walls }) => (walls ? yards(walls) : [])))
      return spot && { ...spot, bearing, pitch: 0 }
    },
    zoneAt: (x, y) => zones.find(zone => !zone.background && inside(zone.loop, x, y)) ?? null,
    views: zones.flatMap(({ id, name, info }) => {
      const views = info?.views?.length ? info.views : info?.spawn ? [{ name: '입구', x: info.spawn[0], y: info.spawn[1], bearing: info.spawn[2] }] : []
      return views.map((view, i) => ({ id: `${id}-${i + 1}`, zone: name, pitch: 0, ...view }))
    }),
    // Behind the loading screen, where nobody sees a frame take long: what stands
    // right around the first place.
    async arrive(view, within = 60) {
      const usual = reach
      reach = within
      do {
        this.update(view, 1, 40, 99)
        await new Promise(done => setTimeout(done))
      } while (!settled)
      reach = usual
    },
    update(view, dt, ...effort) {
      const x = view.position.x, y = -view.position.z, now = performance.now()
      flicker.value = (flicker.value + 1) % 64
      for (const zone of zones) {
        zone.gap = away(zone, x, y)
        zone.shown = zone.share.value > 0
        zone.barred = zone.background || zone.rest > now
      }
      const { load, drop } = choose(zones, reach, budget)
      drop.forEach(leave)
      for (const zone of load) {
        if (busy === 2) break
        busy++
        approach(zone).catch(error => miss(zone, error)).finally(() => busy--)
      }
      work(...effort)
      let moving = false
      for (const zone of zones) {
        const goal = Number(zone.wanted && zone.state === 'ready'), { share } = zone
        if (share.value !== goal) {
          share.value = clamp(share.value + Math.sign(goal - share.value) * dt / 0.7, 0, 1)
          show(zone)
          moving = true
        }
      }
      settled = !moving && !turns.length && zones.every(zone => !zone.wanted || zone.state === 'ready')
    },
  }
}
