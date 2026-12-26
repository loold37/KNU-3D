// One breeze for branches, petals and ears: its strength at a moment, 1 on
// average, and the time by which a petal has been carried along by it.
const swells = [[0.4, 0.31, 0.4], [0.27, 0.83, 2.1], [0.15, 1.87, 4.4]]
export const gust = t => swells.reduce((sum, [depth, pace, phase]) => sum + depth * Math.sin(pace * t + phase), 1)
export const carried = t => swells.reduce((sum, [depth, pace, phase]) => sum - depth / pace * (Math.cos(pace * t + phase) - Math.cos(phase)), t)
