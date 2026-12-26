import { alone } from './around.js'

// Metres east/north, height above plaza, clockwise bearing, pitch up, vertical FOV.
export const start = { x: 0, y: -26, height: 1.6, bearing: 0, pitch: -7, fov: 65 }
export const photos = {
  '01': { name: '항공 전경', x: 77.97, y: -116.59, height: 39.48, bearing: 329.15, pitch: -11.2, roll: 0.5, fov: 42.43, aspect: 960 / 709 },
  '02': { name: '서쪽 난간', x: -29.91, y: -1.62, height: 2.11, bearing: 88.39, pitch: 2.2, roll: -0.56, fov: 42.04, aspect: 600 / 800 },
  '04': { name: '물줄기 너머 카페', x: 20.5, y: -39.6, height: 2.25, bearing: 324.3, pitch: -1.65, roll: 0.56, fov: 5.76, aspect: 1400 / 878 },
  '06': { name: '잔디스탠드', x: -21.81, y: -3.86, height: 1.56, bearing: 111.5, pitch: -0.44, roll: -0.2, fov: 5.48, aspect: 600 / 370 },
  '07': { name: '벚나무길', x: -38.6, y: -0.6, height: 1.6, bearing: 15.5, pitch: 6, fov: 50, aspect: 4 / 3 },
  '08': { name: '카페 정면', x: -32, y: 39.8, height: alone ? 2.65 : 3.4, bearing: 281.1, pitch: 1.1, roll: -0.59, fov: 38.41, aspect: 900 / 676 },
}
