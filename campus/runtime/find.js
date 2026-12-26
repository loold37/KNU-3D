import { version } from '../format.js'
import { at } from '../../address.js'

// The list of compiled zones, or null if there are none: then the plaza stands
// alone, as it does with ?campus=0.
export async function findZones(base = at('zones')) {
  const index = await fetch(`${base}/index.json`).then(response => (response.ok ? response.json() : null)).catch(() => null)
  const zones = index?.zones?.filter(zone => zone.polygon?.length > 2) ?? []
  if (!zones.length) return null
  if (index.version === version) return { base, zones }
  console.warn('구역 자료의 형식이 다릅니다: node bake/zone.js all')
  return null
}
