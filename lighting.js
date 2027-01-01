import * as THREE from 'three'
import { LightProbeGridWebGL } from 'three/addons/lighting/LightProbeGridWebGL.js'
import { alone, lightmaps } from './around.js'
import { grid, range, sunDirection, sunlight } from './daylight.js'
import { weld } from './geometry.js'
import { applyScan, shadeScan } from './materials.js'
import { createSky } from './sky.js'

function createProbes(scene, coefficients) {
  const [nx, ny, nz] = grid.resolution
  const volume = new LightProbeGridWebGL(...grid.size, ...grid.resolution)
  volume.position.fromArray(grid.center)
  volume.updateBoundingBox()
  const depth = 7 * (nz + 2)
  const data = new Uint16Array(nx * ny * depth * 4)
  const texture = new THREE.Data3DTexture(data, nx, ny, depth)
  texture.type = THREE.HalfFloatType
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  volume.texture = texture
  scene.add(volume)
  if (coefficients.length !== nx * ny * nz * 54) throw new Error('프로브 크기 불일치: npm run bake')
  // Three.js packs 27 SH components into seven padded RGBA volumes.
  return enabled => {
    for (let z = -1; z <= nz; z++) for (let i = 0; i < nx * ny; i++) {
      const src = (THREE.MathUtils.clamp(z, 0, nz - 1) * nx * ny + i) * 54
      for (let k = 0; k < 27; k++) {
        const slice = Math.floor(k / 4) * (nz + 2) + z + 1
        const value = coefficients[src + k] + (enabled ? coefficients[src + k + 27] : 0)
        data[(slice * nx * ny + i) * 4 + k % 4] = THREE.DataUtils.toHalfFloat(value)
      }
    }
    texture.needsUpdate = true
  }
}

async function binary(name) {
  const response = await fetch(`${lightmaps}/${name}.bin`)
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`)
  return response.arrayBuffer()
}

// Lets a material take its light from three maps through uv1, for the plaza and
// for every zone of the campus alike. `shared`: { bounce, environment, scans },
// and `more(shader)` may add to the program, which then needs a `kind` of its own.
export function bakeLight(material, { direct, skylight, indirect }, { bounce, environment, scans }, kind = '', more) {
  const { name, userData: { local } } = material, scanned = name && scans[name]
  material.lightMap = direct
  if (material.isMeshStandardMaterial) material.envMap ??= environment
  material.customProgramCacheKey = () => `baked-${name}${kind}`
  material.onBeforeCompile = shader => {
    if (scanned) shadeScan(shader, name, scans)
    Object.assign(shader.uniforms, { bounce, indirect: { value: indirect }, skylight: { value: skylight } })
    shader.fragmentShader = `uniform float bounce; uniform sampler2D skylight, indirect;\n${shader.fragmentShader}`
      .replace('#include <lights_fragment_maps>', /* glsl */`
        // R = baked sun cosine, G = sun visibility, B = open share of the sky.
        vec3 baked = texture2D(lightMap, vLightMapUv).rgb;
        vec3 fromSky = texture2D(skylight, vLightMapUv).rgb, fromScene = texture2D(indirect, vLightMapUv).rgb;
        vec3 bump = normal - nonPerturbedNormal;
        float sun = max(0., baked.r + baked.g * dot(bump, directLight.direction));
        reflectedLight.directDiffuse = material.diffuseColor * directLight.color * sun * RECIPROCAL_PI;
        reflectedLight.directSpecular *= baked.g;
        // The sky is brightest overhead and towards the sun, so relief also shows in shade.
        float facing = max(.25, 1. + .8 * dot(bump, normalize((viewMatrix * vec4(${sunDirection.x.toFixed(4)}, .9, ${sunDirection.z.toFixed(4)}, 0.)).xyz)));
        irradiance = PI * ${range.toFixed(2)} * (fromSky * fromSky * facing + bounce * fromScene * fromScene);
        #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
          float occlusion = ${local ? '1.' : 'clamp(pow(clamp(dot(geometryNormal, geometryViewDir), 0., 1.) + baked.b, exp2(-16. * material.roughness - 1.)) - 1. + baked.b, 0., 1.)'};
          radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness) * occlusion;
        #endif
      `)
    more?.(shader)
  }
}
export function lightmap(texture) {
  texture.flipY = false
  texture.channel = 1
  texture.generateMipmaps = false
  texture.minFilter = THREE.LinearFilter
  return texture
}

// `trim(mesh)` may take parts of a mesh away once it has got its light.
// `light`: with smaller files for the campus.
export async function setupLighting(renderer, scene, model, scans, trim, light = false) {
  const loader = new THREE.TextureLoader()
  const [direct, skylight, indirect, coords, field, { dome, environment }] = await Promise.all([
    ...['direct', 'skylight', 'indirect'].map(name => loader.loadAsync(`${lightmaps}/${name}${alone ? '.png' : light && name !== 'direct' ? '-small.webp' : '.webp'}`)),
    binary('uv'), binary('probes'), createSky(renderer),
  ])
  for (const map of [direct, skylight, indirect]) lightmap(map)
  const updateProbes = createProbes(scene, new Float32Array(field))
  const bounce = { value: 1 }, shared = { bounce, environment, scans }
  updateProbes(true)
  let offset = 0
  for (const mesh of model.children) {
    const { material, geometry } = mesh
    // Printed signs have no texels of their own; probes and the shadow map light them.
    if (material.userData.decal) { trim?.(mesh); continue }
    const count = geometry.attributes.position.count * 2
    geometry.setAttribute('uv1', new THREE.BufferAttribute(new Uint16Array(coords, offset, count), 2, true))
    offset += count * 2
    trim?.(mesh)
    applyScan(mesh, scans)
    weld(geometry)
    bakeLight(material, { direct, skylight, indirect }, shared)
    // Tree and railing shadows are part of the bake, with the sun's true penumbra.
    mesh.receiveShadow = false
  }
  if (offset !== coords.byteLength) throw new Error('모델과 라이트맵 불일치: npm run bake')

  const sun = new THREE.DirectionalLight(new THREE.Color(...sunlight), Math.PI)
  sun.position.copy(sunDirection).multiplyScalar(110)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -78, right: 78, top: 42, bottom: -42, far: 220 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = 0.022
  sun.shadow.bias = -0.00012
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  // Nothing that casts moves far enough to be seen, so one shadow map serves every frame.
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  scene.add(sun, dome)
  return Object.assign(shared, {
    // The full files in place of the smaller ones.
    async refine() {
      if (!light) return
      light = false
      for (const [map, name] of [[skylight, 'skylight'], [indirect, 'indirect']]) {
        map.image = await new THREE.ImageLoader().loadAsync(`${lightmaps}/${name}.webp`)
        map.needsUpdate = true
      }
    },
    switchBounce(on) {
      bounce.value = Number(on)
      updateProbes(on)
    },
  })
}

// What a polished thing at one place mirrors: the still scene and the trees.
// The six sides are drawn one by one, so that this can be spread over frames.
// Ends with the render target that holds them.
export function* captureSides(renderer, scene, trees, point, size, reach = 350) {
  const [sharp, target] = [2 * size, size].map(n => new THREE.WebGLCubeRenderTarget(n, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }))
  const probe = new THREE.CubeCamera(0.2, reach, sharp)
  probe.position.copy(point)
  probe.layers.enable(2)
  probe.coordinateSystem = renderer.coordinateSystem
  probe.updateCoordinateSystem()
  probe.updateMatrixWorld()
  for (const [i, camera] of probe.children.entries()) {
    if (i) yield
    trees.surround(point, () => {
      sharp.texture.generateMipmaps = i === 5
      renderer.setRenderTarget(sharp, i)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
    })
  }
  yield
  // Halving a larger picture leaves no ragged edges on leaves and railings.
  const walls = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { sharp: { value: sharp.texture } },
    vertexShader: 'varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform samplerCube sharp; varying vec3 way; void main() { gl_FragColor = textureLod(sharp, way, 1.); }',
  }))
  new THREE.CubeCamera(0.1, 10, target).update(renderer, walls)
  sharp.dispose()
  walls.geometry.dispose()
  walls.material.dispose()
  return target
}
export function captureAround(...place) {
  const sides = captureSides(...place)
  for (;;) {
    const { done, value } = sides.next()
    if (done) return value.texture
  }
}

// Custom water and particle shaders share the same grid and shadow lookup
// as the standard materials. Position is evaluated after jet animation.
export function lightWater(mesh, position) {
  const { material } = mesh
  mesh.receiveShadow = material.lights = true
  Object.assign(material.uniforms, THREE.UniformsUtils.clone(THREE.UniformsLib.lights))
  material.vertexShader = `
    #include <common>
    #include <shadowmap_pars_vertex>
    varying vec3 samplePoint;
    ${material.vertexShader}`.replace(/}\s*$/, `
      vec3 transformedNormal = mat3(viewMatrix) * vec3(0., 1., 0.);
      vec4 worldPosition = modelMatrix * vec4(${position}, 1.);
      samplePoint = worldPosition.xyz;
      #include <shadowmap_vertex>
    }`)
  material.fragmentShader = `
    #include <common>
    #include <lights_pars_begin>
    #include <shadowmap_pars_fragment>
    #include <shadowmask_pars_fragment>
    varying vec3 samplePoint;
    vec3 waterLight() {
      vec3 ambient = getLightProbeGridIrradiance(probesSH[0], probesMin[0], probesMax[0],
        probesResolution[0], samplePoint, vec3(0., 1., 0.));
      return RECIPROCAL_PI * (ambient + getShadowMask() * directionalLights[0].color * ${sunDirection.y});
    }
    ${material.fragmentShader}`
}
