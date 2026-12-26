import * as THREE from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { at } from './address.js'
import { level, sunDirection, sunlight } from './daylight.js'

const glsl = v => `vec3(${v.toArray().map(x => x.toFixed(5)).join(', ')})`

// The horizon band of the photographed sky, fitted by angle from the sun.
// Distant objects fade into it, so the haze glows only on the sunward side. It
// is thin over the plaza and thickens around the plain buildings beyond. The
// colour of the fog is free for numbers: red thins it out from afar, green draws
// it away from what is near, and blue tells that the whole campus stands around
// (`setHaze`), where the model of the town melts into a drawn one before it ends.
const haze = /* glsl */`
  vec3 hazeColor(vec3 direction) {
    float toSun = max(0., dot(direction, mat3(viewMatrix) * ${glsl(sunDirection)}));
    return ${level.toFixed(3)} * (vec3(.44, .48, .53) + vec3(1.9, 1.62, 1.12) * pow(toSun, 3.5));
  }`

// The town beyond the model, for an eye that looks along `way`: what its roofs,
// streets and walls come to, the walls in the sun or in the shade.
const town = /* glsl */`
  vec3 townWalls(vec3 way) {
    float lit = smoothstep(-.35, .8, -dot(normalize(way.xz), normalize(${glsl(sunDirection)}.xz)));
    return ${level.toFixed(3)} * mix(vec3(.13, .15, .18), vec3(.74, .62, .47), lit);
  }
  vec3 townColor(vec3 way) { return .38 * townWalls(way) + ${level.toFixed(3)} * vec3(.115, .125, .115); }
  // Beyond the model the houses stand in rough rows of their own up to the foot of
  // the hills: the ray looks for them between the height of their roofs and the street.
  float townAway(vec3 eye, vec3 way) { return min(4500., max(eye.y, 1.6) / max(-way.y, 1e-5)); }
  vec3 townSeen(vec3 eye, vec3 way) {
    vec3 mean = townColor(way);
    float away = townAway(eye, way), fine = 1. - smoothstep(1500., 4200., away);
    if (fine <= 0.) return mean;
    float whole = min(away, 16. / -way.y);
    for (float k = .5; k < 12.; k++) {
      float left = whole * (1. - k / 12.);
      vec2 place = eye.xz + way.xz * (away - left), lot = place / vec2(17., 15.) + .2 * sin(place.yx / 61.), house = floor(lot), in_ = lot - house;
      vec3 pick = fract(sin(vec3(dot(house, vec2(127.1, 311.7)), dot(house, vec2(269.5, 183.3)), dot(house, vec2(419.2, 371.9)))) * 43758.5453);
      float tall = pick.x < .16 || min(in_.x, in_.y) < .16 ? 0. : 4. + 12. * pick.y * pick.y, high = left * -way.y;
      if (high > tall) continue;
      vec3 roof = ${level.toFixed(3)} * (pick.z < .45 ? vec3(.12, .2, .15) : vec3(.24, .23, .21)), wall = townWalls(way) * (pick.z < .72 ? vec3(1., .97, .9) : vec3(.75, .4, .3)) * (.7 + .5 * pick.x);
      return mix(mean, tall - high < 1.6 * whole / 12. * -way.y ? roof : wall, fine);
    }
    return mix(mean, ${level.toFixed(3)} * vec3(.09, .09, .095), fine);
  }`
Object.assign(THREE.ShaderChunk, {
  fog_pars_vertex: '#ifdef USE_FOG\n varying vec3 vFogPoint;\n#endif\n',
  fog_vertex: '#ifdef USE_FOG\n vFogPoint = mvPosition.xyz;\n#endif\n',
  fog_pars_fragment: `#ifdef USE_FOG\n uniform float fogDensity; uniform vec3 fogColor; varying vec3 vFogPoint;\n ${haze}${town}\n#endif\n`,
  fog_fragment: /* glsl */`
    #ifdef USE_FOG
      float hazeDepth = length(vFogPoint), hazy = pow(fogDensity * hazeDepth, 1.5 + fogColor.g);
      if (fogColor.b > 0.) {
        // The houses end 700 m from the box around the campus.
        vec2 place = (vFogPoint * mat3(viewMatrix) + cameraPosition).xz, over = max(abs(place - vec2(-160., -197.)) - vec2(581., 605.), 0.);
        float end = smoothstep(400., 690., length(over));
        if (end > 0.) gl_FragColor.rgb = mix(gl_FragColor.rgb, townSeen(cameraPosition, vFogPoint * mat3(viewMatrix) / hazeDepth), end);
      }
      gl_FragColor.rgb = mix(hazeColor(vFogPoint / hazeDepth), gl_FragColor.rgb, exp(-hazy / (1. + fogColor.r * hazy)));
    #endif
  `,
})

// The haze of the campus is the true one of a clear day in spring: it grows evenly
// with the distance, and one sees 19 km far. Measured on a photograph from the air,
// where a ridge at 4 km is half as bright as the sky above it and one at 12 km has
// lost four fifths of its darkness, and on photographs towards the sun, where
// conifers at 250 m stay as dark as 0x374e5a. Nothing has to hide in it: where the
// model ends it has already turned into the drawn town of the sky.
export const clear = { value: 0 }
export function setHaze(fog) {
  fog.density = 0.0002
  fog.color.setRGB(0, -0.5, 1)
  clear.value = 1
}

// Equirectangular dome from +90° to −6° elevation. The asset is pre-rotated
// so that u is the compass bearing and its sun sits at the computed position.
const fragmentShader = /* glsl */`
  uniform sampler2D map;
  uniform float disc, clear;
  varying vec3 direction;
  ${haze}${town}
  // Two ridges around the Daegu basin, highest towards Palgongsan in the north-east.
  float ridge(float a, float seed) {
    return .5 * sin(2. * a + seed) + .3 * sin(5. * a + 2.1 * seed) + .16 * sin(11. * a + 3.7 * seed)
      + .08 * sin(23. * a + 5.3 * seed) + .04 * sin(51. * a + seed) + .02 * sin(117. * a);
  }
  void main() {
    vec3 d = normalize(direction);
    float elevation = degrees(asin(clamp(d.y, -1., 1.)));
    vec2 uv = vec2(atan(d.x, -d.z) / 6.2831853, 1. - (90. - max(elevation, -5.5)) / 96.);
    vec3 color = textureLod(map, uv, 0.).rgb * ${level.toFixed(3)};
    float bearing = atan(d.x, -d.z), east = bearing - .55;
    float far = 1.9 + 1.1 * ridge(bearing, 1.3) + 2. * exp(-east * east * 5.), near = 1. + .8 * ridge(bearing, 4.1);
    vec3 air = hazeColor(mat3(viewMatrix) * d);
    if (clear > 0.) {
      // Hills of a clear day, down to the town, which lies about as high as the plaza.
      color = mix(color, mix(air, vec3(.04, .055, .06), .24), smoothstep(-.03, .03, far - elevation));
      color = mix(color, mix(air, vec3(.035, .05, .045), .5 * smoothstep(-3., .9, max(elevation, 0.))), smoothstep(-.03, .03, near - elevation));
      // The town ends at their foot, here nearer and there farther than 4500 m. Drawn up
      // to the horizon it would meet them in a straight line for an eye in the air.
      float foot = 4500. * (1. + .3 * ridge(bearing, 2.7)), hills = d.y < 0. ? smoothstep(.55, 1., max(cameraPosition.y, 1.6) / -d.y / foot) : 1.;
      if (hills < 1.) color = mix(mix(air, townSeen(cameraPosition, d), exp(-.0002 * townAway(cameraPosition, d))), color, hills);
    } else {
    // Haze pools in the basin, so the slopes fade towards their foot.
    color = mix(color, mix(air, vec3(.05, .075, .1), .2), smoothstep(-.03, .03, far - elevation));
    color = mix(color, mix(air, vec3(.035, .05, .05), .36 * smoothstep(-1.2, 1.6, elevation)), smoothstep(-.03, .03, near - elevation));
    }
    // Limb-darkened solar disc, capped well below the half-float maximum.
    float away = degrees(acos(clamp(dot(d, ${glsl(sunDirection)}), -1., 1.)));
    color += disc * ${glsl(sunlight)} * 420. * (1. - smoothstep(.2, .34, away));
    gl_FragColor = vec4(color, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

export async function createSky(renderer) {
  const map = await new HDRLoader().loadAsync(at('sky/afternoon.hdr'))
  map.wrapS = THREE.RepeatWrapping
  map.generateMipmaps = false
  map.minFilter = map.magFilter = THREE.LinearFilter
  const material = new THREE.ShaderMaterial({
    name: 'Sky', side: THREE.BackSide, depthWrite: false,
    uniforms: { map: { value: map }, disc: { value: 0 }, clear },
    vertexShader: /* glsl */`
      varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.);
        gl_Position.z = gl_Position.w;
      }`,
    fragmentShader,
  })
  const dome = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), material)
  dome.frustumCulled = false
  dome.renderOrder = -1

  // Prefilter the dome over a ground of average albedo for rough reflections.
  const generator = new THREE.PMREMGenerator(renderer)
  const capture = new THREE.Scene()
  const ground = new THREE.Mesh(new THREE.CircleGeometry(80, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 0.098, 0.09) }))
  ground.position.y = -1.6
  capture.add(dome, ground)
  const environment = generator.fromScene(capture, 0, 0.05, 100).texture
  generator.dispose()
  // Mirrors and cube probes omit the disc: the sun light supplies that highlight.
  dome.onBeforeRender = (_, scene, camera) => { material.uniforms.disc.value = camera === scene.userData.viewer ? 1 : 0 }
  return { dome, environment }
}
