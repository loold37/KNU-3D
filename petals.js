import * as THREE from 'three'
import { alone, lightmaps } from './around.js'
import { sunDirection, sunlight } from './daylight.js'
import { lightWater } from './lighting.js'
import { particles } from './post.js'
import { carried } from './wind.js'

// The map of fallen petals spans ±reach metres around the pond.
export const reach = 64
export const petalColor = [0.86, 0.795, 0.8]
// Where the walk goes on beyond the map it thins out over the last `fade` metres,
// because everything outside repeats its outermost texels.
function thinOut(image, fade) {
  const canvas = new OffscreenCanvas(image.width, image.height), c = canvas.getContext('2d')
  c.drawImage(image, 0, 0)
  const picture = c.getImageData(0, 0, image.width, image.height), { data, width, height } = picture
  for (let i = 0; i < data.length; i += 4) {
    const x = i / 4 % width, y = Math.floor(i / 4 / width), edge = Math.min(x, y, width - 1 - x, height - 1 - y) / width * 2 * reach
    if (edge < fade) for (let k = 0; k < 3; k++) data[i + k] *= edge / fade
  }
  c.putImageData(picture, 0, 0)
  return canvas
}
export const loadPetals = (fade = 0) => new THREE.TextureLoader().loadAsync(`${lightmaps}/petals.${alone ? 'png' : 'webp'}`).then(map => {
  if (fade) map.image = thinOut(map.image, fade)
  map.flipY = false
  map.generateMipmaps = false
  map.minFilter = THREE.LinearFilter
  return map
})

// Petals scattered over a plane, in metres: x = coverage, y = brightness.
// Beyond a few pixels per petal only their average coverage remains.
export const litter = /* glsl */`
  uniform sampler2D petals;
  uvec3 petalHash(ivec2 cell, int layer) {
    uvec3 v = uvec3(cell + 32768, layer) * 1664525u + 1013904223u;
    v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
    v ^= v >> 16u;
    v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
    return v;
  }
  vec2 litter(vec2 p, float amount) {
    float pixel = max(length(dFdx(p)), length(dFdy(p))) * 46., blur = smoothstep(.45, 1.3, pixel);
    vec2 found = vec2(0., 1.);
    if (blur < 1. && amount > .0002) for (int layer = 0; layer < 2; layer++) {
      vec2 q = layer == 0 ? p * 48. : mat2(.8, .6, -.6, .8) * p * 41. + 7.3;
      vec2 cell = floor(q);
      uvec3 bits = petalHash(ivec2(cell), layer);
      vec3 dice = vec3(bits >> 16u) / 65536., more = vec3(bits & 65535u) / 65536.;
      if (dice.x > amount) continue;
      float a = dice.y * 6.2832, c = cos(a), s = sin(a), squash = mix(.6, 1., more.x);
      vec2 f = mat2(c, -s, s, c) * (q - cell - .5 - (vec2(dice.z, more.y) - .5) * .34);
      f.y /= squash;
      // Broad towards the notched tip, narrow at the base; it shrinks away
      // where the map thins out, so that drifting petals never pop.
      float size = .33 * smoothstep(0., .12, 1. - dice.x / amount);
      float outline = length(vec2(f.x * (1.2 - .9 * f.y), f.y)) - size + .07 * smoothstep(.08, .0, abs(f.x)) * step(0., f.y);
      float cover = smoothstep(pixel * .6, -pixel * .6, outline);
      if (cover > found.x) found = vec2(cover, (.8 + .3 * more.z) * (.88 + .5 * f.y));
    }
    float mean = 1. - .25 * amount;
    return mix(found, vec2(1. - mean * mean, .94), blur);
  }
  float fallen(vec2 p, int kind) {
    float root = texture2D(petals, p / ${(2 * reach).toFixed(1)} + .5)[kind];
    return root * root;
  }`

// Loose petals drifting down around the walker, wrapped in a box of air.
export function createFlurry(time, map, count = 4200) {
  const geometry = new THREE.InstancedBufferGeometry(), seeds = new Float32Array(count * 4)
  THREE.MathUtils.seededRandom(97)
  for (let i = 0; i < seeds.length; i++) seeds[i] = THREE.MathUtils.seededRandom()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4))
  geometry.instanceCount = count
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    ...particles, side: THREE.DoubleSide, forceSinglePass: true,
    uniforms: { time, carried: { value: 0 }, petals: { value: map }, pixels: { value: 700 } },
    vertexShader: /* glsl */`
      attribute vec4 seed;
      uniform float time, carried, pixels;
      uniform sampler2D petals;
      varying vec2 leaf;
      varying float opacity, glow;
      void main() {
        const vec3 box = vec3(30., 7.2, 30.);
        float phase = seed.w * 40.;
        vec3 p = seed.xyz * box - vec3(0., (.5 + .4 * seed.w) * time, 0.);
        p.xz += vec2(.42, -.07) * carried + .3 * vec2(sin(time * 1.2 + phase), cos(time * .9 + phase * 1.7));
        p.y += .1 * sin(time * 1.9 + phase);
        p.xz = mod(p.xz - cameraPosition.xz + box.xz * .5, box.xz) - box.xz * .5 + cameraPosition.xz;
        p.y = mod(p.y, box.y) + cameraPosition.y - 1.6;
        float share = texture2D(petals, p.xz / ${(2 * reach).toFixed(1)} + .5).b;
        vec2 rim = abs(p.xz - cameraPosition.xz) / (box.xz * .5);
        float away = distance(p, cameraPosition), radius = .0078;
        // Keep far petals at least a pixel wide and fade them instead.
        float size = max(radius, .74 * away / pixels);
        // Right before the eye a petal would be a white disc: it dissolves first.
        opacity = min(1., radius * radius / (size * size) * 1.6) * smoothstep(1., .8, max(rim.x, rim.y)) * smoothstep(.35, 1.1, away);
        opacity *= step(fract(seed.w * 91.7), share * share);
        // Tumble about an axis that itself wanders.
        float a = time * (2. + 3. * seed.x) + phase, b = time * (1.1 + seed.y) + phase * 2.;
        vec3 u = vec3(cos(b), 0., sin(b)), v = vec3(-sin(b) * sin(a), cos(a), cos(b) * sin(a));
        vec3 normal = cross(u, v), eye = normalize(cameraPosition - p);
        float sun = dot(normal, ${`vec3(${sunDirection.toArray().map(x => x.toFixed(4)).join(', ')})`});
        // Lit from its near side it reflects, from the far side it glows.
        glow = abs(sun) * (sun * dot(normal, eye) > 0. ? .64 : .5);
        leaf = position.xy;
        p += size * (u * position.x + v * position.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        if (opacity < .01) gl_Position = vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 leaf;
      varying float opacity, glow;
      void main() {
        float outline = length(vec2(leaf.x * (1.2 - .35 * leaf.y), leaf.y));
        float cover = opacity * (1. - smoothstep(.75, 1., outline));
        if (cover < .01) discard;
        vec3 light = waterLight() + getShadowMask() * glow * vec3(${sunlight.toArray().map(x => x.toFixed(4)).join(', ')});
        gl_FragColor = vec4(vec3(${petalColor.join(', ')}) * light, cover);
      }`,
  }))
  mesh.frustumCulled = false
  mesh.renderOrder = 4
  mesh.layers.set(1)
  lightWater(mesh, 'p')
  const viewport = new THREE.Vector4()
  mesh.onBeforeRender = (renderer, _, camera) => {
    const { uniforms } = mesh.material
    uniforms.pixels.value = renderer.getCurrentViewport(viewport).w * camera.projectionMatrix.elements[5] / 2
    uniforms.carried.value = carried(time.value)
  }
  return mesh
}
