import * as THREE from 'three'
import { batch, mesh, place } from './geometry.js'
import { fountain, jetRings, waterLevel } from './layout.js'
import { captureAround, lightWater } from './lighting.js'
import { applyScan, shadeScan } from './materials.js'
import { particles } from './post.js'

// Every jet: which way from the centre, where it rises and lands, how high it goes.
function jetPaths() {
  THREE.MathUtils.seededRandom(73)
  return jetRings.flatMap(({ count, source, impact, peak, offset }) => Array.from({ length: count }, (_, i) => {
    const a = i * 2 * Math.PI / count + offset
    return { x: Math.cos(a), z: Math.sin(a), source, impact, peak: peak * (0.93 + THREE.MathUtils.seededRandom() * 0.14) }
  }))
}

// Brass nozzles lean the way their jets go and end a hand above the water (04).
function createNozzles(envMap) {
  const paths = jetPaths(), profile = [[0, -0.06], [0.018, -0.045], [0.024, -0.01], [0.022, 0.015], [0.012, 0.03], [0.011, 0.115], [0, 0.115]]
  const brass = new THREE.MeshStandardMaterial({ color: 0xa87a45, metalness: 0.75, roughness: 0.45, envMap })
  const nozzles = new THREE.InstancedMesh(new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)), 10), brass, paths.length)
  const nozzle = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), course = new THREE.Vector3()
  paths.forEach(({ x, z, source, impact, peak }, i) => {
    nozzle.position.set(x * source, 0, z * source)
    nozzle.quaternion.setFromUnitVectors(up, course.set(x * (impact - source), 4 * peak, z * (impact - source)).normalize())
    nozzle.updateMatrix()
    nozzles.setMatrixAt(i, nozzle.matrix)
  })
  nozzles.receiveShadow = true
  return nozzles
}

export function createSculpture(renderer, scene, scans, trees) {
  // A single local probe for the polished metal, before adding the moving water.
  const envMap = captureAround(renderer, scene, trees, new THREE.Vector3(fountain.x, waterLevel + 3.83, -fountain.y), 128)
  const metal = new THREE.MeshStandardMaterial({
    name: 'metal', color: 0x62615b, metalness: 0.86, roughness: 1.2, envMap, userData: { local: true },
  })
  const sphere = metal.clone()
  sphere.roughness = 0.74
  const sculpture = sculptureModel(metal, sphere)
  for (const mesh of sculpture.children) {
    applyScan(mesh, scans)
    mesh.material.onBeforeCompile = shader => shadeScan(shader, 'metal', scans)
  }
  return sculpture.add(createNozzles(envMap))
}

export function sculptureModel(metal, sphere) {
  const sculpture = new THREE.Group()
  const profile = [
    [0.53, -1.25], [0.53, 0.13], [0.62, 0.2], [0.62, 0.32], [0.45, 0.4],
    [0.49, 0.58], [0.7, 0.82], [1.06, 0.98], [1.51, 1.03], [1.57, 1.09],
    [1.57, 1.17], [1.52, 1.2], [0.98, 1.2], [0.87, 1.26], [0.82, 1.38],
    [0.61, 1.46], [0.34, 1.54], [0, 1.54],
  ]
  mesh(sculpture, new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)), 64), metal)
  for (let i = 0; i < 6; i++) {
    const support = place(sculpture, new THREE.Group(), 0, 0, 0, i * 60)
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.74, 1.36, 0), new THREE.Vector3(0.48, 2.1, 0),
      new THREE.Vector3(0.27, 3.05, 0), new THREE.Vector3(0.24, 3.53, 0),
    ])
    mesh(support, new THREE.TubeGeometry(curve, 14, 0.057, 8), metal)
  }
  mesh(sculpture, new THREE.CylinderGeometry(0.33, 0.25, 0.16, 32), metal, 0, 0, 3.4)
  mesh(sculpture, new THREE.SphereGeometry(0.48, 48, 32), sphere, 0, 0, 3.83)
  batch(sculpture)
  sculpture.position.set(fountain.x, waterLevel, -fountain.y)
  return sculpture
}

// Both the coherent jet and the separated drops use the same ballistic path.
const trajectory = /* glsl */`
  uniform float time;
  uniform vec3 sun;
  attribute vec4 radial;
  attribute vec2 jet;
  varying float glimmer;
  vec3 arc(float t) {
    vec2 xz = radial.xy * mix(radial.z, radial.w, t);
    return vec3(xz.x, 4. * jet.x * t * (1. - t), xz.y);
  }
  float sparkle(vec3 point, float phase) {
    vec3 eye = normalize(cameraPosition - (modelMatrix * vec4(point, 1.)).xyz);
    float backlight = pow(max(0., dot(-eye, sun)), 6.);
    float flicker = smoothstep(.55, 1., sin(time * 13. + phase));
    return (.12 + 3.4 * backlight) * (.3 + .7 * flicker);
  }
`

const streamShader = {
  vertexShader: /* glsl */`${trajectory}
    uniform vec2 viewport;
    varying vec3 strip;
    void main() {
      float t = (position.y + .5) * .56;
      vec3 p = arc(t);
      vec3 tangent = arc(t + .001) - p;
      vec3 eye = cameraPosition - (modelMatrix * vec4(p, 1.)).xyz;
      vec3 side = normalize(cross(tangent, eye));
      float wave = sin(t * 85. - time * 22. + jet.y);
      // Never thinner than a pixel; opacity makes up for the rest.
      float width = mix(.0065, .004, t), least = .55 * length(eye) / (viewport.y * projectionMatrix[1][1] * .5);
      p += side * (.03 * t * wave + position.x * max(width, least));
      strip = vec3(position.x, t, min(1., width / least));
      glimmer = sparkle(p, jet.y + t * 52.);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
    }`,
  fragmentShader: /* glsl */`
    uniform float time;
    varying vec3 strip;
    varying float glimmer;
    void main() {
      float edge = abs(strip.x);
      float speed = strip.y * 160. - time * 37.;
      float strand = .5 + .5 * sin(speed + sin(speed * .35) * 2.);
      float breakup = 1. - smoothstep(.07, .3, strip.y + .08 * strand);
      float rim = smoothstep(.24, .8, edge);
      vec3 tint = mix(vec3(.17, .29, .32), vec3(.92, .98, 1.), rim + .3 * strand);
      gl_FragColor = vec4(waterLight() * (tint + glimmer * vec3(.62, .56, .46)), (.3 + .34 * rim + .3 * strand) * breakup * strip.z);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}

const dropShader = {
  vertexShader: /* glsl */`${trajectory}
    uniform vec2 viewport;
    varying vec2 course;
    varying float opacity, girth, span;
    vec3 fly(float t, float seed) {
      vec3 p = arc(t);
      float spread = smoothstep(.17, .68, t);
      // All jets share their drops, so turn them about by a different angle in each.
      p.xz += mat2(cos(seed), sin(seed), -sin(seed), cos(seed)) * position.yz * spread * .5;
      p.y *= 1. + spread * .08 * sin(seed);
      return p;
    }
    // Where the jet lands, some of the water leaps up again.
    vec3 leap(float t, float height) {
      vec2 way = position.yz * (.3 + height) * (.25 + t);
      return arc(1.) + vec3(way.x, 4. * height * t * (1. - t), way.y);
    }
    void main() {
      float seed = position.x * 678. + jet.y, roll = fract(seed * 7.13), low = fract(seed * 3.77);
      bool leaps = low < .16;
      float height = leaps ? .06 + 60. * low * low * low : jet.x, flight = sqrt(8. * height / 9.81);
      float t = fract(position.x + jet.y + time / flight), shut = t - .0025 / flight;
      vec3 p = leaps ? leap(t, height) : fly(t, seed);
      glimmer = sparkle(p, seed);
      // A shutter of 1/400 s draws every drop as a short streak.
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      vec4 before = projectionMatrix * modelViewMatrix * vec4(leaps ? leap(shut, height) : fly(shut, seed), 1.);
      course = (gl_Position.xy / gl_Position.w - before.xy / before.w) * .5 * viewport;
      float pixels = (.006 + .016 * roll * roll * roll) * .5 * viewport.y * projectionMatrix[1][1] / max(.1, gl_Position.w);
      girth = clamp(pixels, 1.1, 14.);
      course *= min(1., 30. / max(1e-3, length(course)));
      float dash = length(course);
      span = dash + girth + 1.;
      // A drop smaller than a pixel hides only its own area's share of it.
      opacity = (leaps ? 1. : smoothstep(.04, .2, t)) * min(1., 3.5 * pixels * (dash + pixels) / (girth * (dash + girth)));
      gl_PointSize = span;
    }`,
  fragmentShader: /* glsl */`
    varying vec2 course;
    varying float opacity, girth, span, glimmer;
    void main() {
      vec2 p = (gl_PointCoord - .5) * vec2(span, -span);
      p -= course * clamp(dot(p, course) / max(1e-4, dot(course, course)), -.5, .5);
      float r = length(p) / (.5 * girth), cover = clamp((1. - r) * .5 * girth + .5, 0., 1.);
      // Close drops show a dark rim and a highlight; far ones are plain glints.
      float close = smoothstep(2., 5., girth);
      float body = mix(.95, .3 + .5 * smoothstep(.75, .2, r) + smoothstep(.4, .1, length(p / girth + vec2(.14, -.16))), close);
      vec3 drop = vec3(.8, .95, 1.) * body + vec3(1.1, 1., .83) * glimmer;
      gl_FragColor = vec4(waterLight() * drop, opacity * cover * min(1., .62 + glimmer * .4));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}

export function createJets(time, sun) {
  const jets = new THREE.Group()
  jets.position.set(fountain.x, waterLevel, -fountain.y)
  const uniforms = { time, sun: { value: sun }, viewport: { value: new THREE.Vector2() } }
  const options = { uniforms, ...particles }
  const strips = new THREE.InstancedBufferGeometry()
  const ribbon = new THREE.PlaneGeometry(2, 1, 1, 32)
  strips.setIndex(ribbon.index)
  strips.setAttribute('position', ribbon.attributes.position)
  const spray = new THREE.InstancedBufferGeometry()
  const radial = [], jet = [], seeds = []
  const perJet = 280
  const { seededRandom: random } = THREE.MathUtils
  for (const { x, z, source, impact, peak } of jetPaths()) {
    radial.push(x, z, source, impact)
    jet.push(peak, random() * 100)
  }
  for (let j = 0; j < perJet; j++) {
    seeds.push(random(), random() + random() - 1, random() + random() - 1)
  }
  spray.setAttribute('position', new THREE.Float32BufferAttribute(seeds, 3))
  const paths = new THREE.InstancedBufferAttribute(new Float32Array(radial), 4)
  const peaks = new THREE.InstancedBufferAttribute(new Float32Array(jet), 2)
  for (const geometry of [strips, spray]) {
    geometry.instanceCount = peaks.count
    geometry.setAttribute('radial', paths)
    geometry.setAttribute('jet', peaks)
    // The CPU buffers contain seeds rather than the final vertex positions.
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.6, 0), 15)
  }
  const streams = new THREE.Mesh(strips, new THREE.ShaderMaterial({ ...options, ...streamShader, side: THREE.DoubleSide, forceSinglePass: true }))
  const drops = new THREE.Points(spray, new THREE.ShaderMaterial({ ...options, ...dropShader }))
  lightWater(streams, 'p')
  lightWater(drops, 'p')
  const viewport = new THREE.Vector4()
  drops.onBeforeRender = renderer => {
    renderer.getCurrentViewport(viewport)
    uniforms.viewport.value.set(viewport.z, viewport.w)
  }
  streams.renderOrder = 2
  drops.renderOrder = 3
  jets.add(streams, drops)
  return jets
}
