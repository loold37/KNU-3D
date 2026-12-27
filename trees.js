import * as THREE from 'three'
import { at } from './address.js'
import { lightmaps, zones as index } from './around.js'
import { arrange, coat, coated, groups, guess, merged, soften } from './campus/trees/nodes.js'
import { planted } from './campus/trees/planted.js'
import { deep, dyes, fileOf } from './campus/trees/species.js'
import * as anywhere from './campus/trees/stand.js'
import { range, sunDirection, sunlight } from './daylight.js'
import { gradient, heading, rooted, terrain } from './ground.js'
import { curb, inside, waterLevel } from './layout.js'
import { grove, woods } from './planting.js'
import { chunk, unpack } from './trees/format.js'
import { gust } from './wind.js'

// Every flower, leaf and needle card of every tree is one draw call per view:
// an instance is a chunk of cards, a vertex looks its card up by gl_VertexID.
// Nearby crowns consist of sprigs, distant ones of a few hundred clumps.
// The plants of the campus come and go zone by zone and share those calls. Their bare shoots
// and young leaves are a draw call of their own, blended from the back to the front.
const glsl = v => `vec3(${v.toArray().map(x => x.toFixed(5)).join(', ')})`
const common = /* glsl */`
  attribute mat4 tree; // place, scale | cos, sin, size, fade + 2 × state | box corner, first card | box extent, first light
  uniform highp sampler2D lights;
  uniform float time, wind;
  varying vec3 ambient;
  varying float sunlit;
  vec3 lean;
  // merge + 8 if lit from outside + 16 × how far it rises in cm per m along itself, from 64 on.
  int state() { return int(.5 * tree[1].w); }
  #ifdef CAMPUS
    // A lean, in 1/64 m aside for each metre up at the foot, is hidden in steps of 4 in cosine and sine.
    vec2 whole() { return floor(.25 * tree[1].xy + .5); }
    vec3 turn(vec3 v) { vec2 way = tree[1].xy - 4. * whole(); return vec3(v.x * way.x + v.z * way.y, v.y, v.z * way.x - v.x * way.y); }
    // Further up a stem leans less (campus/trees/stand.js).
    vec2 slant(float up) { return whole() / 64. * (1. - .6 * up / (tree[2].y + tree[3].y)); }
    vec3 stand(vec3 v) {
      int k = state() >> 4;
      vec3 p = turn(k > 0 ? v + vec3(0., .01 * float(k - 64) * v.x, 0.) : v);
      p.xz += whole() / 64. * v.y * (1. - .3 * v.y / (tree[2].y + tree[3].y));
      return p;
    }
  #else
  vec3 turn(vec3 v) { return vec3(v.x * tree[1].x + v.z * tree[1].y, v.y, v.z * tree[1].x - v.x * tree[1].y); }
  vec3 stand(vec3 v) { int k = state() >> 4; return turn(k > 0 ? v + vec3(0., .01 * float(k - 64) * v.x, 0.) : v); }
  #endif
  // Two slow gusts travelling east, felt by thin wood only.
  vec3 sway(vec3 p, float flex) {
    float phase = tree[0].x * .7 - tree[0].z, a = time * 1.15 - p.x * .33 + phase, b = time * 2.3 - p.x * .9 + p.z * .7 + phase;
    return wind * flex * flex * vec3(.022 * sin(a) + .009 * sin(b), .008 * sin(b + 1.4), .012 * cos(a * .8) + .007 * cos(b * 1.1));
  }
  // Light reaching each branch node, path traced by bake.js. Runs of 2^merge
  // nodes share one light in plants that need no more.
  void illuminate(int node) {
    int i = 2 * (int(tree[3].w) + (node >> (state() & 7)));
    ivec2 at = ivec2(i & 2047, i >> 11);
    vec4 a = texelFetch(lights, at, 0), b = texelFetch(lights, at + ivec2(1, 0), 0);
    ambient = ${range.toFixed(2)} * a.rgb * a.rgb;
    sunlit = a.a;
    lean = b.xyz * 2. - 1.;
  }`

const cardVertex = /* glsl */`
  precision highp usampler2D;
  uniform highp usampler2D cards;
  ${common}
  varying vec2 cell, across;
  varying vec3 toSun, toSky, stain;
  varying float glow, lace, thin;
  #ifdef CAMPUS
    varying float second, lot;
    varying vec2 rim;
    uniform float lines;
  #endif
  #include <fog_pars_vertex>
  void main() {
    int corner = gl_VertexID & 3, index = int(tree[2].w) + (gl_VertexID >> 2);
    uvec4 w = texelFetch(cards, ivec2(index & 2047, index >> 11), 0);
    vec3 p = tree[2].xyz + vec3(w.x & 65535u, w.x >> 16, w.y & 65535u) / 65535. * tree[3].xyz;
    vec3 axis = turn(vec3(int(w.z << 24) >> 24, int(w.z << 16) >> 24, int(w.z << 8) >> 24) / 127.);
    // Kinds from 32 on are the same pictures in the brown of a bare hedge, those
    // from 64 on in the yellow of forsythia, those from 96 on in olive.
    int kind = int(w.z >> 24) & 31, dye = int(w.z >> 29), picture = kind;
    #ifdef CAMPUS
      axis.xz += slant(p.y) * axis.y;
      lot = float((w.w >> 16) & 255u) / 255.;
      // Dyes from 4 on are the second sheet. Each of its rows follows the rules of one
      // picture of the first: twigs, bundles of them or of young leaves, needles and, for the
      // coat of a juniper, the leaves of a bush, young leaves on twigs.
      // Pairs of young leaves: of a zelkova, of a maple, then the shoots of a willow.
      int young = dye < 4 || picture < 10 || picture > 15 && picture < 24 ? -1 : (picture > 23 ? picture - 24 : picture - 10) / 2;
      second = dye < 4 ? 0. : picture < 10 ? .5 : young < 0 ? 1. : young < 1 ? .75 : young < 2 ? .8 : .7;
      dye &= 3;
      if (second > 0.) kind = picture < 10 ? 29 : young > -1 ? 27 : picture < 22 ? 24 : 22;
      // Near by those shoots are pieces that hang below each other.
      bool strand = young > 1 && picture > 27, curtain = young > 1 && picture < 16;
    #endif
    float size = float(w.w & 255u) / 150. * tree[1].z * tree[0].w, flex = float((w.w >> 8) & 255u) / 255.;
    float dice = float((w.w >> 16) & 255u) / 255.;
    // Sprigs leave one by one where clumps take their place.
    size *= smoothstep(0., .15, 1.15 * mod(tree[1].w, 2.) - dice);
    bool clump = kind > 7 && kind < 16, azalea = kind > 15 && kind < 22;
    stain = (azalea ? .75 + .45 * dice : .93 + .12 * dice) * (kind == 31 ? vec3(1.05, .8, 1.2) : dye == 0 ? vec3(1.) : ${dyes.slice(1, -1).map((dye, i) => `dye == ${i + 1} ? vec3(${dye.join(', ')}) : `).join('')}vec3(${dyes.at(-1).join(', ')}));
    illuminate(int(w.y >> 16));
    #ifdef CAMPUS
      float baked = sunlit;
    #endif
    // Petals scatter much of the light that falls between them.
    ambient *= kind < 10 ? 1.7 : 1.3;
    // The pictures of leaves and azaleas are dark, as if deep in a bush, but in the
    // zones bushes are lit from outside, half of whose view is the bush.
    if ((state() & 8) > 0 && kind > 15 && kind < 24) ambient *= azalea ? 1.6 : 2.;
    #ifdef CAMPUS
      // Clipped junipers are a fresh yellow green, and as dense as they are the light goes from
      // shoot to shoot: in the shade of a house they and trimmed hedges stay green.
      if ((state() & 8) > 0 && (kind == 22 || kind == 23)) {
        // Those clipped into clouds shade each other, but no pad of them is black.
        bool cloud = second > 0. && dye == 3;
        if (second > 0.) { stain *= cloud ? vec3(${deep.map((v, i) => (v / dyes[3][i]).toFixed(3)).join(', ')}) : vec3(1.1, 1.14, .75); sunlit *= cloud ? .7 : .85; }
        else stain *= vec3(1.4, 1.2, 1.1);
        ambient *= cloud ? vec3(3.1, 3.4, 3.2) : vec3(second > 0. ? 1.9 : 1.6);
        // Marks a leaf of such a coat, which is stiff: brighter than before, it would else
        // glitter in the wind.
        lot -= 2.;
        flex *= .35;
      }
    #endif
    // Twigs and needles are finer than a pixel: draw them as often as they cover it.
    lace = kind > 23 && kind < 27 || clump && kind < 15 ? .8 : kind == 29 || kind == 30 || kind == 15 ? 1. : 0.;
    // Young leaves would dissolve in the sky.
    thin = kind == 27 || kind == 28 ? .5 : .9;
    #ifdef SHEER
      // Shoots, leaves of a willow, other leaves: as bright as beside the photographs.
      sunlit *= second < .6 ? .8 : .9;
      ambient *= second < .6 ? 1.3 : second < .72 ? 1.2 : 1.45;
    #endif
    #ifdef CAMPUS
      bool open = second > 0. && picture > 15 && picture < 22;
      // The bake stands closed leaves in for them, between which it gets too dark, and does
      // not know that what passes through needles is green. In turn those deep inside lie in
      // the shade of their neighbours.
      if (open) {
        float deep = float(w.w >> 24) / 255.;
        bool pine = picture < 18;
        thin = .75;
        // The slender shoots of a cedar would crumble: they are cut without dice.
        lace = pine ? 0. : 1.;
        sunlit *= mix(1., .3, deep) * (pine ? .65 : .72);
        ambient *= pine ? vec3(4., 4.5, 3.1) * mix(1.1, .45, deep) : vec3(7.2, 7.8, 6.4) * mix(1.1, .5, deep);
        // The pines are of a yellower green than their picture.
        if (pine) stain *= vec3(1.3, 1., .85);
      }
      // The needles of the first sheet, of clipped pines and incense cedars, get more light from the
      // sky and less from the sun, or they would be black in the shade of a house.
      if (second == 0. && (picture > 9 && picture < 14 || picture > 23 && picture < 27)) {
        sunlit *= .52;
        ambient *= vec3(2.2, 2.35, 2.3);
      }
      // These cards face the eye. Which side of the crown they are on tells how the sun
      // meets them, else a whole tree would be bright or black by where one stands.
      vec3 outside = (p - tree[2].xyz - vec3(.5, .6, .5) * tree[3].xyz) * vec3(1., .3, 1.);
      rim = vec2(dot(turn(normalize(outside)), ${glsl(sunDirection)}), open ? 1. : second > .6 && second < .9 ? .8 : 0.);
      // But a cloud that stands apart on the far side is lit as well, if the bake says so.
      rim.x = max(rim.x, min(.5, 1.6 * baked - .1));
    #endif
    // Grass leans with the ground: in place of a turn it is given the slope.
    p = tree[0].xyz + (kind == 31 ? p + vec3(0., dot(tree[1].xy, p.xz), 0.) : stand(p)) * tree[0].w;
    p += sway(p, flex);
    #ifdef CAMPUS
      // The balls of a plane do not grow where they get fewer, or they look like leaves.
      if (second == .5 && picture == 2) size /= max(1., tree[1].z);
      // They swing, the wider the further down, and the wave runs down along them.
      if (strand) {
        float down = tree[0].w * float(w.w >> 24) / 25. + (.5 - float(corner >> 1)) * size, beat = 1.7 * time - .7 * down - .45 * p.x + .3 * p.z + tree[0].x;
        p += wind * max(0., down) * vec3(.02 + .035 * sin(beat), 0., .024 * cos(.83 * beat + 1.));
      }
    #endif
    #ifdef SHADOW
      vec3 eye = ${glsl(sunDirection)};
    #else
      vec3 eye = cameraPosition - p;
      float away = length(eye);
      eye /= away;
      size *= smoothstep(.25, .8, away);
      #ifdef CAMPUS
        float lost = smoothstep(12., 45., away * 1.57 / projectionMatrix[1][1]);
        #ifdef SHEER
          // What is blended looks fainter than lines and leaves that one can still tell apart,
          // the slender leaves of a willow most of all: before the sky they would turn grey.
          thin = (strand || curtain ? 2.2 : 1.35) + .5 * lost;
        #else
          // As they shrink to a pixel, needles lose the dark between them, and the mean of
          // their normals faces the sun: without this a tree gets paler step by step.
          if (rim.y > 0.) {
            sunlit *= mix(1., .45, lost);
            ambient *= mix(1., .7, lost);
          }
        #endif
      #endif
    #endif
    vec3 right = normalize(cross(axis, eye)), up = cross(eye, right);
    // Round clusters and clumps face the eye; needles, sprays and twigs keep their axis.
    if (kind > 23 || kind > 3 && kind < 8) up = normalize(up + 1.5 * axis);
    #ifdef CAMPUS
      // Shoots as long as those of ginkgos and zelkovas would lose their limb by that.
      if (second > 0. && second < 1. && picture > 2) up = axis;
      // Half the shoots of a crape myrtle, which has but one picture, are seen from behind.
      if (second == .5 && picture == 7 && lot > .5) right = -right;
    #endif
    float spin = .07 * wind * sin(time * 2.6 + dice * 40.) * flex;
    vec2 q = vec2(corner & 1, corner >> 1) - .5, piece = vec2(.985);
    #ifdef CAMPUS
      // The pictures above and below must not show where one piece hangs on to the next.
      if (strand) { spin = 0.; piece.y = .92; }
    #endif
    // The sprigs leave the sides of their cells empty.
    if (kind > 3 && kind < 8) q.x = q.x * .7 - .03;
    // Azaleas and their leaves close into a carpet: only the bush as a whole is round.
    across = (azalea || kind == 22 || kind == 23 ? .7 : 2.) * q;
    #ifdef CAMPUS
      // So do the shoots of a willow, and what is blended costs even where it is empty.
      if (strand || curtain) q.x *= strand ? .76 : .86;
    #endif
    q += spin * vec2(-q.y, q.x);
    cell = (vec2(picture & 7, picture >> 3) + vec2(q.x, -q.y) * piece + .5) / vec2(8., 4.);
    #ifdef CAMPUS
      // No bunch is as wide as the next. They are drawn larger than life, but only downwards.
      // Where fewer of them stand for all, each gets wider, and leaves as a thin line, but keeps
      // its length: bands would show where pieces overlap, gaps where they part.
      if (strand) q *= vec2(mix(.5, .85, fract(7. * lot)) * min(1., 1.4 / tree[1].z), float(w.w & 255u) / 150. * tree[0].w / max(size, .001));
      if (curtain) q.y *= 2.;
    #endif
    p += size * (right * q.x + up * q.y);
    toSun = vec3(dot(right, ${glsl(sunDirection)}), dot(up, ${glsl(sunDirection)}), dot(eye, ${glsl(sunDirection)}));
    toSky = vec3(dot(right, lean), dot(up, lean), dot(eye, lean));
    // Petals and leaves scatter light mostly onwards: they glow against the sun.
    glow = 1. + 1.6 * pow(max(0., -toSun.z), 5.);
    // Blades of grass are as bright as the lawn they stand in.
    if (kind == 31) {
      toSun = vec3(0., 0., ${(2 * sunDirection.y).toFixed(3)});
      toSky = vec3(0., 0., .6 * lean.y);
    }
    vec4 mvPosition = viewMatrix * vec4(p, 1.);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`

const cardFragment = /* glsl */`
  uniform sampler2D color, detail;
  uniform float frame;
  varying vec2 cell, across;
  varying vec3 toSun, toSky, stain, ambient;
  varying float glow, sunlit, lace, thin;
  #ifdef CAMPUS
    uniform sampler2D secondColor, secondDetail;
    varying float second, lot;
    varying vec2 rim;
    // Needles and young leaves are so small that a fixed cut lets them grow into blobs, and so
    // many that noise on the screen would let the whole crown flicker. The dice for them lie
    // on the picture, in squares as large as a pixel, and move with the tree.
    float dice(vec2 p) { vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float threshold(vec2 texel, float level) {
      vec2 other = vec2(37., 71.) * floor(255. * lot + .5);
      float f = fract(level), g = max(.001, min(f, 1. - f)), h = 2. * g * (1. - g);
      float x = mix(dice(floor(texel * exp2(-floor(level))) + other), dice(floor(texel * exp2(-floor(level) - 1.)) + other + 17.), f);
      // Between two sizes of squares the mean of two dice: spread it evenly again.
      return x < g ? x * x / h : x < 1. - g ? (x - .5 * g) / (1. - g) : 1. - (1. - x) * (1. - x) / h;
    }
  #endif
  #include <fog_pars_fragment>
  void main() {
    vec4 tint = texture2D(color, cell);
    #ifdef CAMPUS
      // Tufts of pine needles are taken sharper, or they would run together.
      float sharp = 1. - .5 * rim.y * (1. - lace);
      vec2 dx = sharp * dFdx(cell), dy = sharp * dFdy(cell);
      if (second > 0.) tint = textureGrad(secondColor, cell, dx, dy);
    #endif
    vec2 grid = fwidth(cell) * vec2(2048., 1024.);
    // A noisy threshold keeps the coverage of flowers smaller than a few pixels.
    float tiny = smoothstep(3., 16., max(grid.x, grid.y));
    float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy + frame * 5.588238, vec2(.06711056, .00583715))));
    #ifdef CAMPUS
      // With the same noise for every card, the hundreds of tufts of a clipped pine that lie
      // behind each other would hide no more than one of them.
      if (second < .25 && cell.y > .75 && cell.x < .25) noise = fract(noise + 7. * lot);
    #endif
    float cut = mix(.45, .02 + thin * noise, max(tiny, lace));
    #ifdef CAMPUS
      float level = log2(max(length(vec2(dFdx(cell.x), dFdy(cell.x)) * 2048.), length(vec2(dFdx(cell.y), dFdy(cell.y)) * 1024.)));
      // Pines, whose tufts stand against the sky, take calmer dice, and so do the twigs of a
      // dawn redwood. The cut of a cedar falls with distance, or its shoots would break into pieces.
      if (rim.y > 0. || second < .25 && cell.y > .75 && abs(cell.x - .5) < .125) cut = mix(.45, lace > .5 ? mix(.37, .3, smoothstep(2., 4., level)) : max(.02, mix(.33, thin * threshold(cell * vec2(2048., 1024.), max(0., level)), .55)), smoothstep(.5, 2., level));
      // Bright leaves would flicker more than dark ones: the dice of a closed coat rest as well.
      if (lot < -.5) cut = mix(.45, .02 + thin * threshold(cell * vec2(2048., 1024.), max(0., level)), tiny);
    #endif
    if (tint.a < cut) discard;
    #ifdef SHADOW
      gl_FragColor = vec4(1.);
    #else
      vec4 relief = texture2D(detail, cell);
      #ifdef CAMPUS
        if (second > 0.) relief = textureGrad(secondDetail, cell, dx, dy);
      #endif
      vec2 slope = relief.xy * 2. - 1.;
      vec3 normal = vec3(slope, sqrt(max(.02, 1. - dot(slope, slope))));
      // A clump is many clusters, already shaded by each other in its picture.
      float clump = step(.25, cell.y) * step(cell.y, .5);
      float hollow = relief.b * mix(1.35 * relief.b, 1., clump);
      // A cluster is a ball of petals: one side of it shades the other.
      vec3 ball = vec3(across, sqrt(max(.1, 1. - dot(across, across))));
      float facing = dot(normal, toSun), side = mix(.7 + .55 * smoothstep(-.8, .7, dot(ball, toSun)), 1.1, .75 * clump);
      #ifdef CAMPUS
        facing = mix(facing, rim.x, .6 * rim.y);
        side *= mix(1., .75 + .5 * smoothstep(-.6, .6, rim.x), rim.y);
      #endif
      float front = .6 * max(facing, 0.) * mix(.6 - .5 * clump, 1., relief.b), back = .4 * max(-facing, 0.) * relief.a * glow;
      vec3 albedo = tint.rgb * stain;
      vec3 light = sunlit * side * ${glsl(sunlight)} * (front + back * mix(vec3(1.), albedo, .6))
        + ambient * hollow * max(.2, 1. + .7 * dot(normal, toSky) + mix(1.1, .5, clump) * dot(ball, toSky));
      gl_FragColor = vec4(albedo * light, 1.);
      #include <fog_fragment>
    #endif
  }`

// Bare shoots and young leaves, blended: the smaller pictures keep the share that they cover,
// and nothing changes from frame to frame.
const lacyFragment = /* glsl */`
  uniform sampler2D secondColor, secondDetail;
  varying vec2 cell, rim;
  varying vec3 toSun, toSky, stain, ambient;
  varying float glow, sunlit, thin, second;
  #include <fog_pars_fragment>
  void main() {
    // One picture sharper than usual, or thin lines would run together.
    vec4 tint = texture2D(secondColor, cell, -1.);
    #ifdef DEEP
      if (tint.a < .15) discard;
      gl_FragColor = vec4(1.);
    #else
      if (tint.a < .01) discard;
      vec4 relief = texture2D(secondDetail, cell, -1.);
      vec2 slope = relief.xy * 2. - 1.;
      vec3 normal = vec3(slope, sqrt(max(.02, 1. - dot(slope, slope)))), albedo = tint.rgb * stain;
      // A thin leaf lets through about as much light as it throws back, the sun's as well as
      // that of the sky, and what comes through is yellower. Wood lets nothing through.
      float facing = mix(dot(normal, toSun), rim.x, .4 * rim.y);
      vec3 through = albedo * mix(vec3(1.), second > .78 ? vec3(1.15, .95, .7) : vec3(1., 1.1, .7), relief.a);
      vec3 light = sunlit * ${glsl(sunlight)} * .6 * (max(facing, 0.) * albedo + max(-facing, 0.) * relief.a * glow * through)
        + ambient * mix(relief.b, 1., .5) * mix(max(.2, 1. + .7 * dot(normal, toSky)) * albedo, through, .7 * relief.a);
      gl_FragColor = vec4(light, 1. - pow(1. - tint.a, thin));
      #include <fog_fragment>
    #endif
  }`

const barkVertex = /* glsl */`
  ${common}
  attribute vec4 spot, facing;
  attribute vec2 grain;
  varying vec3 outward, skyward, world;
  varying vec2 skin;
  varying float foot, solid;
  uniform float lines;
  #ifdef MOTTLED
    varying vec3 grown;
    varying float slender;
  #endif
  #include <fog_pars_vertex>
  void main() {
    illuminate(int(spot.w));
    // Limp wood is thin; negative numbers are the shade between thick limbs.
    float limp = max(0., facing.w), slim = .0015 * pow(60., 1. - limp) * tree[0].w;
    ambient *= 1. - .8 * max(0., -facing.w);
    #ifdef CAMPUS
      // The body of a bush that is lit from outside shows between its leaves; a trunk does not.
      #ifndef STEM
        if ((state() & 8) > 0) ambient *= 3.;
      #endif
    #endif
    vec3 p = tree[2].xyz + spot.xyz / 65535. * tree[3].xyz;
    foot = p.y;
    #ifdef MOTTLED
      // No two trees peel alike.
      grown = p * tree[0].w + tree[0].xyz;
      slender = limp;
    #endif
    p = tree[0].xyz + stand(p) * tree[0].w;
    p += sway(p, limp);
    outward = turn(facing.xyz);
    #ifdef CAMPUS
      outward.y -= dot(slant(foot), outward.xz);
    #endif
    // Twigs finer than a pixel are drawn a pixel wide, but not everywhere.
    #ifdef SHADOW
      solid = 1.;
    #else
      float least = 1.1 * distance(cameraPosition, p) / (projectionMatrix[1][1] * lines);
      solid = min(1., slim / least);
      #ifdef SHEER
        // Blended lines look thinner than they are. (A cube's cameras mirror: abs.)
        solid = pow(abs(solid), .75);
      #endif
      p += outward * max(0., least - slim) * step(.001, limp);
    #endif
    skyward = lean;
    world = p;
    skin = grain / 1024.;
    vec4 mvPosition = viewMatrix * vec4(p, 1.);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`

const barkFragment = /* glsl */`
  uniform sampler2D bark, barkNormal;
  uniform vec3 stain;
  uniform float lichen;
  varying vec3 outward, skyward, world, ambient;
  varying vec2 skin;
  varying float foot, sunlit, solid;
  uniform float frame;
  #ifdef MOTTLED
    // Bark that peels in plates: fresh, weathered and old, then that of the shoots.
    uniform vec3 tones[4];
    varying vec3 grown;
    varying float slender;
    float dice(ivec3 p) {
      uint h = uint(p.x) * 374761393u ^ uint(p.y) * 668265263u ^ uint(p.z) * 1610612741u;
      h = (h ^ h >> 13) * 1274126177u;
      return float((h ^ h >> 16) & 65535u) / 65535.;
    }
    float noise(vec3 p) {
      ivec3 i = ivec3(floor(p));
      vec3 f = fract(p);
      f *= f * (3. - 2. * f);
      vec4 a = vec4(dice(i), dice(i + ivec3(1, 0, 0)), dice(i + ivec3(0, 1, 0)), dice(i + ivec3(1, 1, 0)));
      vec4 b = vec4(dice(i + ivec3(0, 0, 1)), dice(i + ivec3(1, 0, 1)), dice(i + ivec3(0, 1, 1)), dice(i + ivec3(1, 1, 1)));
      a = mix(a, b, f.z);
      return mix(mix(a.x, a.y, f.x), mix(a.z, a.w, f.x), f.y);
    }
    // Plates of about 10 × 20 cm with ragged edges.
    float plates(vec3 p, float ragged) { return .65 * noise(p * vec3(11., 5., 11.)) + .35 * noise(p * vec3(27., 13., 27.)) + ragged; }
    #ifdef PLATED
      // How far it is to the crack around a plate, and the dice of that plate.
      vec2 cracked(vec3 p) {
        ivec3 i = ivec3(floor(p - .5));
        vec3 best = vec3(9.);
        for (int k = 0; k < 8; k++) {
          ivec3 c = i + ivec3(k & 1, k >> 1 & 1, k >> 2);
          vec3 away = vec3(c) + .5 + .8 * (vec3(dice(c), dice(c + 71), dice(c - 53)) - .5) - p;
          float d = dot(away, away);
          best = d < best.x ? vec3(d, best.x, dice(c + 19)) : vec3(best.x, min(best.y, d), best.z);
        }
        return vec2(sqrt(best.y) - sqrt(best.x), best.z);
      }
    #endif
  #endif
  #include <fog_pars_fragment>
  void main() {
    #ifdef SHEER
      // What the sky or another crown shines through is drawn on its own.
      if (solid < .98 != (FAINT > 0)) discard;
    #else
      if (solid < .98 && fract(52.9829189 * fract(dot(gl_FragCoord.xy + frame * 5.588238, vec2(.06711056, .00583715)))) > solid) discard;
    #endif
    #ifdef SHADOW
      gl_FragColor = vec4(1.);
    #else
      vec3 normal = normalize(outward);
      vec3 dx = dFdx(world), dy = dFdy(world);
      vec2 sx = dFdx(skin), sy = dFdy(skin);
      vec3 across = cross(dy, normal), along = cross(normal, dx);
      vec3 s = across * sx.x + along * sy.x, t = across * sx.y + along * sy.y;
      vec3 bump = texture2D(barkNormal, skin).xyz * 2. - 1.;
      float unit = inversesqrt(max(1e-12, max(dot(s, s), dot(t, t))));
      normal = normalize(1.4 * (s * bump.x + t * bump.y) * unit + normal * bump.z);
      vec3 photo = texture2D(bark, skin).rgb, broad = texture2D(bark, skin * .19 + .37).rgb;
      // Dark cracks, and pale lichen in patches.
      vec3 albedo = photo * mix(.45, 1.5, smoothstep(.06, .3, photo.g)) * stain;
      albedo = mix(albedo, vec3(.17, .18, .15), .5 * lichen * smoothstep(.16, .24, broad.g) * smoothstep(.1, .22, photo.g));
      #ifdef PLATED
        // Thick plates between dark cracks; from PLATED metres up, and on limbs, the thin
        // bark of young wood, which comes off in flakes.
        float blur = clamp(9. * length(dx + dy), 0., 1.);
        vec2 plate = cracked((grown + .05 * noise(grown * 17.) + .02 * noise(grown * 47.)) * PLATES);
        float young = max(smoothstep(PLATED, PLATED + 2.5, foot + 2. * noise(grown * 2.3) - 1.), smoothstep(.06, .22, slender));
        float raised = mix(smoothstep(-.05, .32, plate.x + .5 * (photo.g - .075)), .75, max(blur, young));
        albedo = mix(tones[2], mix(tones[0], tones[1], plate.y), raised);
        albedo = mix(albedo, tones[3] * mix(.65, 1.3, noise(grown * vec3(21., 12., 21.))), young) * mix(1., photo.g / .075, .35);
        // The low sun catches the edges of the plates.
        normal = normalize(normal - .012 * (across * dFdx(raised) + along * dFdy(raised)) / max(1e-9, dot(dx, across)));
      #elif defined(MOTTLED)
        float blur = 5. * length(dx + dy), ragged = 1.2 * (photo.g - broad.g), edge = .02 + .3 * blur;
        float weathered = smoothstep(.55 - edge, .55 + edge, plates(grown, ragged)), old = smoothstep(-edge, edge, plates(grown.zyx + 7.3, ragged) - mix(.6, .47, smoothstep(2.2, .3, foot)) - .08 * smoothstep(2.5, 5., foot));
        albedo = mix(mix(tones[0], tones[1], weathered), tones[2], old) * mix(1., photo.g / .075, .3 + .3 * old);
        albedo = mix(albedo, tones[3], smoothstep(.25, .5, slender));
      #endif
      // Moss creeps up the shaded foot of old trunks.
      albedo = mix(albedo, vec3(.05, .075, .018), .55 * smoothstep(.5, .05, foot + .25 * bump.x) * smoothstep(-.2, .6, -normal.x));
      vec3 eye = normalize(cameraPosition - world), halfway = normalize(eye + ${glsl(sunDirection)});
      float sheen = .05 * pow(max(dot(normal, halfway), 0.), 14.) * (1. + 6. * pow(1. - max(dot(eye, halfway), 0.), 4.)) * smoothstep(0., .3, stain.g);
      vec3 light = ambient * (1. + .9 * dot(normal, skyward));
      float sun = sunlit * max(dot(normal, ${glsl(sunDirection)}), 0.);
      gl_FragColor = vec4(albedo * (light + sun * ${glsl(sunlight)}) + sheen * sunlit * ${glsl(sunlight)}, 1.);
      #ifdef SHEER
        gl_FragColor.a = solid;
      #endif
      #include <fog_fragment>
    #endif
  }`

// Bark photograph and a factor for its colour; for bark in plates their tones instead: of a
// plane, or two of plates, cracks, young wood, with the height up to which these plates are
// thick and how many of them there are to a metre.
const skins = {
  cedar: ['sakura', [0.8, 0.6, 0.45]], redwood: ['sakura', [1.1, 0.72, 0.52]], cherry: ['sakura', [0.42, 0.39, 0.4]], pine: ['sakura', [0.75, 0.56, 0.42]], plane: ['platanus', [5.6, 7.2, 8.6]],
  ginkgo: ['platanus', [1, 1, 1], [[0.19, 0.163, 0.13], [0.14, 0.118, 0.093], [0.045, 0.036, 0.028], [0.17, 0.15, 0.122]], '99.', 'vec3(30., 5., 30.)'],
  maple: ['platanus', [1, 1, 1], [[0.15, 0.125, 0.095], [0.11, 0.092, 0.07], [0.075, 0.062, 0.048], [0.11, 0.055, 0.038]]],
  crape: ['platanus', [1, 1, 1], [[0.49, 0.405, 0.305], [0.36, 0.295, 0.225], [0.3, 0.18, 0.11], [0.27, 0.185, 0.125]]],
  willow: ['platanus', [1, 1, 1], [[0.2, 0.15, 0.115], [0.145, 0.108, 0.082], [0.036, 0.026, 0.019], [0.17, 0.142, 0.08]], '99.', 'vec3(20., 3.2, 20.)'],
  ...Object.fromEntries(['zelkova-campus', 'zelkova1'].map(name => [name, ['platanus', [1, 1, 1], [[0.1, 0.09, 0.075], [0.07, 0.062, 0.051], [0.082, 0.059, 0.042], [0.082, 0.068, 0.054]]]])),
  'plane-campus': ['platanus', [1, 1, 1], [[0.47, 0.53, 0.45], [0.34, 0.36, 0.29], [0.22, 0.165, 0.15], [0.16, 0.14, 0.1]]],
  'pine-campus': ['platanus', [1, 1, 1], [[0.2, 0.185, 0.16], [0.12, 0.105, 0.09], [0.036, 0.03, 0.024], [0.196, 0.1, 0.056]], '3.2', 'vec3(16., 6.5, 16.)'],
  pine3: ['platanus', [1, 1, 1], [[0.2, 0.17, 0.14], [0.13, 0.108, 0.088], [0.045, 0.036, 0.028], [0.19, 0.115, 0.07]], '4.5', 'vec3(24., 8., 24.)'],
  pine2: ['platanus', [1, 1, 1], [[0.25, 0.21, 0.165], [0.16, 0.135, 0.105], [0.045, 0.034, 0.026], [0.155, 0.115, 0.082]], '1.4', 'vec3(22., 9., 22.)'],
  zelkova: ['platanus', [2.8, 3.2, 3.4]], rose: ['sakura', [0.35, 0.4, 0.16]], tuft: ['sakura', [1, 1, 1]], brush: ['sakura', [1, 1, 1]], hedge: ['sakura', [0.045, 0.075, 0.025]], shrub: ['sakura', [0.13, 0.2, 0.06]],
  ...Object.fromEntries(['cedar1', 'cedar2'].map(name => [name, ['platanus', [1, 1, 1], [[0.037, 0.036, 0.032], [0.023, 0.022, 0.019], [0.009, 0.008, 0.007], [0.028, 0.025, 0.02]], '99.', 'vec3(16., 6.5, 16.)']])),
  ...Object.fromEntries(['hedge1', 'hedge2', 'shrub3'].map(name => [name, ['sakura', [0.33, 0.74, 0.22]]])),
  // What shows through the coat of a juniper is more of it, in shade.
  shrub4: ['sakura', [0.42, 0.88, 0.26]], shrub5: ['sakura', [0.42, 0.88, 0.26]],
  juniper: ['sakura', [0.42, 0.88, 0.26]], ivy: ['sakura', [0.45, 0.37, 0.3]],
  forsythia: ['sakura', [0.6, 0.5, 0.36]],
}

async function picture(url, color) {
  const texture = await new THREE.TextureLoader().loadAsync(url)
  if (color) texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}
// Color and detail of one sheet of cards.
const sheet = async file => {
  const maps = await Promise.all([picture(at(`trees/${file}-color.png`), true), picture(at(`trees/${file}-detail.png`))])
  for (const map of maps) map.flipY = false
  return maps
}
// The shapes of the plaza and, with the campus around it, those that its zones have planted
// and the second sheet, whose pictures the trees of every zone need. All of it is there before
// the first picture, so that no tree appears late.
async function load(own, campus) {
  const binary = async url => {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
    return response.arrayBuffer()
  }
  const shapes = names => Promise.all(names.map(async name => [name, unpack(await binary(at(`trees/${name}.bin`)))]))
  const [others, near, second, lights, [color, detail], ...bark] = await Promise.all([
    // The short lists go first, since much waits for them.
    campus ? planted(index).then(names => shapes(names.map(fileOf).filter(name => !own.includes(name)))) : [],
    shapes(own), campus ? sheet('campus') : null, binary(`${lightmaps}/trees.bin`), sheet('atlas'),
    ...['sakura', 'platanus'].flatMap(name => [picture(at(`trees/${name}-color.webp`), true), picture(at(`trees/${name}-normal.webp`))]),
  ])
  for (const map of bark) map.wrapS = map.wrapT = THREE.RepeatWrapping
  return { kinds: Object.fromEntries([...near, ...others]), second, lights: new Uint8Array(lights), color, detail, bark: { sakura: bark.slice(0, 2), platanus: bark.slice(2) } }
}

function lookup(data, format, type, Type, internal, lines = Math.ceil(data.length / 4 / 2048)) {
  const width = 2048, padded = new Type(width * lines * 4)
  padded.set(data)
  const texture = new THREE.DataTexture(padded, width, lines, format, type)
  if (internal) texture.internalFormat = internal
  texture.needsUpdate = true
  return texture
}

// Light of all plants in one texture. Each zone owns whole lines of it, which
// return to the pool when the zone leaves.
function createStore(uniform, data, spare) {
  const lineBytes = 2048 * 4
  let texture, free = []
  const replace = (data, lines) => {
    const old = texture
    texture = uniform.value = lookup(data, THREE.RGBAFormat, THREE.UnsignedByteType, Uint8Array, null, lines)
    // Before its first upload a texture must not be asked for a part of it.
    texture.onUpdate = ({ userData }) => { userData.uploaded = true }
    old?.dispose()
  }
  const first = Math.ceil(data.length / lineBytes)
  replace(data, first + spare)
  if (spare) free.push([first, first + spare])
  const release = (from, to) => {
    free.push([from, to])
    free.sort((a, b) => a[0] - b[0])
    free = free.reduce((list, [a, b]) => (list.at(-1)?.[1] === a ? list.at(-1)[1] = b : list.push([a, b]), list), [])
  }
  return {
    release,
    // Copies the light of a zone and returns its lines.
    keep(bytes) {
      const lines = Math.ceil(bytes.length / lineBytes)
      let gap = free.find(([a, b]) => b - a >= lines)
      if (!gap) {
        const { data, height } = texture.image, more = Math.max(lines, Math.ceil(height / 2))
        replace(data, height + more)
        release(height, height + more)
        gap = free.find(([a, b]) => b - a >= lines)
      }
      const from = gap[0]
      gap[0] += lines
      free = free.filter(([a, b]) => b > a)
      texture.image.data.set(bytes, from * lineBytes)
      if (texture.userData.uploaded) for (let k = 0; k < lines; k++) texture.addUpdateRange((from + k) * lineBytes, lineBytes)
      texture.needsUpdate = true
      return [from, from + lines]
    },
  }
}

// Beyond the kerb the baked light is too coarse for the shade at the foot of a
// trunk: a soft dark patch on the ground stands in for it.
function footings(trees, level) {
  const position = [], color = [], index = []
  for (const { name, row: [x, base, z], scale } of trees) {
    if (/hedge|shrub|brush|tuft|rose|forsythia|ivy/.test(name)) continue
    const first = position.length / 3
    for (let k = -1; k < 12; k++) {
      const r = k < 0 ? 0 : 0.95 * scale, px = x + r * Math.cos(k * Math.PI / 6), pz = z + r * Math.sin(k * Math.PI / 6), ground = level(px, -pz)
      position.push(px, (Number.isFinite(ground) ? ground : base + 0.04) + 0.025, pz)
      color.push(0, 0, 0, k < 0 ? 0.85 : 0)
      if (k >= 0) index.push(first, first + 1 + (k + 1) % 12, first + 1 + k)
    }
  }
  const geometry = new THREE.BufferGeometry().setIndex(index)
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 4))
  return geometry
}

// Ways to draw the wood, and the distance up to which each of them serves.
const levels = [['fine', 'fineIndices', 2.5], ['fine', 'fineThick', 6], ['fine', 'fineBold', 12], ['coarse', 'coarseIndices', 26], ['coarse', 'coarseThick', 55], ['coarse', 'trunk', Infinity]]
const square = 40
// Plants no higher than the walker, and the part of a chunk that far plants make do with.
const low = /^(shrub|hedge|ivy)/, few = 1 / 4

// `height`: given when the campus surrounds the plaza. It answers the level of
// the ground at (x, y), or NaN where that is not known (yet). The random woods
// that stand in for the campus are left out then, and add() and remove() plant
// its zones. `felled(x, y)` names the plants of the grove that give way to it.
export async function createTrees(time, blocked, { height, felled = () => false } = {}) {
  const { kinds, lights, color, detail, second, bark } = await load([...new Set(grove.map(t => t[0]))], Boolean(height))
  let first = 0
  const words = []
  for (const [name, kind] of Object.entries(kinds)) {
    kind.first = first
    kind.near = kind.cards - kind.far
    // Crowns whose lights blend into each other: those of the second sheet, pines and cedars.
    kind.blends = /pine|cedar/.test(name) || kind.cardWords.some((word, i) => i % 4 === 2 && word >>> 31)
    // Bare shoots and young leaves, through which one sees the sky.
    kind.sheer = Boolean(height) && /plane\d-|ginkgo|crape|zelkova(0-|1)|maple|willow|ivy/.test(name)
    // How much further than blossom fine twigs and needles are drawn in full,
    // and how much further the wood of leafless crowns. On the campus the thin limbs of the
    // planes stay until their shoots hide the change.
    kind.keep = /willow/.test(name) ? 3 : /plane\d-|ginkgo|crape/.test(name) ? 1.4 : /plane|maple|brush/.test(name) ? 2.2 : /zelkova|pine|cedar|redwood|hedge/.test(name) ? 1.7 : 1
    // At so many times that distance the first and the last picture made for afar comes in:
    // late for bare shoots, whose few large ones still look like many, early for the short
    // shoots of a crape myrtle.
    kind.change = /plane\d-|ginkgo/.test(name) ? [2.2, 3.4] : /willow/.test(name) ? [1.6, 2.4] : /crape/.test(name) ? [1, 1.4] : [1.6, 2.2]
    kind.bare = /plane\d-/.test(name) ? 2.2 : /plane|ginkgo|cherry3|zelkova(0-|1)|maple|willow|crape|ivy/.test(name) ? 1.7 : 1
    first += kind.cards
    // Zones store merged light, for which the nodes change places.
    if (height) {
      const { rank } = kind.order = arrange(kind)
      for (let k = 0; k < kind.cards; k++) kind.cardWords[4 * k + 1] = kind.cardWords[4 * k + 1] & 65535 | rank[kind.cardWords[4 * k + 1] >>> 16] << 16
      for (const spots of [kind.finePosition, kind.coarsePosition]) for (let i = 3; i < spots.length; i += 4) spots[i] = rank[spots[i]]
    }
    words.push(kind.cardWords)
  }
  const cards = new Uint32Array(first * 4)
  words.reduce((at, w) => (cards.set(w, at), at + w.length), 0)
  if (grove.reduce((sum, [name]) => sum + kinds[name].nodes, 0) * 8 !== lights.length) throw new Error('나무와 빛 자료 불일치: npm run bake')
  // Places of the grove's light in the texture, and that light in new order.
  let node = 0
  const offsets = grove.map(([name]) => { const at = node; node += height ? kinds[name].order.lights(0) : kinds[name].nodes; return at })
  let baked = lights
  if (height) {
    baked = new Uint8Array(node * 8)
    const [from, to] = [lights, baked].map(bytes => new Uint32Array(bytes.buffer))
    let at = 0
    grove.forEach(([name], i) => {
      const { nodes, order: { rank } } = kinds[name]
      for (let k = 0; k < nodes; k++, at += 2) {
        const place = 2 * (offsets[i] + rank[k])
        to[place] = from[at]
        to[place + 1] = from[at + 1]
      }
    })
  }

  const uniforms = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), time, wind: { value: 1 }, frame: { value: 0 }, lines: { value: 720 },
    cards: { value: lookup(cards, THREE.RGBAIntegerFormat, THREE.UnsignedIntType, Uint32Array, 'RGBA32UI') },
    lights: { value: null }, color: { value: color }, detail: { value: detail },
    ...second && { secondColor: { value: second[0] }, secondDetail: { value: second[1] } },
  }
  const store = createStore(uniforms.lights, baked, height ? 512 : 0)

  // `light`: place of its first light in the texture, `merge`: see nodes.js.
  function plant(name, x, y, degrees, scale, base, slope, light, state = 0) {
    const kind = kinds[name], a = THREE.MathUtils.degToRad(degrees), { low, extent } = kind, top = low[1] + extent[1]
    const lean = height ? anywhere.leanOf(degrees).map(v => Math.round(64 * v)) : [0, 0], [half, end] = [top - extent[1] / 2, top].map(up => scale * anywhere.bend(up, top) / 64), more = end * Math.hypot(...lean) / 2
    const reach = scale * Math.hypot(...extent) / 2 + more, wide = scale * Math.hypot(extent[0], extent[2]) / 2 + more
    return { name, kind, scale, reach, wide, order: 0, center: new THREE.Vector3(x + half * lean[0], base + scale * (low[1] + extent[1] / 2), -y + half * lean[1]),
      row: Float32Array.of(x, base, -y, scale, ...(name === 'tuft0' ? slope : [Math.cos(a) + 4 * lean[0], Math.sin(a) + 4 * lean[1]]), 1, 1 + 2 * state, ...low, kind.first, ...extent, light) }
  }
  // Plants in one square are looked at together: is any of it in the picture,
  // and is all of it so far away that every plant is a trunk and some clumps?
  // The rows for that are the same from everywhere and wait here, ready to copy.
  const box = new THREE.Box3(), corner = new THREE.Vector3()
  function sow(trees) {
    return [...Map.groupBy(trees, ({ center: { x, z } }) => `${Math.floor(x / square)} ${Math.floor(z / square)}`).values()].map(trees => {
      box.makeEmpty()
      for (const { center, reach } of trees) for (const s of [-reach, reach]) box.expandByPoint(corner.copy(center).addScalar(s))
      const center = box.getCenter(new THREE.Vector3()), distant = trees.filter(t => t.name !== 'tuft0')
      const [crowns, bushes, haze] = [t => !t.kind.sheer && !low.test(t.name), t => !t.kind.sheer && low.test(t.name), t => t.kind.sheer].map(fits => {
        const list = distant.filter(fits), rows = new Float32Array(16 * list.length)
        list.forEach(({ kind, row }, i) => {
          rows.set(row, 16 * i)
          rows[16 * i + 6] = Math.sqrt((kind.far || kind.near) / chunk)
          rows[16 * i + 11] = row[11] + (kind.far && kind.near)
        })
        return rows
      })
      // A quarter of the cards, each twice as wide, covers as much.
      const [thinCrowns, thinBushes] = [crowns, bushes].map(rows => rows.map((value, i) => (i % 16 === 6 ? value / Math.sqrt(few) : value)))
      const stems = [...Map.groupBy(distant, t => t.name)].filter(([name]) => kinds[name].trunk).map(([name, list]) => {
        const rows = new Float32Array(16 * list.length)
        list.forEach(({ row }, i) => rows.set(row, 16 * i))
        return [name, rows]
      })
      return { trees, center, radius: Math.max(...trees.map(t => t.center.distanceTo(center) + t.reach)), kinds: [...new Set(trees.map(t => t.kind))], crowns, bushes, thinCrowns, thinBushes, haze, stems, order: 0 }
    })
  }

  const own = grove.map(([name, x, y, degrees, scale], i) => plant(name, x, y, heading(name, x, y, degrees), scale, rooted(name, x, y, scale), gradient(x, y), offsets[i]))
    .filter((_, i) => !felled(grove[i][1], grove[i][2]))
  const beyond = height ? [] : woods(blocked).map(([name, x, y, degrees, scale, light]) => plant(name, x, y, heading(name, x, y, degrees), scale, rooted(name, x, y, scale), gradient(x, y), offsets[light]))
  const trees = [...own, ...beyond]
  // Squares of the grove, then of everything else.
  let near = sow(own), cells = [...near, ...sow(beyond)]

  const quads = new THREE.BufferAttribute(new Uint16Array(Array.from({ length: chunk }, (_, i) => [0, 1, 2, 2, 1, 3].map(k => i * 4 + k)).flat()), 1)
  const shaded = (vertexShader, fragmentShader, own, defines = {}) => new THREE.ShaderMaterial({ uniforms: { ...uniforms, ...own }, vertexShader, fragmentShader, defines, fog: true })
  const leafy = shaded(cardVertex, cardFragment, {}, height ? { CAMPUS: 1 } : {})
  leafy.side = THREE.DoubleSide
  // Drawn after the water, from the back to the front. What the target's alpha holds stays (post.js).
  const sheer = { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }
  const lacy = Object.assign(shaded(cardVertex, lacyFragment, {}, { CAMPUS: 1, SHEER: 1 }), sheer, { side: THREE.DoubleSide, depthWrite: false })
  // Afterwards the denser parts of those within 90 m leave their depth: by it the picture finds
  // its past (post.js), or crowns would dissolve as soon as one walks.
  const deep = Object.assign(shaded(cardVertex, lacyFragment, {}, { CAMPUS: 1, SHEER: 1, DEEP: 1 }), { side: THREE.DoubleSide, colorWrite: false, transparent: true, blending: THREE.NoBlending })
  // Wood thinner than a pixel comes after all the thicker wood and leaves no depth, or the
  // crowns behind it would be missing where it lets one see through.
  const woody = Object.fromEntries(Object.keys(kinds).map(name => {
    const [photo, stain, tones, plated, plates] = skins[name] ?? skins[name.replace(/\d/, '')], color = rgb => new THREE.Vector3(...rgb), { sheer: thin } = kinds[name]
    const [thick, faint] = (thin ? [0, 1] : [null]).map(FAINT => shaded(barkVertex, barkFragment, {
      bark: { value: bark[photo][0] }, barkNormal: { value: bark[photo][1] }, stain: { value: color(stain) }, lichen: { value: /cherry/.test(name) ? 1 : 0 }, ...tones && { tones: { value: tones.map(color) } },
    }, { ...height && { CAMPUS: 1 }, ...name === 'pine4' && { STEM: 1 }, ...tones && { MOTTLED: 1 }, ...plated && { PLATED: plated, PLATES: plates }, ...thin && { SHEER: 1, FAINT } }))
    if (thin) for (const material of [thick, faint]) Object.assign(material, sheer, { depthWrite: material === thick })
    return [name, [thick, faint]]
  }))
  const shapes = Object.fromEntries(Object.entries(kinds).map(([name, kind]) => {
    const attributes = Object.fromEntries(['fine', 'coarse'].map(mesh => [mesh, {
      spot: new THREE.BufferAttribute(kind[`${mesh}Position`], 4), facing: new THREE.BufferAttribute(kind[`${mesh}Normal`], 4, true),
      grain: new THREE.BufferAttribute(kind[`${mesh}UV`], 2), index: new THREE.BufferAttribute(kind[`${mesh}Index`], 1),
    }]))
    return [name, attributes]
  }))

  // Rows of one draw call. They grow with the picture that needs the most.
  class Pile {
    count = 0
    constructor(index, attributes, material, order, layer, room) {
      Object.assign(this, { index, attributes, geometry: new THREE.InstancedBufferGeometry() })
      this.widen(Math.max(1, Math.ceil(room)))
      const mesh = this.mesh = new THREE.Mesh(this.geometry, material)
      mesh.frustumCulled = false
      mesh.renderOrder = order
      mesh.layers.set(layer)
    }
    widen(room) {
      const { geometry, index, attributes } = this, rows = new THREE.InstancedBufferAttribute(new Float32Array(room * 16), 16)
      if (this.rows) {
        rows.array.set(this.rows)
        // Three.js notes the number of rows once: have it forget the old ones,
        // but not the shape, which other draw calls share.
        geometry.setIndex(null)
        for (const key in attributes) geometry.deleteAttribute(key)
        geometry.dispose()
      }
      geometry.setIndex(index)
      for (const key in attributes) geometry.setAttribute(key, attributes[key])
      rows.setUsage(THREE.DynamicDrawUsage)
      geometry.setAttribute('tree', rows)
      this.rows = rows.array
    }
    // One row, or many at once.
    push(rows) {
      const end = 16 * this.count + rows.length
      if (end > this.rows.length) this.widen(Math.ceil(Math.max(end, 1.5 * this.rows.length) / 16))
      this.rows.set(rows, end - rows.length)
      this.count = end / 16
    }
    close() {
      const { mesh, geometry, count } = this
      mesh.visible = count > 0
      geometry.instanceCount = count
      if (!count) return
      const { tree } = geometry.attributes
      tree.clearUpdateRanges()
      tree.addUpdateRange(0, count * 16)
      tree.needsUpdate = true
    }
  }

  // Room for every tree of the plaza at its fullest.
  const room = trees.reduce((sum, { kind }) => sum + (kind.near + kind.far) / chunk, 0), census = Object.groupBy(trees, t => t.name)
  const byOrder = (a, b) => a.order - b.order
  // One set of meshes per view; `layer` decides which camera sees them.
  function stand(layer) {
    const group = new THREE.Group()
    const crowns = new Pile(quads, {}, leafy, 0.5, layer, room), haze = new Pile(quads, {}, lacy, 1.5, layer, 1), veil = new Pile(quads, {}, deep, 1.6, layer, 1)
    const thin = new Pile(quads, {}, leafy, 0.5, layer, 1)
    thin.geometry.setDrawRange(0, 6 * chunk * few)
    const stems = Object.fromEntries(Object.keys(kinds).map(name => [name, levels.map(([mesh, count]) => {
      const { index, ...attributes } = shapes[name][mesh], [thick, faint] = woody[name], pile = new Pile(index, attributes, thick, faint ? 1.4 : 0, layer, census[name]?.length ?? 1)
      pile.geometry.setDrawRange(0, kinds[name][count])
      if (faint) {
        const mesh = new THREE.Mesh(pile.geometry, faint)
        mesh.frustumCulled = false
        mesh.renderOrder = 1.45
        mesh.layers.set(layer)
        pile.mesh.add(mesh)
      }
      pile.mesh.name = `${name} ${count}`
      return pile
    })]))
    const piles = [crowns, thin, haze, veil, ...Object.values(stems).flat()], visible = [], distant = []
    group.add(...piles.map(pile => pile.mesh))
    const row = new Float32Array(16), sphere = new THREE.Sphere()
    // `near` is the distance up to which a crown is drawn in full; at twice
    // that distance clumps have replaced the thinned-out sprigs.
    const spread = (pile, row, source, first, cards, wanted, fade) => {
      row[7] = source[7] - 1 + fade
      for (let k = 0; k * chunk < wanted; k++) {
        // The last chunk grows in smoothly while walking closer.
        const share = Math.min(1, wanted / chunk - k)
        row[6] = Math.sqrt(cards / wanted) * (wanted < chunk ? 1 : Math.sqrt(share))
        row[11] = source[11] + first + k * chunk
        pile.push(row)
      }
    }
    // `trees`, `bushes`: from where on those far away get by with fewer cards.
    // `shore`: in a mirror, how far from the eye the water begins.
    group.fill = (eye, frustum, zoom, near, { mirror = false, shore = 0, among = cells, trees = Infinity, bushes = Infinity } = {}) => {
      for (const pile of piles) pile.count = 0
      visible.length = distant.length = 0
      // From here on a plant looks the same however far away it is.
      const steps = mirror ? 1.6 : 1
      for (const name in kinds) {
        const kind = kinds[name], { far, bare, keep } = kind
        kind.settled = name === 'tuft0' ? 4 * near : Math.max(levels.at(-2)[2] * bare / steps, far ? Math.max(2.2 * near * keep, 4 * near * Math.sqrt(far / chunk)) : near * keep * Math.sqrt(kind.near / chunk), /willow/.test(name) ? kind.change[1] * near * keep : 0)
      }
      for (const cell of among) {
        sphere.center.copy(cell.center)
        sphere.radius = cell.radius
        if (mirror) sphere.center.y = 2 * waterLevel - sphere.center.y
        if (frustum && !frustum.intersectsSphere(sphere)) continue
        const d = eye ? (sphere.center.distanceTo(eye) - cell.radius) * zoom : 0
        if (cell.kinds.every(kind => d > kind.settled)) {
          cell.order = d
          distant.push(cell)
          continue
        }
        for (const tree of cell.trees) {
          sphere.center.copy(tree.center)
          sphere.radius = tree.reach
          if (mirror) {
            // The light that comes from the water to the eye has passed high above
            // whatever stands before it.
            const least = shore * (1 + (tree.row[1] - waterLevel) / (eye.y - waterLevel))
            if (Math.hypot(sphere.center.x - eye.x, sphere.center.z - eye.z) + tree.wide < least) continue
            sphere.center.y = 2 * waterLevel - sphere.center.y
          }
          if (frustum && !frustum.intersectsSphere(sphere)) continue
          tree.order = eye ? Math.max(0.1, sphere.center.distanceTo(eye) - 0.6 * tree.reach) : 0
          visible.push(tree)
        }
      }
      visible.sort(byOrder)
      const draw = ({ name, kind, row: source, order }) => {
        const d = Math.max(order * zoom, 1e-3), full = near * kind.keep
        // Grass at the foot of a trunk is too small to be seen from afar.
        if (name === 'tuft0' && d > 4 * near) return
        row.set(source)
        const step = Math.max(mirror ? 2 : 0, levels.findIndex(([, , reach]) => d * steps < reach * kind.bare))
        if (kind[levels[step][1]]) stems[name][step].push(row)
        const pile = kind.sheer ? haze : crowns, far = kind.far ? THREE.MathUtils.smoothstep(d, kind.change[0] * full, kind.change[1] * full) : 0
        if (far < 1) spread(pile, row, source, 0, kind.near, Math.max(chunk, kind.near * Math.min(1, (full / d) ** 2)), 1 - far)
        if (far > 0) spread(pile, row, source, kind.near, kind.far, Math.max(chunk, kind.far * Math.min(1, (4 * near / d) ** 2)), far)
        if (kind.sheer && d < 90 && !mirror) spread(veil, row, source, kind.near, kind.far, kind.far, 1)
      }
      distant.sort(byOrder)
      for (const cell of [...distant].reverse()) {
        haze.push(cell.haze)
        for (const [name, rows] of cell.stems) if (cell.order < bushes || !low.test(name)) stems[name][levels.length - 1].push(rows)
      }
      for (const tree of visible) if (!tree.kind.sheer) draw(tree)
      for (const tree of visible.reverse()) if (tree.kind.sheer) draw(tree)
      for (const cell of distant) {
        if (cell.order < trees) crowns.push(cell.crowns)
        else thin.push(cell.thinCrowns)
        if (cell.order < bushes) crowns.push(cell.bushes)
        else thin.push(cell.thinBushes)
      }
      for (const pile of piles) pile.close()
    }
    return group
  }

  const group = new THREE.Group(), direct = stand(1), mirrored = stand(2), zones = new Map()
  const shade = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  const patch = (trees, level) => {
    const mesh = new THREE.Mesh(footings(trees, level), shade)
    mesh.layers.set(1)
    group.add(mesh)
    return mesh
  }
  const outside = trees.filter(({ row: [x, , z] }) => !inside(curb, x, -z) && Math.hypot(x, z) <= 110)
  let patches = patch(outside, terrain)
  group.add(direct, mirrored)

  // Around the plaza the ground of the campus replaces the old one: plants of
  // the grove that stand there move with it as soon as it is known.
  const waiting = new Set(height ? own.filter(({ row: [x, , z] }) => !inside(curb, x, -z)) : [])
  function settle() {
    let moved = false
    for (const tree of waiting) {
      const { name, scale, center, row } = tree, [x, , z] = row, base = anywhere.rooted(name, x, -z, scale, height)
      if (!Number.isFinite(base)) continue
      waiting.delete(tree)
      if (Math.abs(base - row[1]) < 0.005) continue
      center.y += base - row[1]
      row[1] = base
      if (name === 'tuft0') row.set(anywhere.gradient(x, -z, height), 4)
      moved = true
    }
    if (moved) {
      near = sow(own)
      group.remove(patches)
      patches.geometry.dispose()
      patches = patch(outside, (x, y) => { const h = height(x, y); return Number.isFinite(h) ? h : terrain(x, y) })
    }
    return moved
  }
  const gather = () => { cells = [...near, ...[...zones.values()].flatMap(zone => zone.cells)] }
  function remove(id) {
    const zone = zones.get(id)
    if (!zone) return
    zones.delete(id)
    if (zone.lines) store.release(...zone.lines)
    group.remove(zone.patches)
    zone.patches.geometry.dispose()
    gather()
  }

  const matrix = new THREE.Matrix4(), crop = new THREE.Matrix4(), frustum = new THREE.Frustum(), eye = new THREE.Vector3()
  return {
    group, trees, remove,
    // Plants of a zone: [species, x, y, turn, scale, base height, light offset].
    // Without a base height they stand on `height`. `lights`: eight bytes per
    // light as in trees.bin; an offset counts lights, and how many of them a
    // plant has tells how its nodes are merged. Plants without an offset, or
    // all of them without `lights`, get a guess at the light of a lone tree.
    add(id, plants, lights) {
      if (!height) throw new Error('createTrees needs { height } for the campus')
      remove(id)
      const total = (lights?.length ?? 0) / 8, has = p => total && p[6] >= 0 && p[6] < total
      const starts = [...new Set(plants.filter(has).map(p => p[6]))].sort((a, b) => a - b), ends = new Map(starts.map((v, i) => [v, starts[i + 1] ?? total]))
      const wanting = [], mild = []
      let end = total
      const placed = plants.flatMap(p => {
        const [name, x, y, turn = 0, scale = 1, level] = p, file = fileOf(name), kind = kinds[file], degrees = anywhere.heading(name, x, y, turn, height), { level: base, rise } = Number.isFinite(level) ? { level, rise: 0 } : anywhere.laid(name, x, y, degrees, scale, height)
        if (!kind || !Number.isFinite(base)) {
          console.warn(kind ? `${id}: ${name} ${x}, ${y}에 땅이 없습니다` : `${id}: 모르는 나무 ${name}`)
          return []
        }
        const slope = name === 'tuft0' ? anywhere.gradient(x, y, height) : null
        let light = p[6], merge = has(p) ? merged(kind.order, ends.get(light) - light) : -1
        if (has(p) && merge < 0) console.warn(`${id}: ${name}의 빛 자료 불일치: node bake/zone.js ${id}`)
        // Bakes from before bushes were lit from outside have fewer lights.
        const outside = merge >= 0 && merge <= coat && coated(name)
        const finer = outside ? 0 : 3
        if (merge > finer && kind.blends) {
          mild.push([kind, merge, finer, light, end])
          merge = finer
          light = end
          end += kind.order.lights(merge)
        } else if (merge < 0) {
          merge = Math.min(5, kind.order.most)
          light = end
          end += kind.order.lights(merge)
          wanting.push([name, kind, merge, degrees, light])
        }
        return [plant(file, x, y, degrees, scale, base, slope, light, merge + (outside ? 8 : 0) + (rise ? 16 * (64 + Math.round(100 * rise)) : 0))]
      })
      const bytes = new Uint8Array(8 * end)
      if (lights) bytes.set(lights)
      for (const [kind, merge, finer, from, to] of mild) soften(kind, kind.order, merge, finer, lights, from, bytes, to)
      for (const [name, kind, merge, degrees, light] of wanting) {
        const a = THREE.MathUtils.degToRad(degrees)
        guess(name, kind, (kind.groups ??= {})[merge] ??= groups(kind, kind.order, merge), Math.cos(a), Math.sin(a), bytes, 8 * light)
      }
      const lines = end ? store.keep(bytes) : null
      if (lines) for (const { row } of placed) row[15] += 1024 * lines[0]
      settle()
      zones.set(id, { cells: sow(placed), lines, patches: patch(placed, height) })
      gather()
    },
    // `lines`: rows of pixels in the rendered picture; `pane`: the part of it
    // that shows the pond, if any.
    // `crowns`, `mirrored`: up to where crowns are drawn in full, here and in the pond.
    update(camera, lines, pane, { crowns = 8, mirrored: far = 4.2, trees, bushes } = {}) {
      uniforms.lines.value = lines
      uniforms.frame.value = (uniforms.frame.value + 1) % 64
      uniforms.wind.value = gust(time.value)
      camera.updateMatrixWorld()
      eye.setFromMatrixPosition(camera.matrixWorld)
      // Scale distances by the magnification of the lens relative to walking.
      const zoom = 1.57 / camera.projectionMatrix.elements[5]
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      direct.fill(eye, frustum, zoom, crowns, { trees, bushes })
      if (!pane) return
      const { min, max, shore } = pane, w = max.x - min.x, h = max.y - min.y
      frustum.setFromProjectionMatrix(matrix.premultiply(crop.set(2 / w, 0, 0, -(min.x + max.x) / w, 0, 2 / h, 0, -(min.y + max.y) / h, 0, 0, 1, 0, 0, 0, 0, 1)))
      mirrored.fill(eye, frustum, zoom, far, { mirror: true, shore, trees, bushes })
    },
    // Draw all trees around a point, for a picture in every direction.
    surround(point, render) {
      mirrored.fill(point, null, 1, 5.5)
      render()
    },
    // Draw all trees into the shadow map once, for the moving water and spray.
    castShadows(render) {
      const cast = stand(0)
      cast.fill(null, null, 1, 1e9, { among: near })
      const shadow = material => {
        const copy = material.clone()
        copy.uniforms = material.uniforms
        copy.defines = { ...copy.defines, SHADOW: 1 }
        copy.fog = false
        return copy
      }
      for (const mesh of cast.children) {
        mesh.castShadow = true
        mesh.customDepthMaterial = shadow(mesh.material)
        mesh.material = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false })
      }
      group.add(cast)
      render()
      group.remove(cast)
      cast.traverse(o => o.geometry?.dispose())
    },
  }
}
