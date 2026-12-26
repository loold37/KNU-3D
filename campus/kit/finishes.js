// The one list of surfaces on the campus. A finish is a scan (its name) and a
// colour; geometry.js batch() moves the colour to the vertices, so that all
// parts with the same scan share one material. Works in Node and in browsers.
import * as THREE from 'three'

// name → [tile size in metres, normal strength, projection, shader lines?, picture?].
// Files: public/materials/<picture or name>-{color,normal,surface}.webp, 1024 px, exactly
// like the scans of the plaza: color = linear factor around 0.5, normal =
// OpenGL, surface = R height, G roughness.
// Projection, all in metres and per triangle (`unfold` below does it):
//   ground  from above, x and y of the plan; from the side only where it is steep
//   wall    u along the face, v up the slope: brick courses stay level and as
//           long as they are on a wall of any bearing, shingles follow the pitch
//   turned  the same with u and v exchanged (the scan has its grain across)
// The shader lines run after the roughness has been read. They may use `relief`
// (R of the surface map) and change diffuseColor and roughnessFactor.
const wear = left => /* glsl */`
    diffuseColor.rgb = mix(vec3(.095, .098, .102) * (1.6 * relief + .2), diffuseColor.rgb, 1. - smoothstep(-.09, .09, relief - ${left} - .5 * variation));`
export const surfaces = {
  granite: [0.32, 0.45, 'wall'],
  pavers: [2, 0.65, 'ground'],
  stand: [1.4, 0.45, 'wall'],
  grass: [2.5, 0.8, 'ground'],
  metal: [0.9, 0.16, 'wall'],
  basin: [1.8, 0.62, 'wall'],
  // Lacquered sheet, folded steel, coated aluminium, painted posts: smooth, with a
  // soft shine. The plaza calls the scan of a roller shutter by this name (its
  // boards have the grooves upright); on the campus that is `shutter`, slats level.
  paint: [1.5, 0.3, 'wall', '', 'enamel'],
  shutter: [2, 0.3, 'wall', '', 'paint'],
  // Eight bricks by 24 courses of 200 × 66.7 mm. The joints are mortar, whatever
  // the colour of the brick.
  brick: [1.6, 0.8, 'wall', /* glsl */`
    diffuseColor.rgb = mix(vec3(.30, .28, .25) * (.7 + relief), diffuseColor.rgb, smoothstep(.30, .52, relief));`],
  concrete: [2.4, 0.55, 'wall'],
  plaster: [3, 0.4, 'wall'],
  // Glazed facing tiles, 100 mm square.
  tile: [1.6, 0.55, 'wall', /* glsl */`
    diffuseColor.rgb = mix(vec3(.34, .33, .31), diffuseColor.rgb, smoothstep(.25, .5, relief));`],
  // Split facing tiles of 188 × 150 mm, one right above the other, with dark
  // open joints: halls of the eighties and nineties.
  facing: [1.5, 0.6, 'wall', /* glsl */`
    diffuseColor.rgb = mix(vec3(.052, .045, .043), diffuseColor.rgb, smoothstep(.22, .5, relief));`],
  // The closed coat of a clipped bush or hedge, for forms that are built (a tree
  // of the library has real leaves). Not for lawns, which are `grass`.
  leaves: [1, 0.9, 'wall'],
  // Walls of rough stones of 0.25 to 0.5 m with dark gaps, and of split blocks in courses of
  // 225 mm. Near ones that are seen from the side are better built: kit.rubble, kit.splitWall.
  rubble: [3, 0.9, 'wall'],
  split: [2.7, 0.9, 'wall'],
  // Honed granite slabs of 0.9 × 0.6 m with open joints.
  panel: [3.6, 0.5, 'wall'],
  asphalt: [2, 0.88, 'ground'],
  // Road paint that the wheels have worn off the stones of the asphalt, and one that is half gone.
  worn: [2, 0.88, 'ground', wear(0.6), 'asphalt'],
  faded: [2, 0.88, 'ground', wear(0.5), 'asphalt'],
  gravel: [1.5, 0.9, 'ground'],
  rubber: [1, 0.6, 'ground'],
  // Deck boards of 143 mm that run along u.
  wood: [1, 0.6, 'wall'],
  // Painted waterproofing of a flat roof, with laps every metre.
  roof: [4, 0.6, 'ground'],
  shingle: [2, 0.8, 'wall'],
  // Rows of round clay tiles that run down the slope, 250 mm apart.
  giwa: [2, 1, 'wall'],
}

// The name of the files with its pictures.
export const picture = name => surfaces[name]?.[4] ?? name

const cache = new Map()
// finish('brick', 0x8c4a38): the same pair always gives the same material. Old paint and
// render in the open throw back no more than 60 % of the light; a purer white burns out in the sun.
const white = new THREE.Color(), dull = new Set(['plaster', 'paint', 'panel', 'tile', 'concrete', 'granite'])
function weathered(name, color) {
  white.set(color)
  const most = 0.2126 * white.r + 0.7152 * white.g + 0.0722 * white.b
  return dull.has(name) && most > 0.6 ? white.multiplyScalar(0.6 / most).clone() : color
}
export function finish(name, color = 0xffffff) {
  const key = `${name} ${color}`
  if (!cache.has(key)) cache.set(key, new THREE.MeshStandardMaterial({ name, color: weathered(name, color), ...(name === 'metal' ? { metalness: 0.6, roughness: 0.45 } : {}) }))
  return cache.get(key)
}

// Window glass. The runtime makes one material of all panes and gives it these
// values and something to mirror. The vertex colour is what one sees through
// the pane: a dark room, or a blind close behind it. So it must stay.
export const glazing = { roughness: 0.05, metalness: 0, ior: 2.2, specularColor: 0xc8e2de }
export function glass(color = 0x0a1211) {
  const key = `glass ${color}`
  if (!cache.has(key)) cache.set(key, new THREE.MeshPhysicalMaterial({ name: 'glass', color, ...glazing }))
  return cache.get(key)
}
// A pane that throws back the light, so that nobody sees a room behind it however dark it
// is. The runtime knows it by its colour, in which there is no red at all.
export const mirrorGlass = (color = 0x0a1a28) => glass(color & 0xffff)
// Glass with a coat of metal, as on towers: by day nothing but a mirror of this strength.
// It has neither red nor blue. Its geometry has `userData.panes` and coordinates that count
// the panes, whole numbers at the joints: the runtime draws the joints there, however far
// away, and bulges every pane a little, as sealed ones are.
export const silver = [0.25, 0.352, 0.485]
export const silverGlass = () => glass(0x000a00)
// Quads with this material get their picture from campus/kit/signs.js.
export const printed = new THREE.MeshLambertMaterial({ name: 'sign', transparent: true, depthWrite: false })

// Colours by daylight for the common things, so that zones agree on them.
export const palette = {
  redBrick: finish('brick', 0x895d53), darkBrick: finish('brick', 0x694741), tanBrick: finish('brick', 0xb48f6c), greyBrick: finish('brick', 0x8b867f),
  concrete: finish('concrete', 0xa9a69f), darkConcrete: finish('concrete', 0x85837e),
  white: finish('plaster', 0xd6d4cc), cream: finish('plaster', 0xcfc4ab), grey: finish('plaster', 0xa8a9a7), beige: finish('plaster', 0xbfae92),
  tile: finish('tile', 0xb9b2a4), stone: finish('panel', 0xb7b3aa), darkStone: finish('panel', 0x6d6c6b), granite: finish('granite', 0xb9b7b1),
  asphalt: finish('asphalt', 0x57585a), green: finish('roof', 0x5b7a63), membrane: finish('roof', 0x9a9b98),
  shingle: finish('shingle', 0x5a4a44), giwa: finish('giwa', 0x4a4d50), wood: finish('wood', 0x8a6747), gravel: finish('gravel', 0x9b958a), track: finish('rubber', 0x9b4a3a),
  aluminium: finish('metal', 0xb4b7b9), steel: finish('metal', 0x9a9da0), bronze: finish('paint', 0x4a3a2f), charcoal: finish('paint', 0x33363a), frameWhite: finish('paint', 0xd9dad8),
}

// Metric texture coordinates for a geometry whose triangles share no vertices.
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3()
export function unfold(name, { attributes: { position, uv } }) {
  const [size, , projection] = surfaces[name]
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i)
    n.subVectors(b.fromBufferAttribute(position, i + 1), a).cross(c.fromBufferAttribute(position, i + 2).sub(a)).normalize()
    // Rounding keeps the faces of one plane together and u free of jumps.
    const flat = Math.hypot(n.x, n.z), level = projection === 'ground' ? flat < 0.8 : flat < 0.12
    if (level || !(flat > 0)) { right.set(1, 0, 0); up.set(0, 0, -1) }
    else {
      const turn = Math.round(Math.atan2(n.x, n.z) * 2000) / 2000
      right.set(Math.cos(turn), 0, -Math.sin(turn))
      up.crossVectors(n, right).normalize()
    }
    for (let j = i; j < i + 3; j++) {
      a.fromBufferAttribute(position, j)
      const u = a.dot(right) / size, v = a.dot(up) / size
      projection === 'turned' ? uv.setXY(j, v, -u) : name === 'pavers' && level ? uv.setXY(j, -v, u) : uv.setXY(j, u, v)
    }
  }
}
