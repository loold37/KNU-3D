import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { alone } from './around.js'

// scene (HDR, low resolution, jittered) → temporal resolve at output resolution
// → bloom + metering → lens, motion blur, tone curve, grain → canvas.
export const effects = {
  aa: '안티에일리어싱', exposure: '자동 노출', bloom: '블룸', vignette: '비네팅',
  lens: '색수차·왜곡', grain: '필름 그레인', blur: '모션 블러', grade: '톤·색 보정',
}
const levels = 5
// For particles: the target's alpha becomes the share of still background.
export const particles = {
  transparent: true, depthWrite: false, blending: THREE.CustomBlending,
  blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
}
const halton = (i, base) => {
  let f = 1, r = 0
  for (; i > 0; i = Math.floor(i / base)) r += (f /= base) * (i % base)
  return r
}

const resolve = /* glsl */`
  uniform sampler2D scene, depth, history;
  uniform mat4 reproject;
  uniform vec2 inSize, outSize, jitter;
  uniform float keep;
  // Bars of windows, joints and doors far away are thinner than a pixel: a frame meets them
  // here and there only, and clipping the past to what this frame has seen wipes them out,
  // all but the dots where two of them cross. So on surfaces without a jump in depth that
  // stood there already, the alpha of the history says how much their samples differ from
  // one frame to the next, and by that much more the past may keep.
  #ifdef THIN
    uniform sampler2D depthBefore;
    uniform vec2 sizeBefore;
    #define FIRST 0.
  #else
    #define FIRST 1.
  #endif

  // Work in a compressed range so that single bright samples cannot flicker.
  vec3 squash(vec3 c) {
    c /= 1. + max(c.r, max(c.g, c.b));
    return vec3(dot(c, vec3(.25, .5, .25)), .5 * (c.r - c.b), dot(c, vec3(-.25, .5, -.25)));
  }
  vec3 expand(vec3 c) {
    c = vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z);
    return max(vec3(0.), c / max(1e-3, 1. - max(c.r, max(c.g, c.b))));
  }
  // Catmull-Rom in five bilinear taps: repeated resampling stays sharp.
  vec3 past(vec2 uv) {
    vec2 p = uv * outSize, center = floor(p - .5) + .5, f = p - center;
    vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f);
    vec2 w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w12 = w1 + w2;
    vec2 a = (center - 1.) / outSize, b = (center + w2 / w12) / outSize, c = (center + 2.) / outSize;
    vec4 sum = vec4(textureLod(history, vec2(b.x, a.y), 0.).rgb, 1.) * w12.x * w0.y
      + vec4(textureLod(history, vec2(a.x, b.y), 0.).rgb, 1.) * w0.x * w12.y
      + vec4(textureLod(history, b, 0.).rgb, 1.) * w12.x * w12.y
      + vec4(textureLod(history, vec2(c.x, b.y), 0.).rgb, 1.) * w3.x * w12.y
      + vec4(textureLod(history, vec2(b.x, c.y), 0.).rgb, 1.) * w12.x * w3.y;
    return max(vec3(0.), sum.rgb / sum.a);
  }

  vec3 mean = vec3(0.), square = vec3(0.), lo = vec3(9.), hi = vec3(-9.), sum = vec3(0.);
  vec2 pos, front;
  float total = 0., strongest = 0., nearest = 2., farthest = 0., still = 1., solid = 1.;
  void take(vec2 t) {
    t = clamp(t, vec2(.5), inSize - .5);
    vec4 s = textureLod(scene, t / outSize, 0.);
    float z = textureLod(depth, t / outSize, 0.).r;
    vec3 c = squash(s.rgb);
    still = min(still, s.a);
    if (z < nearest) { nearest = z; front = t; solid = s.a; }
    farthest = max(farthest, z);
    vec2 d = (t - jitter - pos) * outSize / inSize;
    float far = dot(d, d), w = 1. / (1. + 2.2 * far * (1. + far));
    sum += c * w;
    total += w;
    strongest = max(strongest, w);
    mean += c;
    square += c * c;
    lo = min(lo, c);
    hi = max(hi, c);
  }

  void main() {
    pos = uv0 * inSize;
    vec2 ratio = outSize / inSize, base = floor(pos + jitter) + .5;
    // The closest sample and its four neighbours: nine would cost twice as much.
    take(base);
    take(base + vec2(1., 0.));
    take(base - vec2(1., 0.));
    take(base + vec2(0., 1.));
    take(base - vec2(0., 1.));
    vec3 now = sum / max(total, 1e-5);
    // Move with the closest surface so that silhouettes keep their edges.
    vec4 clip = vec4((front - jitter) / inSize * 2. - 1., nearest * 2. - 1., 1.);
    vec4 before = reproject * clip;
    vec2 velocity = (clip.xy - before.xy / before.w) * .5, uv = uv0 - velocity;
    float inside = step(0., min(min(uv.x, uv.y), min(1. - uv.x, 1. - uv.y)));
    if (keep * inside == 0.) {
      gl_FragColor = vec4(expand(now), FIRST);
      return;
    }
    mean /= 5.;
    vec3 spread = sqrt(max(vec3(0.), square / 5. - mean * mean));
    float speed = length(velocity * outSize);
    vec3 reach = spread * mix(1.5, 1.1, clamp(speed * .25, 0., 1.)) + .002;
    vec3 old = squash(past(uv)), low = max(lo, mean - reach), high = min(hi, mean + reach);
    #ifdef THIN
      float there = 1. - texelFetch(depthBefore, ivec2(uv * sizeBefore), 0).r, then = .5 - .5 * before.z / before.w, unrest = 0.;
      if (1. - nearest < 1.05 * (1. - farthest) && abs(there - then) < .04 * then && still > .995) {
        vec3 change = abs(now - old);
        unrest = textureLod(history, uv, 0.).a;
        reach = vec3(unrest * mix(3., 2., clamp(speed * .25, 0., 1.)));
        low -= reach;
        high += reach;
        unrest = mix(unrest, max(change.x, max(change.y, change.z)), .07);
      }
    #endif
    // Clip towards the mean instead of clamping per channel, which would shift hues.
    vec3 middle = .5 * (low + high), away = old - middle, units = abs(away / max(.5 * (high - low), vec3(1e-4)));
    float excess = max(units.x, max(units.y, units.z));
    if (excess > 1.) old = middle + away / excess;
    float fresh = mix(.075, .16, clamp(speed * .12, 0., 1.)) * mix(1., strongest, step(1.01, ratio.x)) + .012;
    // Moving particles have no motion vectors: trust the current frame there,
    // unless something still stands before them, like twigs before the fountain.
    float ahead = solid * smoothstep(1.1, 1.4, (1. - nearest) / max(1e-6, 1. - farthest));
    fresh = max(fresh, .62 * smoothstep(.02, .3, 1. - still) * (1. - ahead));
    #ifdef THIN
      gl_FragColor = vec4(expand(mix(old, now, fresh)), unrest);
    #else
      gl_FragColor = vec4(expand(mix(old, now, fresh)), 1.);
    #endif
  }`

// RGB carries thresholded glow, alpha the average log-luminance for metering.
const shrink = /* glsl */`
  uniform sampler2D image, exposure;
  uniform vec2 texel;
  uniform float first;
  vec4 at(float x, float y) {
    vec4 c = textureLod(image, uv0 + texel * vec2(x, y), 0.);
    if (first == 0.) return c;
    float gain = texelFetch(exposure, ivec2(0), 0).r, luma = dot(c.rgb, vec3(.2126, .7152, .0722));
    float peak = max(c.r, max(c.g, c.b)) * gain;
    float share = .05 + smoothstep(1.1, 3.4, peak);
    return vec4(min(c.rgb * share, vec3(24.)) / (1. + .04 * peak), log2(max(luma, 1e-4)));
  }
  void main() {
    if (first > 0.) {
      // Four bilinear taps cover the 4×4 source pixels exactly.
      gl_FragColor = .25 * (at(-1., -1.) + at(1., -1.) + at(-1., 1.) + at(1., 1.));
      return;
    }
    vec4 sum = at(0., 0.) * .125;
    sum += (at(-2., 2.) + at(2., 2.) + at(-2., -2.) + at(2., -2.)) * .03125;
    sum += (at(0., 2.) + at(-2., 0.) + at(2., 0.) + at(0., -2.)) * .0625;
    sum += (at(-1., 1.) + at(1., 1.) + at(-1., -1.) + at(1., -1.)) * .125;
    gl_FragColor = sum;
  }`

const grow = /* glsl */`
  uniform sampler2D image, wider;
  uniform vec2 texel;
  void main() {
    vec3 sum = textureLod(wider, uv0, 0.).rgb * 4.;
    for (int i = 0; i < 4; i++) {
      vec2 s = vec2(i & 1, i >> 1) * 2. - 1.;
      sum += textureLod(wider, uv0 + texel * s, 0.).rgb + 2. * textureLod(wider, uv0 + texel * (i < 2 ? vec2(s.x, 0.) : vec2(0., s.x)), 0.).rgb;
    }
    gl_FragColor = vec4(textureLod(image, uv0, 0.).rgb + sum / 16., 1.);
  }`

// Centre-weighted metering. Closing the iris is quick, opening it is slow.
// R = exposure; GB = mean colour cast of the picture, in stops of red and blue.
const meter = /* glsl */`
  uniform sampler2D image, full, previous;
  uniform float dt, reset, seed, widest;
  void main() {
    ivec2 size = textureSize(image, 0);
    float sum = 0., total = 0.;
    for (int y = 0; y < size.y; y++) for (int x = 0; x < size.x; x++) {
      vec2 p = (vec2(x, y) + .5) / vec2(size) - vec2(.5, .44);
      float w = exp(-4.5 * dot(p, p));
      sum += w * clamp(texelFetch(image, ivec2(x, y), 0).a, -6., 1.6);
      total += w;
    }
    // Partial compensation: a dim scene should still look a little dimmer.
    float exposure = clamp(.4 * pow(exp2(sum / total), -.68), .5, widest);
    vec4 tint = vec4(0.);
    for (int y = 0; y < 12; y++) for (int x = 0; x < 20; x++) {
      vec2 at = (vec2(x, y) + fract(seed * vec2(.75488, .56984))) / vec2(20., 12.), p = at - .5;
      tint += exp(-3. * dot(p, p)) * vec4(log2(max(textureLod(full, at, 0.).rgb, vec3(1e-3))), 1.);
    }
    // Light is warm or cool. Most of a green or magenta cast comes from the lawn
    // or the azaleas, and correcting it would dye the blossoms.
    vec2 shade = (tint.rb - tint.g) / tint.a;
    shade -= .4 * (shade.r + shade.g);
    vec3 target = vec3(exposure, shade), now = texelFetch(previous, ivec2(0), 0).rgb;
    vec3 speed = vec3(exposure < now.r ? 3.4 : .85, 1.1, 1.1);
    gl_FragColor = vec4(mix(mix(now, target, 1. - exp(-dt * speed)), target, reset), 1.);
  }`

// The tone curve is worked out once for a cube of 32³ colours, whose axes are
// linear in the deep shadows and logarithmic above.
const cube = 32
const film = /* glsl */`
  uniform float slice;
  const vec3 luma = vec3(.2126, .7152, .0722);
  // Deep shadows that still show their detail, and a long shoulder, as cameras
  // render their pictures.
  vec3 contrast(vec3 c) {
    c = pow(c, vec3(2.15)) + .22 * c * pow(max(1. - c, 0.), vec3(6.));
    return 1.3 * c / (c + .3);
  }
  // AgX (Troy Sobotka), using the fit published by Benjamin Wrensch.
  vec3 filmic(vec3 c) {
    c = mat3(.842479, .0423283, .0423757, .0784336, .878469, .0784336, .0792237, .0791661, .879142) * c;
    c = clamp((log2(max(c, vec3(1e-7))) + 12.47393) / 16.5, 0., 1.);
    vec3 a = c * c, b = a * a;
    c = 15.5 * b * a - 40.14 * b * c + 31.96 * b - 6.868 * a * c + .4298 * a + .1191 * c - .00232;
    // Contrast by channel alone would oversaturate the evening light.
    c = max(c, vec3(1e-4));
    float y = dot(c, luma);
    c = mix(contrast(c), c * contrast(vec3(y)) / y, .55);
    y = dot(c, luma);
    // Shadows lose colour, or open shade under a clear sky would turn blue.
    c = y + mix(.72, 1.08, smoothstep(.03, .42, y)) * (c - y);
    c = mat3(1.19688, -.0528968, -.0529716, -.0980208, 1.1519, -.0980434, -.0990297, -.0989612, 1.15107) * c;
    c = clamp(c, 0., 1.);
    // Already display-encoded; add only the short toe of the sRGB curve.
    return c * c * 1.01 / (c + .01);
  }
  void main() {
    vec3 at = vec3(floor(gl_FragCoord.xy), slice) / ${cube - 1}.;
    gl_FragColor = vec4(filmic((exp2(at * log2(3201.)) - 1.) / 200.), 1.);
  }`

const develop = /* glsl */`
  uniform sampler2D image, glow, exposure, depth, dust;
  uniform mediump sampler3D tones;
  uniform mat4 reproject;
  uniform vec2 texel, inSize;
  uniform vec4 shift;
  uniform float aspect, shutter;
  uniform float useExposure, useBloom, useVignette, useLens, useGrain, useGrade;
  const vec3 luma = vec3(.2126, .7152, .0722);
  vec3 filmic(vec3 c) { return textureLod(tones, log2(1. + 200. * max(c, 0.)) * ${((cube - 1) / cube / Math.log2(3201)).toFixed(7)} + ${0.5 / cube}, 0.).rgb; }
  vec3 encode(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c)); }

  void main() {
    vec2 p = (uv0 - .5) * vec2(aspect, 1.);
    float corner = .25 * (aspect * aspect + 1.), r = dot(p, p) / corner;
    vec2 uv = uv0, fringe = vec2(0.);
    if (useLens > 0.) {
      uv = .5 + (uv0 - .5) * (1. + .028 * r) / 1.028;
      fringe = (uv0 - .5) * r * .0016;
    }
    vec2 smear = vec2(0.);
    if (shutter > 0.) {
      vec4 clip = vec4(uv * 2. - 1., texelFetch(depth, ivec2(uv * inSize), 0).r * 2. - 1., 1.), before = reproject * clip;
      smear = (clip.xy - before.xy / before.w) * .5 * shutter;
      smear *= min(1., .018 / max(length(smear), 1e-6));
    }
    vec3 color;
    if (dot(smear / texel, smear / texel) > .5) {
      // Red to blue run along the lens fringe while all of them run along the motion.
      float offset = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
      vec3 total = vec3(0.);
      color = vec3(0.);
      for (int i = 0; i < 6; i++) {
        float t = (float(i) + offset) / 6. - .5;
        vec3 weight = max(vec3(0.), 1. + vec3(t, 0., -t) * step(1e-6, abs(fringe.x)));
        color += weight * textureLod(image, uv + smear * t + fringe * 2. * t, 0.).rgb;
        total += weight;
      }
      color /= total;
    } else {
      color = vec3(textureLod(image, uv + fringe, 0.).r, textureLod(image, uv, 0.).g, textureLod(image, uv - fringe, 0.).b);
      // Restore the acuity lost to temporal filtering, without overshoot.
      vec3 n = textureLod(image, uv + vec2(0., texel.y), 0.).rgb, s = textureLod(image, uv - vec2(0., texel.y), 0.).rgb;
      vec3 e = textureLod(image, uv + vec2(texel.x, 0.), 0.).rgb, w = textureLod(image, uv - vec2(texel.x, 0.), 0.).rgb;
      vec3 low = min(color, min(min(n, s), min(e, w))), high = max(color, max(max(n, s), max(e, w)));
      color = clamp(color + .42 * (color - .25 * (n + s + e + w)), low, high);
    }

    color += useBloom * textureLod(glow, uv, 0.).rgb * vec3(.115, .1, .088);
    vec3 eye = texelFetch(exposure, ivec2(0), 0).rgb;
    color *= mix(.95, eye.r, useExposure);
    float falloff = 1. / (1. + .17 * r);
    color *= mix(1., falloff * falloff, useVignette);
    if (useGrade > 0.) {
      // White balance takes back nearly half of the cast of the light.
      vec3 balance = exp2(-.44 * vec3(eye.g, 0., eye.b));
      color = filmic(color * balance / dot(balance, luma));
    } else color = encode(clamp(color, 0., 1.));
    // Fine noise doubles as the dither that hides 8-bit steps in the sky.
    float noise = textureLod(dust, gl_FragCoord.xy / 256. + shift.xy, 0.).r - .5;
    if (useGrain > 0.) {
      float luma = dot(color, vec3(.3, .6, .1));
      noise += textureLod(dust, gl_FragCoord.xy * (.62 / 256.) + shift.zw, 0.).g - .5;
      color += noise * .017 * (.4 + sqrt(luma)) * (1. - .7 * luma);
    } else color += noise / 255.;
    gl_FragColor = vec4(color, 1.);
  }`

// `widest` is how far the iris opens. In the shade of houses and trees, which the plaza
// has not, 3.1 leaves a view at half the brightness of a photograph from there.
export function createPost(renderer, scene, { widest = 3.1 } = {}) {
  const quad = new FullScreenQuad()
  const target = (w, h, options) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...options })
  const material = (fragmentShader, uniforms) => new THREE.ShaderMaterial({
    uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])),
    vertexShader: 'varying vec2 uv0; void main() { uv0 = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 uv0;\n${fragmentShader}`, depthTest: false, depthWrite: false,
  })
  // The campus also keeps the depth of the frame before, in a second one.
  const inputs = Array.from({ length: alone ? 1 : 2 }, () => target(1, 1, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }))
  for (const input of inputs) input.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType)
  let input = inputs[0]
  let [output, history] = [target(1, 1), target(1, 1)]
  let [iris, previousIris] = [target(1, 1), target(1, 1)]
  const down = Array.from({ length: levels }, () => target(1, 1)), up = down.slice(1).map(() => target(1, 1))

  const reproject = new THREE.Matrix4(), viewProjection = new THREE.Matrix4(), previous = new THREE.Matrix4()
  const inSize = new THREE.Vector2(), sizeBefore = new THREE.Vector2(), outSize = new THREE.Vector2(), jitter = new THREE.Vector2()
  const shared = { reproject, inSize, outSize, jitter }
  // White noise for the grain, moved to another place in every frame.
  const dust = new THREE.DataTexture(Uint8Array.from({ length: 256 * 256 * 2 }, () => 256 * Math.random()), 256, 256, THREE.RGFormat)
  dust.wrapS = dust.wrapT = THREE.RepeatWrapping
  dust.needsUpdate = true
  const tones = new THREE.WebGL3DRenderTarget(cube, cube, cube, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
  const passes = {
    resolve: material(resolve, { ...shared, scene: input.texture, depth: input.depthTexture, history: null, keep: 0, ...!alone && { depthBefore: null, sizeBefore } }),
    shrink: material(shrink, { image: null, exposure: null, texel: new THREE.Vector2(), first: 0 }),
    grow: material(grow, { image: null, wider: null, texel: new THREE.Vector2() }),
    meter: material(meter, { image: null, full: null, previous: null, dt: 0, reset: 1, seed: 0, widest }),
    develop: material(develop, {
      image: null, glow: null, exposure: null, depth: input.depthTexture, reproject, inSize,
      dust, tones: tones.texture, texel: new THREE.Vector2(), shift: new THREE.Vector4(), aspect: 1, shutter: 0,
      useExposure: 1, useBloom: 1, useVignette: 1, useLens: 1, useGrain: 1, useGrade: 1,
    }),
  }
  if (!alone) passes.resolve.defines.THIN = ''
  function draw(pass, to, values) {
    for (const key in values) pass.uniforms[key].value = values[key]
    quad.material = pass
    renderer.setRenderTarget(to)
    quad.render(renderer)
  }

  quad.material = material(film, { slice: 0 })
  for (let i = 0; i < cube; i++) {
    quad.material.uniforms.slice.value = i
    renderer.setRenderTarget(tones, i)
    quad.render(renderer)
  }
  quad.material.dispose()
  renderer.setRenderTarget(null)

  const enabled = Object.fromEntries(Object.keys(effects).map(k => [k, true]))
  const base = new THREE.Matrix4()
  let scale = 1, frame = 0, valid = false

  function setScale(value) {
    scale = value
    inSize.set(Math.round(outSize.x * scale), Math.round(outSize.y * scale))
    // Draw into a corner of the full-size target: changing scale never reallocates.
    for (const input of inputs) {
      input.viewport.set(0, 0, inSize.x, inSize.y)
      input.scissor.set(0, 0, inSize.x, inSize.y)
      input.scissorTest = true
    }
  }

  return {
    enabled, passes,
    get size() { return { input: inSize, output: outSize } },
    get scale() { return scale },
    setScale,
    resize(width, height) {
      if (outSize.x === width && outSize.y === height) return
      outSize.set(width, height)
      for (const t of [...inputs, output, history]) t.setSize(width, height)
      let w = width >> 1, h = height >> 1
      down.forEach((t, i) => {
        w = Math.max(2, w >> 1)
        h = Math.max(2, h >> 1)
        t.setSize(w, h)
        up[i]?.setSize(w, h)
      })
      setScale(scale)
      valid = false
    },
    // Forget the past after a jump to another viewpoint.
    cut() { valid = false },
    render(camera, dt) {
      const { projectionMatrix } = camera
      base.copy(projectionMatrix)
      frame++
      if (enabled.aa) {
        const i = 1 + frame % 16
        jitter.set(halton(i, 2) - 0.5, halton(i, 3) - 0.5)
      } else jitter.set(0, 0)
      camera.updateMatrixWorld()
      viewProjection.multiplyMatrices(base, camera.matrixWorldInverse)
      reproject.copy(viewProjection).invert().premultiply(valid ? previous : viewProjection)
      projectionMatrix.elements[8] -= 2 * jitter.x / inSize.x
      projectionMatrix.elements[9] -= 2 * jitter.y / inSize.y
      const last = input
      input = inputs[frame % inputs.length]
      renderer.setRenderTarget(input)
      renderer.render(scene, camera)
      projectionMatrix.copy(base)

      draw(passes.resolve, output, { scene: input.texture, depth: input.depthTexture, history: history.texture, keep: valid && enabled.aa ? 1 : 0, ...!alone && { depthBefore: last.depthTexture } })
      sizeBefore.copy(inSize)
      down.forEach((to, i) => {
        const from = i ? down[i - 1] : output
        passes.shrink.uniforms.texel.value.set(1 / from.width, 1 / from.height)
        draw(passes.shrink, to, { image: from.texture, exposure: iris.texture, first: i ? 0 : 1 })
      })
      ;[iris, previousIris] = [previousIris, iris]
      draw(passes.meter, iris, { image: down.at(-1).texture, full: output.texture, previous: previousIris.texture, dt, reset: valid ? 0 : 1, seed: frame % 64 })
      let wider = down.at(-1)
      for (let i = levels - 2; i >= 0; i--) {
        passes.grow.uniforms.texel.value.set(1 / wider.width, 1 / wider.height)
        draw(passes.grow, up[i], { image: down[i].texture, wider: wider.texture })
        wider = up[i]
      }
      passes.develop.uniforms.texel.value.set(1 / outSize.x, 1 / outSize.y)
      const flags = Object.fromEntries(['exposure', 'bloom', 'vignette', 'lens', 'grain', 'grade'].map(k =>
        [`use${k[0].toUpperCase()}${k.slice(1)}`, enabled[k] ? 1 : 0]))
      passes.develop.uniforms.shift.value.set(...[0, 0, 0, 0].map(() => Math.floor(256 * Math.random()) / 256))
      draw(passes.develop, null, {
        image: output.texture, depth: input.depthTexture, glow: up[0].texture, exposure: iris.texture, aspect: outSize.x / outSize.y, ...flags,
        // Express the shutter as time, so slow frames do not smear further.
        shutter: enabled.blur && valid ? Math.min(0.5, 0.0058 / Math.max(dt, 1e-3)) : 0,
      })
      ;[output, history] = [history, output]
      previous.copy(viewProjection)
      valid = true
    },
  }
}
