import { getPosition } from 'suncalc'
import { MathUtils, Vector3 } from 'three'

export const { azimuth, altitude } = getPosition(new Date('2026-04-05T17:30:00+09:00'), 35.89, 128.61)
const bearing = MathUtils.degToRad(azimuth), elevation = MathUtils.degToRad(altitude)
export const sunDirection = new Vector3(
  Math.sin(bearing) * Math.cos(elevation), Math.sin(elevation), -Math.cos(bearing) * Math.cos(elevation),
)
// Linear irradiance divided by π. The ratio of sun to sky and the sun's colour
// are integrated from the HDR sky photograph, with the extinction of the extra
// air mass between its 19.1° sun and ours. `level` only sets the raw exposure.
export const level = 0.72
export const sunlight = new Vector3(2.73, 2.14, 1.41).multiplyScalar(level)
// Lightmap texels hold sqrt(value / range) to spend their 8 bits on the shade.
export const range = 1.5
// Include a half-cell margin for the normal offset in LightProbeGridWebGL.
export const grid = { size: [132, 20, 132], center: [0, 8.7, -10], resolution: [11, 5, 11] }
