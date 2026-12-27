// Which zones are shown in full, and which of them leave the memory again.

// Bytes of lightmaps that may lie on the graphics card. `memory` is what the
// device says it has, in GB; browsers tell no more than 8 or nothing at all.
export const allowance = (memory = 8) => 700e6 * Math.max(0.25, Math.min(1, memory / 8))
// Three maps of four bytes per texel, two of them `soft` ones at half the size. Without word of the size, that of a final bake.
export const weight = (atlas, soft = false) => (atlas ? 12 * atlas[0] * atlas[1] : 2e8) * (soft ? 0.5 : 1)

// zones: [{ gap, bytes, state: 'far'|'loading'|'ready', wanted, shown, barred }],
// `shown` while anything of the near model can be seen, `barred` if it must not
// be loaded (now). Sets `wanted` and answers what to load and what to drop.
export function choose(zones, reach, budget) {
  // A zone that is wanted already stays so a little longer. The one the walker
  // is in always comes first, whatever its size.
  const rank = zone => (zone.gap ? zone.gap - (zone.wanted ? 30 : 0) : -Infinity)
  const near = zones.filter(zone => !zone.barred && rank(zone) < reach).map(zone => [rank(zone), zone]).sort((a, b) => (a[0] === b[0] ? 0 : a[0] - b[0]))
  let sum = 0
  for (const zone of zones) zone.wanted = false
  for (const [, zone] of near) if (!sum || sum + zone.bytes <= budget) {
    zone.wanted = true
    sum += zone.bytes
  }
  const load = [], drop = [], held = zones.filter(zone => zone.state !== 'far'), spare = held.filter(zone => zone.state === 'ready' && !zone.wanted && !zone.shown).sort((a, b) => a.gap - b.gap)
  let full = held.reduce((sum, zone) => sum + zone.bytes, 0)
  const room = bytes => {
    while (full && full + bytes > budget && spare.length) {
      drop.push(spare.pop())
      full -= drop.at(-1).bytes
    }
    return !full || full + bytes <= budget
  }
  room(0)
  for (const [, zone] of near) {
    if (!zone.wanted || zone.state !== 'far') continue
    // What still fades or loads has to go first.
    if (!room(zone.bytes)) break
    load.push(zone)
    full += zone.bytes
  }
  return { load, drop }
}
