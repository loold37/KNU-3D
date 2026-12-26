import { sounds } from './synth.js'

for (const [name, channels] of sounds()) postMessage([name, channels], channels.map(c => c.buffer))
postMessage(null)
