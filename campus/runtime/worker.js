// Fetches and unpacks the files of the zones beside the page, so that walking
// goes on smoothly. One message in, one message out, with the same number.
import { unpack } from '../format.js'
import { cutUp } from './chunks.js'
import { load } from './fetch.js'

const rows = 512
const bytes = url => load(url, response => response.arrayBuffer())
const tasks = {
  async near({ url, sizes }) {
    const mesh = await unpack('near', await bytes(url))
    // Metres become tiles of the scan.
    for (const { name, first, vertices } of mesh.parts) if (sizes[name]) for (let i = 2 * first; i < 2 * (first + vertices); i++) mesh.uv[i] /= sizes[name]
    return cutUp(mesh)
  },
  // A lightmap in strips: the page can hand one of them to the graphics card per
  // frame. Its numbers are no colours, so nothing may convert them.
  async picture({ url, half }) {
    const plain = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }
    let whole = await createImageBitmap(await load(url, response => response.blob()), plain)
    if (half) {
      const full = whole
      whole = await createImageBitmap(full, { ...plain, resizeWidth: full.width >> 1, resizeHeight: full.height >> 1, resizeQuality: 'medium' })
      full.close()
    }
    const { width, height } = whole, strips = []
    for (let y = 0; y < height; y += rows) strips.push(await createImageBitmap(whole, 0, y, width, Math.min(rows, height - y), plain))
    whole.close()
    return { width, height, rows, strips }
  },
}
const plain = kind => async ({ url }) => unpack(kind, await bytes(url))
for (const kind of ['far', 'walk', 'walls', 'trees', 'zone']) tasks[kind] = plain(kind)

function belongings(value, found = new Set()) {
  if (value instanceof ImageBitmap) found.add(value)
  else if (ArrayBuffer.isView(value)) found.add(value.buffer)
  else if (value && typeof value === 'object') for (const part of Object.values(value)) belongings(part, found)
  return found
}
onmessage = async ({ data: { id, task, ...wish } }) => {
  try {
    const result = await tasks[task](wish)
    postMessage({ id, result }, [...belongings(result)])
  } catch (error) { postMessage({ id, error: error.message.startsWith(wish.url) ? error.message : `${wish.url}: ${error.message}` }) }
}
