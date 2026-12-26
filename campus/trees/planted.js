// Which species the zones have planted, so that the page fetches the shapes of no others.
// Every zone shows its trees from afar as well, so all lists count from the start; they are
// small, and the browser is fetching them for campus/runtime anyway. `index`: what around.js
// has found; the zones that a folder with trial bakes lacks come from the usual place.
import { at } from '../../address.js'
import { findZones } from '../runtime/find.js'
import { load } from '../runtime/fetch.js'
import { species } from './species.js'

export async function planted({ base, zones }, read = url => load(url, response => response.json()), usual = findZones) {
  const more = base === at('zones') ? null : await usual(), own = new Set(zones.map(zone => zone.id))
  const files = [[base, zones], [more?.base, more?.zones.filter(zone => !own.has(zone.id)) ?? []]].flatMap(([base, zones]) => zones.map(({ id, stamp = '' }) => `${base}/${id}/zone.json?${stamp}`))
  // A list that cannot be read may hold any of them.
  const lists = await Promise.all(files.map(url => read(url).then(({ trees = [] }) => trees.map(([name]) => name), () => Object.keys(species)))), names = new Set(lists.flat())
  return Object.keys(species).filter(name => names.has(name))
}
