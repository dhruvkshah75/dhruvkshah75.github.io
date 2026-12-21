import { splitText } from 'animejs'

/**
 * Letters that grow wide near the pointer and squeeze the rest, so the line keeps its length.
 * Returns a function to call every frame; it only works while something is moving.
 */
export function elastic(el: HTMLElement, { rest = 100, near = 125, far = 78, reach = 0.09 } = {}) {
  const chars = splitText(el, { words: { class: 'word' }, chars: { class: 'char' }, accessible: true }).chars as HTMLElement[]
  const width = chars.map(() => rest)
  let middle: number[] = []
  let over = false
  let x = 0
  el.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse') return
    middle = chars.map((c) => c.getBoundingClientRect().left + c.offsetWidth / 2)
    over = true
  })
  el.addEventListener('pointermove', (e) => (x = e.clientX))
  el.addEventListener('pointerleave', () => (over = false))
  return () => {
    chars.forEach((c, i) => {
      const want = over ? far + (near - far) * Math.exp(-(((x - middle[i]) / (innerWidth * reach)) ** 2)) : rest
      if (Math.abs(want - width[i]) < 0.3) return
      width[i] += (want - width[i]) * 0.16
      c.style.fontStretch = `${width[i].toFixed(1)}%`
    })
  }
}
