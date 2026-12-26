// Still water of the campus: one plain sheet per pond, near and far alike. It
// mirrors the sky it is given instead of drawing the scene once more, and hardly
// lets one see into it.
import * as THREE from 'three'
import { points } from '../../layout.js'

// [{ id, loop, level }] as in zone.json → one geometry in Three.js axes.
export function sheet(ponds) {
  const position = [], index = []
  for (const { loop, level } of ponds) {
    const line = points(loop), first = position.length / 3
    if (THREE.ShapeUtils.isClockWise(line)) line.reverse()
    for (const { x, y } of line) position.push(x, level, -y)
    for (const face of THREE.ShapeUtils.triangulateShape(line, [])) index.push(...face.map(i => first + i))
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => Number(i % 3 === 1)), 3))
  geometry.setIndex(index)
  return geometry
}

// `field`: the waves of water.js, `environment`: the prefiltered sky.
export function createPonds(ponds, { time, field, environment }) {
  const material = new THREE.MeshStandardMaterial({ name: 'still water', roughness: 0.04, envMap: environment })
  material.customProgramCacheKey = () => 'still water'
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { time, field: { value: field } })
    shader.vertexShader = `varying vec3 waterAt;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n waterAt = (modelMatrix * vec4(position, 1.)).xyz;')
    shader.fragmentShader = `uniform float time; uniform sampler2D field; varying vec3 waterAt;\n${shader.fragmentShader}`
      .replace('#include <opaque_fragment>', /* glsl */`
        vec3 eye = cameraPosition - waterAt;
        float range = length(eye);
        eye /= range;
        vec2 p = waterAt.xz, flow = vec2(.011, -.016) * time;
        vec2 slope = (texture2D(field, p * .19 + flow).rg - .5) * .075 + (texture2D(field, p.yx * .53 - flow * 1.3).gr - .5) * .05;
        // From afar the ripples only blur what is mirrored.
        slope *= 1. - .7 * smoothstep(20., 150., range);
        vec3 ripple = normalize(vec3(slope.x, 1., slope.y));
        float facing = clamp(dot(eye, ripple), 0., 1.), fresnel = .02 + .98 * pow(1. - facing, 5.);
        vec3 seen = reflect(-eye, ripple);
        // Banks and trees stand around the water, so its lowest rays meet no sky.
        float bank = .8 * exp(-max(seen.y, 0.) * 5.);
        seen.y = max(seen.y, .02);
        float day = dot(textureLod(envMap, vec3(0., 1., 0.), roughnessToMip(1.)).rgb, vec3(.3, .6, .1));
        vec3 mirrored = textureLod(envMap, envMapRotation * seen, roughnessToMip(.04 + .1 * smoothstep(20., 200., range))).rgb;
        mirrored = mix(mirrored, day * vec3(.2, .23, .14), bank);
        outgoingLight = mix(day * vec3(.082, .09, .046), mirrored, fresnel);
        #include <opaque_fragment>`)
  }
  return new THREE.Mesh(sheet(ponds), material)
}
