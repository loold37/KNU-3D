// Walking with the fingers: one that starts in the lower left walks, any other looks around.
import { MathUtils } from 'three'

const { clamp, degToRad } = MathUtils, stick = 60
// `begin` is called with the first touch. → { ahead, right }, each from -1 to 1
export function createTouch(element, camera, begin) {
  const step = { ahead: 0, right: 0 }, fingers = new Map()
  element.style.touchAction = 'none'
  element.addEventListener('pointerdown', ({ pointerType, pointerId, clientX: x, clientY: y }) => {
    if (pointerType !== 'touch') return
    begin()
    element.setPointerCapture(pointerId)
    fingers.set(pointerId, { walks: x < 0.45 * innerWidth && y > 0.4 * innerHeight, x, y })
  })
  element.addEventListener('pointermove', ({ pointerId, clientX: x, clientY: y }) => {
    const finger = fingers.get(pointerId)
    if (!finger) return
    const [right, down] = [x - finger.x, y - finger.y]
    if (finger.walks) {
      const strength = Math.min(1, Math.hypot(right, down) / stick), way = Math.atan2(right, -down), pace = strength < 0.15 ? 0 : strength
      Object.assign(step, { ahead: pace * Math.cos(way), right: pace * Math.sin(way) })
      return
    }
    const turn = degToRad(camera.fov) / innerHeight
    camera.rotation.y += right * turn
    camera.rotation.x = clamp(camera.rotation.x + down * turn, -1.5, 1.5)
    Object.assign(finger, { x, y })
  })
  for (const event of ['pointerup', 'pointercancel']) element.addEventListener(event, ({ pointerId }) => {
    if (fingers.get(pointerId)?.walks) step.ahead = step.right = 0
    fingers.delete(pointerId)
  })
  return step
}
