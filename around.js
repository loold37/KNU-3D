import { at } from './address.js'
import { findZones } from './campus/runtime/find.js'

// The plaza alone is the scene as it was finished from its photos, and stays so.
// With the campus around it its roads, and what stands along them, follow what has
// been measured there since: campus/plaza.js. That is settled here, before anything
// is built. In the page the zones decide, trial bakes can be looked at
// with ?zones=/folder while developing. Tools count on the campus unless they are
// told PLAZA=alone.
const query = globalThis.location && new URLSearchParams(location.search)
export const zones = query ? await findZones(import.meta.env.DEV && query.get('zones') || undefined) : null
export const alone = query ? !zones : process.env.PLAZA === 'alone'
// The baked light belongs to one of the two.
export const lightmaps = at(alone ? 'lightmaps' : 'lightmaps/campus')
