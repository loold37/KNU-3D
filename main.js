import * as loading from './loading.js'
import * as THREE from 'three'
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js'
import { zones as index } from './around.js'
import { photos, start } from './cameras.js'
import { groundHeight } from './ground.js'
import { blocked, cafe, cafeFront, curb, inside, pond, walk } from './layout.js'
import { createModel, glass, trim, underfoot } from './model.js'
import { createWater } from './water.js'
import { createJets, createSculpture } from './fountain.js'
import { sunDirection } from './daylight.js'
import { captureAround, setupLighting } from './lighting.js'
import { loadMaterials } from './materials.js'
import { createMotion, motions } from './motion.js'
import { createFlurry, loadPetals } from './petals.js'
import { createPost, effects } from './post.js'
import { setHaze } from './sky.js'
import { createSound } from './sound.js'
import { createTouch } from './touch.js'
import { createTrees } from './trees.js'

const failed = error => loading.fail(`불러오지 못했습니다. ${error?.message ?? ''}`)
window.addEventListener('unhandledrejection', ({ reason }) => failed(reason))
window.addEventListener('error', ({ error }) => failed(error))
// Its synthesis takes a few seconds, so it runs while the rest is loading.
const sound = createSound()
// The campus around the plaza. Without it the plaza stands alone in the surroundings
// of its own model.
const outdoors = index && await import('./campus/runtime/index.js'), opened = outdoors?.openZones(index)
const title = index ? '경북대학교 대구캠퍼스' : '일청담'
document.title = `${title} · 4월 5일 오후 5시 30분`
document.querySelector('strong').textContent = title
loading.say(`${title}${index ? '를' : '을'} 불러오는 중…`)
opened?.then(({ zones }) => loading.count(zones.map(zone => zone.files), 0.3, 0.75))
document.body.classList.toggle('campus', Boolean(index))
// Multisampling is replaced by the temporal resolve in post.js.
const renderer = new THREE.WebGLRenderer({ antialias: false, depth: false, powerPreference: 'high-performance' })
document.body.append(renderer.domElement)
const scene = new THREE.Scene()
scene.fog = new THREE.FogExp2(0x000000, 0.002)
if (index) setHaze(scene.fog)
const camera = new THREE.PerspectiveCamera(start.fov, 1, 0.05, index ? 3200 : 550)
// The walker steers `camera`; `view` adds body motion and is what gets drawn.
const view = new THREE.PerspectiveCamera()
scene.userData.viewer = view
const model = createModel(undefined, outdoors?.felled), time = { value: 0 }
scene.add(model)
const parts = [loadMaterials(Boolean(index)), createTrees(time, blocked, { height: outdoors?.level, felled: outdoors?.felled }), loadPetals(index ? 12 : 0)]
loading.count(parts, 0, 0.2)
const [scans, trees, petals] = await Promise.all(parts)
scans.petals = petals
const light = await setupLighting(renderer, scene, model, scans, index && trim)
loading.reach(0.3)
scene.add(trees.group)
const { surface, bed, aim, field } = createWater(time, sunDirection, scans)
const jets = createJets(time, sunDirection)
scene.add(bed)
// What glass and polished metal mirror leaves out all that moves.
const moving = []
const campus = opened ? await outdoors.createCampus({ renderer, scene, camera: view, scans, trees, light, opened, water: { time, field }, without: moving }) : null
const ground = campus?.groundHeight ?? groundHeight
loading.reach(0.78)

const pane = cafeFront.clone().multiplyScalar(cafe[3] / 2 + 0.45).add({ x: cafe[0], y: cafe[1] + 1.5 })
glass.envMap = captureAround(renderer, scene, trees, new THREE.Vector3(pane.x, groundHeight(cafe[0], cafe[1]) + 1.7, -pane.y), 512, index ? 1200 : 350)
scene.add(createSculpture(renderer, scene, scans, trees))
moving.push(surface, jets, createFlurry(time, petals))
scene.add(...moving)
// Layer 1 holds the trees as the walker sees them, layer 2 those in the mirror.
// No mirror as low as the pond can show its own bed or the paving around it.
surface.getReflectionCamera(view).layers.mask = 0b101
view.layers.enable(1)
for (const mesh of [bed, ...model.children.filter(m => m.material.name === 'pavers')]) mesh.layers.set(1)
trees.castShadows(() => {
  renderer.shadowMap.needsUpdate = true
  renderer.render(scene, camera)
})
const post = createPost(renderer, scene, index ? { widest: 5 } : {})
const motion = createMotion(haste => sound.step(tread(player.x, player.y), haste))
const select = document.querySelector('#photo')
const frame = document.querySelector('#frame')
const hint = document.querySelector('#hint')
const hud = document.querySelector('output')
const whereabouts = document.querySelector('#zone')
const display = document.querySelector('#display')
const resolution = document.querySelector('#resolution')
const controls = new PointerLockControls(camera, renderer.domElement)
const keys = new Set()
const player = new THREE.Vector2()
const before = new THREE.Vector2()
const wish = new THREE.Vector2()
const velocity = new THREE.Vector2()
const delta = new THREE.Vector2()
let footing = 0
const rad = THREE.MathUtils.degToRad
// Places to go to: the photos of the plaza, and what the zones have to show.
const places = { ...photos }
const list = (parent, entries) => { for (const [id, text] of entries) parent.append(new Option(text, id)) }
if (campus) {
  const chapter = (label, entries) => { const group = document.createElement('optgroup'); group.label = label; list(group, entries); select.append(group) }
  chapter('일청담 (사진 구도)', Object.entries(photos).map(([id, { name }]) => [id, `${id} · ${name}`]))
  for (const place of campus.views) places[place.id] = place
  for (const [zone, views] of Map.groupBy(campus.views, v => v.zone)) chapter(zone, views.map(({ id, name }) => [id, name]))
  document.querySelector('label[for=photo]').textContent = '장소로 이동'
} else list(select, Object.entries(photos).map(([id, { name }]) => [id, `${id} · ${name}`]))
// Photos were taken at a height above the plaza, all others above the ground.
const high = ({ zone, x, y, height = start.height }) => (zone ? ground(x, y) : 0) + height
const aloft = ({ zone, height = 0 }) => height > (zone ? 3 : 20)

const treads = { asphalt: 'stone', concrete: 'stone', gravel: 'pavers', rubber: 'grass', soil: 'grass' }
function tread(x, y) {
  if (!campus || inside(curb, x, y)) return underfoot(x, y)
  const kind = campus.underfoot(x, y)
  return treads[kind] ?? (/^(pavers|stone|wood|grass)$/.test(kind) ? kind : 'pavers')
}

// Draw as many pixels as the display has or, for a steady 60 fps, no more than
// 1080p worth of them.
function density() {
  return display.value === 'native' ? devicePixelRatio : Math.min(devicePixelRatio, Math.sqrt(1920 * 1080 / (innerWidth * innerHeight)))
}

let ratio
function resize() {
  ratio = devicePixelRatio
  renderer.setPixelRatio(density())
  renderer.setSize(innerWidth, innerHeight)
  post.resize(renderer.domElement.width, renderer.domElement.height)
  const scale = Math.min(1, 1920 / innerWidth, 1080 / innerHeight) * (jets.visible ? 0.5 : 1)
  surface.getRenderTarget().setSize(Math.ceil(innerWidth * scale), Math.ceil(innerHeight * scale))
  camera.aspect = innerWidth / innerHeight
  const photo = places[select.value]
  camera.near = photo && aloft(photo) ? 1 : 0.08
  camera.fov = photo?.fov ?? start.fov
  frame.hidden = !photo?.aspect
  if (photo?.aspect) {
    const scale = Math.max(1, photo.aspect / camera.aspect)
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(scale * Math.tan(rad(photo.fov) / 2)))
    frame.style.height = `${innerHeight / scale}px`
    frame.style.width = `${innerHeight * photo.aspect / scale}px`
  }
  camera.updateProjectionMatrix()
}
window.addEventListener('resize', resize)
display.onchange = () => {
  display.blur()
  resize()
  post.cut()
  setQuality()
}

function updateHint() {
  if (select.value) {
    const place = places[select.value]
    const how = loading.fingers ? '화면을 끌어' : '클릭 또는 WASD로'
    hint.textContent = !aloft(place) ? `${place.zone ? place.name : '사진 구도'} · ${how} 이곳에서 걷기` : `항공 시점 · ${how} ${place.zone ? '땅에 내려서기' : '남쪽 시작점 복귀'}`
  } else if (loading.fingers) hint.textContent = '왼쪽 아래를 끌어 걷기　 다른 곳을 끌어 둘러보기'
  else {
    hint.textContent = `WASD 이동　 Shift 달리기　 ${controls.isLocked ? 'Esc 마우스 해제' : '클릭 후 마우스로 보기'}${campus ? '　 N 지도' : ''}　 H 화면 정보 숨기기`
  }
}
function setView(place) {
  player.set(place.x, place.y)
  velocity.set(0, 0)
  footing = ground(place.x, place.y)
  camera.position.set(place.x, place.height, -place.y)
  camera.rotation.set(rad(place.pitch), -rad(place.bearing), rad(place.roll ?? 0), 'YXZ')
  campus?.jump()
  resize()
  post.cut()
  updateHint()
}
function resumeWalk() {
  const id = select.value
  if (!id) return
  select.value = ''
  const place = places[id], spot = campus && place.zone ? campus.land(place, aloft(place)) : place
  if (id === '01' || !spot) setView(start)
  else setView({ ...place, ...spot, height: start.height + ground(spot.x, spot.y), roll: 0 })
}
select.onchange = () => {
  keys.clear()
  select.blur()
  const place = places[select.value]
  setView(place ? { ...place, height: high(place) } : start)
}
document.querySelector('button').onclick = () => {
  select.value = ''
  setView(start)
}
setView(start)

renderer.domElement.onclick = ({ pointerType }) => {
  resumeWalk()
  if (pointerType !== 'touch') controls.lock()
}
const touch = createTouch(renderer.domElement, camera, resumeWalk)
if (loading.fingers) document.querySelector('body > details').open = false
// Switches of the menu, each with a key of its own.
const switches = { KeyP: document.querySelector('#pump'), KeyG: document.querySelector('#bounce'), KeyM: document.querySelector('#sound'), ...campus && { KeyN: document.querySelector('#plan') } }
switches.KeyP.onchange = e => {
  jets.visible = surface.material.uniforms.running.value = e.target.checked
  resize()
}
switches.KeyG.onchange = e => light.switchBounce(e.target.checked)
switches.KeyM.onchange = e => { sound.on = e.target.checked }
document.querySelector('#volume').oninput = e => { sound.volume = Number(e.target.value) }
// The plan is only drawn up when someone wants to see it.
const sheet = document.querySelector('#map')
let plan
if (campus) switches.KeyN.onchange = async e => {
  sheet.hidden = !e.target.checked
  if (plan || sheet.hidden) return
  const [{ createMap }, { default: data }] = await Promise.all([import('./campus/runtime/map.js'), import('./ref/campus.json')])
  plan ??= createMap(sheet, data, { name: '일청담', pond: pond.map(p => [p.x, p.y]) })
}
window.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  if (!e.repeat) switches[e.code]?.click()
  if (e.code === 'KeyH' && !e.repeat) document.body.classList.toggle('bare')
  keys.add(e.code)
})
window.addEventListener('keyup', e => keys.delete(e.code))
window.addEventListener('blur', () => keys.clear())
controls.addEventListener('unlock', () => keys.clear())
for (const event of ['lock', 'unlock']) controls.addEventListener(event, () => {
  hint.classList.toggle('fading', controls.isLocked)
  updateHint()
})

// One checkbox per effect, plus a master switch for before/after comparison.
const boxes = document.querySelector('#effects')
const master = document.querySelector('#all')
for (const [group, labels] of [[post.enabled, effects], [motion.enabled, motions]]) {
  for (const [key, text] of Object.entries(labels)) {
    const label = document.createElement('label'), box = document.createElement('input')
    label.className = 'row'
    box.type = 'checkbox'
    box.checked = group[key]
    box.id = `fx-${key}`
    box.onchange = () => {
      group[key] = box.checked
      master.checked = [...boxes.querySelectorAll('input')].some(b => b.checked)
    }
    label.append(box, text)
    boxes.append(label)
  }
}
master.onchange = () => {
  const { checked } = master
  for (const box of boxes.querySelectorAll('input')) if (box.checked !== checked) box.click()
}

// Trade internal resolution for a steady frame rate. The temporal resolve
// rebuilds the full image, so a lower scale costs detail only in motion.
const quality = document.querySelector('#quality')
const steps = [1, 0.85, 0.75, 0.66, 0.58, 0.5]
let step = 3, slow = 0, calm = 0, patience = 240
function setQuality() {
  post.setScale(quality.value === 'auto' ? steps[step] : Number(quality.value))
}
quality.onchange = () => {
  quality.blur()
  setQuality()
}
function adapt(milliseconds) {
  if (quality.value !== 'auto' || document.hidden || milliseconds > 200) return
  // A display skips whole frames, so a late one now and then among many that are
  // in time already means that the picture costs too much.
  const late = milliseconds > 17.8
  slow = late ? slow + 1 : Math.max(0, slow - 0.06)
  calm = late ? Math.max(0, calm - 40) : calm + 1
  if (slow > 24 && step < steps.length - 1) {
    // Having been too optimistic, wait longer before trying again.
    patience = Math.min(3600, patience * 2)
    step++
  } else if (calm > patience && step > 0) step--
  else return
  slow = calm = 0
  setQuality()
}
setQuality()
if (campus) {
  view.position.copy(camera.position)
  const watch = setInterval(() => { const near = campus.zones.filter(zone => zone.wanted); loading.reach(0.78 + 0.2 * near.filter(zone => zone.state === 'ready').length / (near.length || 1)) }, 200)
  await campus.arrive(view)
  clearInterval(watch)
}
loading.finish()

let previous = performance.now(), fpsStart = previous, frames = 0, fps = 0
renderer.setAnimationLoop(now => {
  const dt = THREE.MathUtils.clamp((now - previous) / 1000, 0, 0.1)
  // On another display the same window may have other pixels.
  if (ratio !== devicePixelRatio) resize()
  adapt(now - previous)
  previous = now
  time.value += dt
  const forward = keys.has('KeyW') - keys.has('KeyS') + touch.ahead
  const right = keys.has('KeyD') - keys.has('KeyA') + touch.right
  const p = camera.position
  wish.set(0, 0)
  if (forward || right) {
    resumeWalk()
    const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 3 : 1.4
    const yaw = camera.rotation.y
    wish.set(right * Math.cos(yaw) - forward * Math.sin(yaw), forward * Math.cos(yaw) + right * Math.sin(yaw)).setLength(speed * Math.min(1, Math.hypot(forward, right)))
  }
  velocity.lerp(wish, 1 - Math.exp(-dt / 0.09))
  before.copy(player)
  if (velocity.lengthSq() > 1e-4) {
    (campus?.walk ?? walk)(player, delta.copy(velocity).multiplyScalar(dt))
    // Climb steps with the legs, not in one frame.
    footing += (ground(player.x, player.y) - footing) * (1 - Math.exp(-dt / 0.07))
    p.set(player.x, start.height + footing, -player.y)
  }
  frames++
  if (now - fpsStart >= 500) {
    fps = Math.round(frames * 1000 / (now - fpsStart))
    fpsStart = now
    frames = 0
  }
  const bearing = THREE.MathUtils.euclideanModulo(-Math.round(THREE.MathUtils.radToDeg(camera.rotation.y)), 360)
  hud.textContent = `x 동 ${p.x.toFixed(2)} m · y 북 ${(-p.z).toFixed(2)} m · ${bearing}° · ${fps} fps`

  view.near = camera.near
  view.far = camera.far
  view.projectionMatrix.copy(camera.projectionMatrix)
  view.position.copy(camera.position)
  view.quaternion.copy(camera.quaternion)
  motion.update(view, player.distanceTo(before), dt)
  view.updateMatrixWorld()
  if (campus) {
    campus.update(view, dt)
    whereabouts.textContent = inside(curb, p.x, -p.z) ? '일청담' : campus.zoneAt(p.x, -p.z)?.name ?? ''
    plan?.update(p.x, -p.z, bearing)
  }
  trees.update(view, post.size.input.y, aim(view))
  sound.update(view, jets.visible, time.value, dt)
  post.render(view, dt)
  const { input, output } = post.size
  resolution.textContent = `${input.x}×${input.y} → ${output.x}×${output.y}`
})
if (import.meta.env.DEV) window.dev = { THREE, renderer, scene, camera, view, post, motion, player, keys, setView, groundHeight: ground, surface, jets, time, model, trees, sound, aim, ...campus && { campus } }
