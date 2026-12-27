import { Euler, MathUtils, Quaternion, Vector3 } from 'three'

// Body motion added on top of the walking camera. Everything is driven by the
// distance actually covered, so it stops by itself against a wall or railing.
// Metres per second, three times those of a real walker, as the campus is large. The
// strides are longer to match, so that the feet fall as often as they would in life.
export const speeds = { walk: 4.2, run: 8.4 }
export const strides = { walk: 2.2, run: 3 }
export const motions = { steps: '발걸음 흔들림', breath: '호흡·손떨림' }

// A jump: how high the feet are above the ground, and how the knees give way after it.
// `landed` is called when the ground is reached.
const gravity = 9.8, highest = 0.8, knees = 0.07
export function createJump(landed) {
  let rise = 0, height = 0, rest = Infinity
  return {
    get airborne() { return height > 0 },
    // Until the knees are straight again.
    get busy() { return height > 0 || rest < 10 * knees },
    start() {
      if (height > 0) return
      rise = Math.sqrt(2 * gravity * highest)
      height = 1e-6
    },
    stop() {
      height = rise = 0
      rest = Infinity
    },
    // → metres to add to the height of the eye
    update(dt, soft = true) {
      if (height > 0) {
        height += rise * dt - gravity / 2 * dt * dt
        rise -= gravity * dt
        if (height > 0) return height
        height = rise = rest = 0
        landed?.()
        return 0
      }
      rest += dt
      return soft && rest < 10 * knees ? -0.07 * rest / knees * Math.exp(1 - rest / knees) : 0
    },
  }
}

export function createMotion(onStep) {
  const enabled = { steps: true, breath: true }
  const shift = new Vector3(), tilt = new Euler(0, 0, 0, 'YXZ'), rotation = new Quaternion()
  let phase = 0, lungs = 0, gait = 0, haste = 0, effort = 0, time = 0
  const settle = (value, target, dt, seconds) => target + (value - target) * Math.exp(-dt / seconds)

  return {
    enabled,
    get effort() { return effort },
    update(camera, distance, dt) {
      time += dt
      const speed = dt > 0 ? distance / dt : 0
      gait = settle(gait, MathUtils.smoothstep(speed, 0.15, 1.1), dt, 0.16)
      haste = settle(haste, MathUtils.smoothstep(speed, MathUtils.lerp(speeds.walk, speeds.run, 0.12), MathUtils.lerp(speeds.walk, speeds.run, 0.88)), dt, 0.3)
      // Breath builds up over about ten seconds of running and lingers after it.
      effort = settle(effort, haste, dt, haste > 0.5 ? 8 : 11)
      const step = MathUtils.lerp(strides.walk, strides.run, haste), count = Math.floor(phase / Math.PI)
      phase += distance / step * Math.PI
      if (Math.floor(phase / Math.PI) > count) onStep?.(haste)

      shift.set(0, 0, 0)
      tilt.set(0, 0, 0)
      if (enabled.steps && gait > 1e-3) {
        // Each footfall drops the head once; the hips sway once per two steps.
        shift.y -= gait * MathUtils.lerp(0.014, 0.03, haste) * Math.cos(2 * phase)
        shift.x += gait * MathUtils.lerp(0.011, 0.016, haste) * Math.sin(phase)
        tilt.x += gait * MathUtils.lerp(0.0011, 0.0024, haste) * Math.sin(2 * phase + 0.6)
        tilt.y += gait * 0.0012 * Math.sin(phase + 0.4)
        tilt.z += gait * MathUtils.lerp(0.0016, 0.0034, haste) * Math.sin(phase)
      }
      if (enabled.breath) {
        lungs += dt * 2 * Math.PI * MathUtils.lerp(0.23, 0.42, effort)
        const breath = Math.sin(lungs)
        shift.y += MathUtils.lerp(0.0022, 0.011, effort) * breath
        tilt.x += MathUtils.lerp(0.0005, 0.0034, effort) * breath
        tilt.x += 0.00055 * (Math.sin(time * 1.13) + 0.6 * Math.sin(time * 2.71 + 1))
        tilt.y += 0.0008 * (Math.sin(time * 0.83 + 2) + 0.5 * Math.sin(time * 1.97))
        tilt.z += 0.0005 * Math.sin(time * 0.61)
      }
      camera.position.add(shift.applyQuaternion(camera.quaternion))
      camera.quaternion.multiply(rotation.setFromEuler(tilt))
    },
  }
}
