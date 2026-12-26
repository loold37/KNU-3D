import * as THREE from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { sunlight } from './daylight.js'
import { fountain, jetRings, pond, waterLevel } from './layout.js'
import { lightWater } from './lighting.js'
import { litter, petalColor } from './petals.js'

// Periodic lookup: two wave slopes, distance to a cell boundary, fine grain.
// Reuse it for refraction, caustics and foam instead of searching cells per pixel.
function waveField() {
  const size = 256, cells = 10
  const data = new Uint8Array(size * size * 4)
  THREE.MathUtils.seededRandom(131)
  const random = THREE.MathUtils.seededRandom
  const sites = Array.from({ length: cells * cells }, () => [random(), random()])
  const waves = Array.from({ length: 24 }, () => [
    Math.round(18 * random() - 9), Math.round(30 * random() - 15), random() * 6.28,
  ])
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, index = 4 * (y * size + x)
    let dx = 0, dy = 0
    for (const [a, b, phase] of waves) {
      const slope = Math.cos(2 * Math.PI * (a * u + b * v) + phase)
      dx += slope * a
      dy += slope * b
    }
    const cx = Math.floor(u * cells), cy = Math.floor(v * cells)
    let first = Infinity, second = Infinity
    for (let j = cy - 1; j <= cy + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
      const site = sites[((j + cells) % cells) * cells + (i + cells) % cells]
      const d = (i + site[0] - u * cells) ** 2 + (j + site[1] - v * cells) ** 2
      if (d < first) { second = first; first = d }
      else if (d < second) second = d
    }
    data[index] = THREE.MathUtils.clamp(128 + dx * 2, 0, 255)
    data[index + 1] = THREE.MathUtils.clamp(128 + dy * 1.5, 0, 255)
    data[index + 2] = Math.min(255, 320 * (Math.sqrt(second) - Math.sqrt(first)))
    data[index + 3] = random() * 255
  }
  const field = new THREE.DataTexture(data, size, size)
  field.wrapS = field.wrapT = THREE.RepeatWrapping
  field.generateMipmaps = true
  field.minFilter = THREE.LinearMipmapLinearFilter
  field.magFilter = THREE.LinearFilter
  field.needsUpdate = true
  return field
}

// A submerged shelf follows the surveyed outline and slopes into a deeper basin.
export function bedGeometry() {
  const vertices = [], indices = []
  const n = pond.length
  for (const [scale, depth] of [[1, 0.23], [0.95, 0.35], [0.85, 0.82], [0.67, 1.2]]) {
    const base = vertices.length / 3
    pond.forEach(({ x, y }, i) => {
      vertices.push(x * scale, -depth, -y * scale)
      const a = base + i, b = base + (i + 1) % n
      if (base) indices.push(a - n, b - n, a, b - n, b, a)
    })
  }
  const center = vertices.length / 3
  vertices.push(0, -1.2, 0)
  for (let i = 0; i < n; i++) indices.push(center - n + i, center - n + (i + 1) % n, center)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  return geometry
}

const bedFragment = /* glsl */`
  uniform mat4 modelMatrix;
  uniform float time;
  uniform sampler2D field, stone, surfaceMap, stoneNormal;
  varying vec3 floorPoint;
  void main() {
    vec3 eye = normalize(cameraPosition - (modelMatrix * vec4(floorPoint, 1.)).xyz);
    float depth = -floorPoint.y;
    vec2 p = floorPoint.xz;
    vec2 drift = vec2(0.025, -0.038) * time;
    vec2 bend = texture2D(field, p * .096 + drift).rg - .5;
    p += bend * .09 * depth;
    vec4 sand = texture2D(field, p * .43);
    vec2 rockUv = p / 1.8;
    vec2 relief = texture2D(surfaceMap, rockUv).rg;
    vec3 bottom = texture2D(stone, rockUv).rgb * vec3(.58, .55, .42)
      * (.65 + .28 * relief.r + .2 * texture2D(stoneNormal, rockUv).g + .1 * relief.g);
    vec2 uv = p * .23 + bend * .065;
    float a = texture2D(field, uv + drift * .3).b;
    float b = texture2D(field, uv.yx * 1.19 - drift * .36).b;
    float light = pow(1. - min(a, b), 9.) * (.45 + .55 * sand.g);
    bottom += vec3(.85, .76, .43) * light * smoothstep(.25, .5, depth);
    float path = depth / max(.12, eye.y);
    vec3 transmittance = exp(-path * vec3(3.6, 2.9, 3.4));
    vec3 water = waterLight() * mix(vec3(.021, .031, .021), bottom, transmittance);
    gl_FragColor = vec4(water, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const surfaceFragment = /* glsl */`
  uniform sampler2D field, tDiffuse;
  uniform float time;
  uniform vec3 sun, sunlight;
  uniform vec2 center;
  uniform bool running;
  uniform vec3 rings[${jetRings.length}];
  varying vec4 projected;
  varying vec3 world;
  varying float depth;
  ${litter}

  void main() {
    vec2 p = world.xz;
    vec3 view = cameraPosition - world;
    float range = length(view);
    view /= range;
    vec2 flow = vec2(.027, -.039) * time;
    vec4 noise = texture2D(field, p * .21 + flow);
    vec2 slope = (noise.rg - .5) * .102
      + (texture2D(field, p.yx * .47 - flow * 1.26).gr - .5) * .074
      + (texture2D(field, p * 1.21 + flow.yx).rg - .5) * .039;
    if (!running) slope *= .23;

    float foam = 0.;
    vec2 local = p - center;
    for (int i = 0; running && i < ${jetRings.length}; i++) {
      vec3 ring = rings[i];
      if (abs(length(local) - ring.x) > 1.28) continue;
      float spacing = 6.2831853 / ring.y;
      float index = floor((atan(local.y, local.x) - ring.z) / spacing + .5);
      float azimuth = index * spacing + ring.z;
      vec2 diff = local - ring.x * vec2(cos(azimuth), sin(azimuth));
      float d = length(diff);
      float wave = sin(28. * d - 16. * time + azimuth * 4.);
      slope += diff / max(.01, d) * wave * .14 * (1. - smoothstep(.1, 1.28, d));
      // A jet that has broken up lands now as a splash, now as a few drops.
      float chance = fract(sin(index * 12.9898 + ring.y) * 43758.5453);
      float splash = smoothstep(-.1, 1., sin(time * (1.4 + chance) + chance * 40.));
      float froth = texture2D(field, diff * 1.4 - flow * 3.).b, scum = texture2D(field, diff.yx * .5 + flow).b;
      foam += splash * (1. - smoothstep(.02, .3, d - .22 * scum + .2 * froth)) * (1.15 - .75 * froth);
      foam += .12 * pow(max(0., wave), 5.) * (1. - smoothstep(.3, 1.12, d));
    }
    vec3 normal = normalize(vec3(slope.x, 1., slope.y));
    vec2 uv = projected.xy / projected.w;
    vec2 margin = min(uv, 1. - uv);
    vec2 distortion = (mat3(viewMatrix) * vec3(slope.x, 0., slope.y)).xy;
    uv += distortion * vec2(.065, .21) * smoothstep(0., .025, min(margin.x, margin.y));
    // Ripples too small for the mirror's pixels smear its image vertically.
    float ripple = (running ? .011 : .004) * smoothstep(3., 26., range);
    vec3 reflected = .4 * texture2D(tDiffuse, uv).rgb;
    for (float i = -1.; i < 2.; i += 2.) reflected += .3 * texture2D(tDiffuse, vec2(uv.x, min(uv.y + i * ripple, .999))).rgb;
    float facing = clamp(dot(view, normal), 0., 1.);
    float fresnel = .02 + .98 * pow(1. - facing, 5.);
    // Microfacet highlight of the sun: resolved waves break it into sparkles.
    vec3 halfway = normalize(view + sun);
    float alpha = mix(.0016, .0075, smoothstep(4., 40., range)), nh = max(dot(normal, halfway), 0.);
    float lobe = nh * nh * (alpha - 1.) + 1.;
    float glint = alpha / (lobe * lobe) * (.02 + .98 * pow(1. - max(dot(view, halfway), 0.), 5.)) / (4. * max(facing, .15));
    glint = min(glint, 40.) * getShadowMask();
    float coverage = clamp(foam, 0., 1.);
    float clear = (1. - smoothstep(.23, .36, depth)) * smoothstep(.42, .88, facing);
    float opacity = 1. - clear * (1. - fresnel);
    vec3 light = waterLight();
    vec3 color = mix(light * vec3(.024, .03, .018), reflected, fresnel / opacity);
    color = mix(color, light * vec3(.78, .86, .88), coverage) + sunlight * glint;
    // Petals float in slow rafts: they bob with the waves and gather downwind.
    vec2 adrift = p - vec2(.011, .003) * time + .05 * slope + .06 * vec2(sin(time * .21 + p.y * .6), cos(time * .17 + p.x * .5));
    float raft = texture2D(field, p * .043 - flow * .05).r + .6 * texture2D(field, p.yx * .17 + flow * .08).g + .3 * noise.g;
    float amount = fallen(p, 1) * smoothstep(.78, 1.12, raft);
    vec2 petal = litter(adrift, min(.95, 1.5 * amount));
    petal.x *= 1. - coverage;
    color = mix(color, petal.y * light * 1.08 * vec3(${petalColor}), petal.x);
    gl_FragColor = vec4(color, max(petal.x, min(1., mix(opacity, 1., coverage) + glint)));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function createWater(time, sun, { basin, petals } = {}) {
  const uniforms = { time, field: { value: waveField() } }
  const bed = new THREE.Mesh(bedGeometry(), new THREE.ShaderMaterial({
    uniforms: {
      ...uniforms, stone: { value: basin?.map }, surfaceMap: { value: basin?.roughnessMap },
      stoneNormal: { value: basin?.normalMap },
    },
    vertexShader: `
      varying vec3 floorPoint;
      void main() {
        floorPoint = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: bedFragment,
  }))
  // Project the floor rings to water level, retaining their depth so that
  // submerged objects as well as the floor vanish beyond the shallow shelf.
  const plane = bed.geometry.clone().rotateX(Math.PI / 2)
  const { position } = plane.attributes
  const depths = new Float32Array(position.count)
  for (let i = 0; i < position.count; i++) {
    depths[i] = -position.getZ(i)
    position.setZ(i, 0)
  }
  plane.setAttribute('waterDepth', new THREE.BufferAttribute(depths, 1))
  const surface = new Reflector(plane, {
    multisample: 0,
    shader: {
      name: 'Pond',
      uniforms: Reflector.ReflectorShader.uniforms,
      vertexShader: `
        uniform mat4 textureMatrix;
        attribute float waterDepth;
        varying float depth;
        varying vec4 projected;
        varying vec3 world;
        void main() {
          depth = waterDepth;
          projected = textureMatrix * vec4(position, 1.);
          world = (modelMatrix * vec4(position, 1.)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: surfaceFragment,
    },
  })
  Object.assign(surface.material.uniforms, uniforms, {
    sun: { value: sun },
    sunlight: { value: sunlight },
    center: { value: new THREE.Vector2(fountain.x, -fountain.y) },
    running: { value: true },
    petals: { value: petals },
    rings: { value: jetRings.map(r => new THREE.Vector3(r.impact, r.count, r.offset)) },
  })
  surface.rotation.x = -Math.PI / 2
  surface.position.y = bed.position.y = waterLevel
  surface.material.transparent = true
  surface.renderOrder = 1
  lightWater(surface, 'position')
  lightWater(bed, 'position')

  // Find the part of the picture that the pond takes up, from -1 to 1 each way,
  // with room for waves that bend the view. The mirror is drawn only there, and
  // nothing on this side of the `shore`, a distance from the eye, shows in it.
  const pane = new THREE.Box2(), picture = new THREE.Box2(new THREE.Vector2(-1, -1), new THREE.Vector2(1, 1)), room = new THREE.Vector2(0.03, 0.1)
  const project = new THREE.Matrix4(), from = new THREE.Vector4(), to = new THREE.Vector4(), point = new THREE.Vector2()
  function aim(camera) {
    const include = ({ x, y, w }) => pane.expandByPoint(point.set(x, y).divideScalar(w)), { near } = camera
    project.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    pane.makeEmpty()
    let shore = Infinity
    to.set(pond.at(-1).x, waterLevel, -pond.at(-1).y, 1).applyMatrix4(project)
    for (const { x, y } of pond) {
      shore = Math.min(shore, Math.hypot(x - camera.position.x, y + camera.position.z))
      from.copy(to)
      to.set(x, waterLevel, -y, 1).applyMatrix4(project)
      if (to.w > near !== from.w > near) include(from.lerp(to, (near - from.w) / (to.w - from.w)))
      if (to.w > near) include(to)
    }
    surface.visible = !pane.isEmpty() && pane.intersectsBox(picture)
    if (!surface.visible) return null
    const { min, max } = pane.expandByVector(room).intersect(picture), target = surface.getRenderTarget(), { width, height } = target
    // The mirror sees left and right exchanged.
    target.scissor.set((1 - max.x) / 2 * width, (1 + min.y) / 2 * height, (max.x - min.x) / 2 * width, (max.y - min.y) / 2 * height).round()
    target.scissorTest = true
    return { min, max, shore: 0.8 * shore }
  }
  return { surface, bed, aim, field: uniforms.field.value }
}
