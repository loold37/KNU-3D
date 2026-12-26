// Shares the work of unpacking among a few workers, the least busy one first.
export function createLoader(count = Math.max(2, Math.min(4, (navigator.hardwareConcurrency ?? 4) - 3))) {
  const waiting = new Map(), workers = []
  let serial = 0
  for (let i = 0; i < count; i++) {
    const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
    worker.load = 0
    worker.onmessage = ({ data: { id, result, error } }) => {
      const { resolve, reject } = waiting.get(id)
      waiting.delete(id)
      worker.load--
      error ? reject(new Error(error)) : resolve(result)
    }
    worker.onerror = event => { for (const [id, { reject, by }] of waiting) if (by === worker) { waiting.delete(id); reject(new Error(event.message ?? 'worker')) } }
    workers.push(worker)
  }
  return wish => new Promise((resolve, reject) => {
    const by = workers.reduce((a, b) => (b.load < a.load ? b : a))
    waiting.set(++serial, { resolve, reject, by })
    by.load++
    by.postMessage({ id: serial, ...wish })
  })
}
