// The sign over the page until one can walk: how far it has got, or why it cannot go on.
const sign = document.querySelector('#loading'), bar = sign.querySelector('progress'), [line, note] = sign.querySelectorAll('span')
export const fingers = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches
export const say = text => { line.textContent = text }
export function fail(text) {
  sign.className = 'error'
  sign.textContent = text
}
// `share`: from 0 to 1. The bar never goes back.
export const reach = share => { bar.value = Math.max(bar.value, share) }
// Moves the bar from one share to the other as these come in.
export function count(promises, from, to) {
  let done = 0
  for (const promise of promises) promise.catch(() => {}).then(() => reach(from + (to - from) * ++done / promises.length))
}
export const finish = () => sign.remove()

// Nothing can be shown without WebGL2: say so and go no further.
const context = document.createElement('canvas').getContext('webgl2')
if (!context) {
  fail('이 브라우저에서는 볼 수 없습니다. WebGL2가 필요합니다. 컴퓨터의 최신 Chrome, Edge, Firefox, Safari로 열어 주세요. 하드웨어 가속이 꺼져 있으면 브라우저 설정에서 켜 주세요.')
  await new Promise(() => {})
}
context.getExtension('WEBGL_lose_context')?.loseContext()
if (fingers) note.textContent = '컴퓨터에 맞춰 만든 장면이라 휴대전화와 태블릿에서는 느리거나 메모리가 모자라 닫힐 수 있습니다.'
