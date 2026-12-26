// Layout of public/trees/<name>.bin, shared by the generator, bake and app.
// Header: box corner and extent (6 floats), then 11 counts. Positions are
// quantised to that box. Cards come in random order, so any prefix is an
// evenly thinned crown; `chunk` of them are drawn per instance. The last `far`
// of them are the clumps that make up the crown in the distance.
export const chunk = 128
const counts = ['nodes', 'cards', 'far', 'fineVertices', 'fineIndices', 'fineThick', 'fineBold', 'coarseVertices', 'coarseIndices', 'coarseThick', 'trunk']
const sections = [
  ['fineIndex', Uint32Array, 'fineIndices', 1], ['coarseIndex', Uint32Array, 'coarseIndices', 1],
  // x | y << 16, z | node << 16, up axis | cell << 24, size × 150 | flex << 8 | dice << 16 | how deep in the needles, or how far down a shoot of a willow in 1/25 m << 24
  ['cardWords', Uint32Array, 'cards', 4],
  // x, y, z, radius in 10 μm
  ['nodeData', Uint16Array, 'nodes', 4],
  ['finePosition', Uint16Array, 'fineVertices', 4], ['coarsePosition', Uint16Array, 'coarseVertices', 4],
  ['fineUV', Uint16Array, 'fineVertices', 2], ['coarseUV', Uint16Array, 'coarseVertices', 2],
  ['fineNormal', Int8Array, 'fineVertices', 4], ['coarseNormal', Int8Array, 'coarseVertices', 4],
]
export function pack(tree) {
  const header = new ArrayBuffer(72)
  new Float32Array(header, 0, 6).set([...tree.low, ...tree.extent])
  new Uint32Array(header, 24).set(counts.map(name => tree[name]))
  return Buffer.concat([Buffer.from(header), ...sections.map(([name]) => Buffer.from(tree[name].buffer))])
}
export function unpack(buffer) {
  const box = new Float32Array(buffer, 0, 6), tree = { low: [...box.slice(0, 3)], extent: [...box.slice(3)] }
  new Uint32Array(buffer, 24, counts.length).forEach((n, i) => { tree[counts[i]] = n })
  let at = 72
  for (const [name, Type, count, size] of sections) {
    tree[name] = new Type(buffer, at, tree[count] * size)
    at += tree[name].byteLength
  }
  return tree
}
