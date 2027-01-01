import * as THREE from 'three'
import { at } from './address.js'
import { picture, surfaces as finishes } from './campus/kit/finishes.js'
import { waterLevel } from './layout.js'
import { litter, petalColor } from './petals.js'
import small from './small.js'

// Tile width in metres and normal strength. Grey and red use the same scan.
const surfaces = {
  granite: [0.32, 0.45], pavers: [2, 0.65], stand: [1.4, 0.45], grass: [2.5, 0.8],
  metal: [0.9, 0.16], basin: [1.8, 0.62], paint: [2, 0.24],
}

// The plaza gets by with the scans above, the campus uses all of its finishes.
// `light`: with the smallest files to begin with. refine() then gets better ones, up to
// the smaller or the `full` files.
export async function loadMaterials(campus, light = false) {
  const loader = new THREE.TextureLoader(), pictures = []
  const scans = {}
  await Promise.all([...new Set([...Object.keys(surfaces), ...campus ? Object.keys(finishes).map(picture) : []])].map(async name => {
    const [map, normalMap, roughnessMap] = await Promise.all(['color', 'normal', 'surface'].map(async channel => {
      const full = `materials/${name}-${channel}.webp`, made = kind => [full.replace('.webp', `-${kind}.webp`)].find(file => file in small.files)
      const fine = made('small') ?? full, first = light ? made('first') ?? fine : full
      const texture = await loader.loadAsync(at(first))
      pictures.push({ texture, now: first, fine, full })
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping
      texture.anisotropy = 8
      return texture
    })).catch(error => {
      if (surfaces[name]) throw error
      console.warn(`재질 ${name}: 그림이 없습니다.`)
      return []
    })
    if (map) scans[name] = { map, normalMap, roughnessMap }
  }))
  // One after the other, so that walking goes on smoothly.
  async function refine(best) {
    for (const picture of pictures) {
      const { texture, now, fine, full } = picture, goal = best ? full : fine
      if (now === goal || now === full) continue
      const image = await new THREE.ImageLoader().loadAsync(at(goal))
      // Someone may have asked for the best ones meanwhile.
      if (picture.now === full) continue
      // The memory for it was measured for the other size.
      texture.dispose()
      texture.image = image
      texture.needsUpdate = true
      picture.now = goal
    }
  }
  return { scans, refine }
}

// The material of one finish in a compiled zone, whose triangles come with
// texture coordinates in metres. Colours are in the vertices.
export function dressFinish(name, scans) {
  const scan = scans[picture(name)]
  if (!scan) return new THREE.MeshLambertMaterial({ name: '', vertexColors: true })
  const material = new THREE.MeshStandardMaterial({ name, vertexColors: true, ...scan, ...name === 'metal' && { metalness: 0.5, roughness: 0.6 } })
  material.normalScale.setScalar(finishes[name][1])
  return material
}

// Metric box projection on the batched triangles keeps the grain continuous
// across adjoining slabs and avoids stretching it around bevels.
export function applyScan({ material, geometry }, scans) {
  const name = material.name
  if (!name) return
  const [size, strength] = surfaces[name]
  Object.assign(material, scans[name])
  material.normalScale.setScalar(strength)
  const { position, normal, uv } = geometry.attributes
  const n = new THREE.Vector3(), v = new THREE.Vector3()
  for (let i = 0; i < position.count; i += 3) {
    n.fromBufferAttribute(normal, i).add(v.fromBufferAttribute(normal, i + 1)).add(v.fromBufferAttribute(normal, i + 2))
    const top = Math.abs(n.y) > Math.max(Math.abs(n.x), Math.abs(n.z))
    for (let j = i; j < i + 3; j++) {
      const x = position.getX(j), y = position.getY(j), z = position.getZ(j)
      let u = top || Math.abs(n.z) > Math.abs(n.x) ? x : z
      let t = top ? -z : y
      if (name === 'pavers' && top) [u, t] = [z, x]
      if (name === 'paint') [u, t] = [t, -u]
      uv.setXY(j, u / size, t / size)
    }
  }
}

export function shadeScan(shader, name, scans) {
  const strewn = /pavers|grass|stand|granite/.test(name)
  Object.assign(shader.uniforms, { mottle: { value: scans.grass.map }, petals: { value: scans.petals } })
  shader.vertexShader = `varying vec3 surfacePoint; varying float upward;\n${shader.vertexShader}`
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n surfacePoint = position; upward = normal.y;')
  shader.fragmentShader = `uniform sampler2D mottle; varying vec3 surfacePoint; varying float upward;\n${strewn ? litter : ''}\n${shader.fragmentShader}`
    .replace('#include <roughnessmap_fragment>', /* glsl */`
      #include <roughnessmap_fragment>
      float relief = texelRoughness.r;
      vec2 ground = surfacePoint.xz + surfacePoint.y * vec2(.4, .9);
      vec2 macroUV = mat2(.031, .018, -.018, .031) * ground;
      float variation = texture2D(mottle, macroUV).g - .5;
      float contrast = ${name === 'grass' ? '1.8' : '.65'};
      diffuseColor.rgb *= 2. * (0.9 + 0.2 * relief) * clamp(1. + contrast * variation, .66, 1.32);
      ${name === 'pavers' ? `
        diffuseColor.rgb *= mix(.53, 1.03, smoothstep(.34, .53, relief));
      ` : ''}
      ${name === 'basin' ? `
        float wet = 1. - smoothstep(${waterLevel}, ${waterLevel + 0.19}, surfacePoint.y + .06 * (relief - .5));
        diffuseColor.rgb *= 1. - .58 * wet;
        roughnessFactor *= 1. - .68 * wet;
      ` : ''}
      ${surfaces[name] ? '' : finishes[name][3] ?? ''}
      ${strewn ? `
        // Fallen petals, in drifts rather than evenly spread.
        float amount = fallen(surfacePoint.xz, 0) * smoothstep(-.09, .13, variation + .25 * (relief - .5)) * smoothstep(.5, .9, upward);
        vec2 petal = litter(surfacePoint.xz, min(.9, 1.6 * amount));
        diffuseColor.rgb = mix(diffuseColor.rgb, petal.y * vec3(${petalColor}), petal.x);
        roughnessFactor = mix(roughnessFactor, .75, petal.x);
      ` : ''}
    `)
}
