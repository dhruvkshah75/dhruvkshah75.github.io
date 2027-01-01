// Takes a picture of a page, so that the change to the next one can do with it whatever it wants.
//
// The browser has already laid the page out. This goes through it and paints the same words, boxes, logos and drawings
// at the same places on a canvas. It knows just what the pages of this site are made of, and nothing else.

/** Paints a canvas of the page that cannot simply be copied. Returns false for one that can. */
export type Live = (from: HTMLCanvasElement, g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => boolean

/** The names that a canvas has for how wide a font is. CSS gives it in percent. */
const WIDTHS: [number, string][] = [[75, 'condensed'], [87.5, 'semi-condensed'], [100, ''], [112.5, 'semi-expanded'], [125, 'expanded']]
const width = (percent: string) => WIDTHS.reduce((a, b) => (Math.abs(b[0] - parseFloat(percent)) < Math.abs(a[0] - parseFloat(percent)) ? b : a))[1]

/** Paints the page `body`, scrolled `down` by so many pixels, onto a canvas that has `scale` dots for a pixel. */
export function paint(body: HTMLElement, g: CanvasRenderingContext2D, scale: number, down: number, ground: string, live?: Live) {
  const { width: w, height: h } = g.canvas, origin = body.getBoundingClientRect(), left = origin.left, top = origin.top + down, high = h / scale
  const line = document.createRange(), spaced = 'letterSpacing' in g
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = 1
  g.fillStyle = ground
  g.fillRect(0, 0, w, h)
  g.setTransform(scale, 0, 0, scale, 0, 0)
  g.textBaseline = 'alphabetic'
  g.textAlign = 'left'

  function words(node: Text, style: CSSStyleDeclaration) {
    const text = node.data
    if (!/\S/.test(text)) return
    g.font = `${style.fontStyle} ${style.fontWeight} ${width(style.fontStretch)} ${style.fontSize} ${style.fontFamily}`
    g.fillStyle = style.color
    if (spaced) g.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing
    const { fontBoundingBoxAscent: up } = g.measureText('x')
    // What stands on one line is written in one go. Without letterSpacing each letter is put in its place by itself.
    let run = '', x = 0, y = 0, tall = 0
    const write = () => {
      // The browser puts the foot of a line on a whole pixel.
      if (run && y < high && y + tall > 0) g.fillText(run, x, Math.round(y + up))
      run = ''
    }
    for (const { 0: word, index } of text.matchAll(spaced ? /\S+/g : /\S/g)) {
      line.setStart(node, index)
      line.setEnd(node, index + word.length)
      const box = line.getBoundingClientRect(), at = box.top - top
      if (spaced && run && Math.abs(at - y) < 2) {
        run += ` ${word}`
        continue
      }
      write()
      run = word
      x = box.left - left
      y = at
      tall = box.height
    }
    write()
  }

  function visit(el: Element) {
    const style = getComputedStyle(el)
    if (style.display === 'none') return
    const box = el.getBoundingClientRect(), x = box.left - left, y = box.top - top, before = g.globalAlpha
    if (el !== body) g.globalAlpha *= Number(style.opacity)
    if (el instanceof HTMLCanvasElement) {
      if (el.width && el.height && !live?.(el, g, x, y, box.width, box.height)) g.drawImage(el, x, y, box.width, box.height)
    } else if (el instanceof SVGSVGElement) {
      const { x: vx, y: vy, width: vw } = el.viewBox.baseVal, path = el.querySelector('path')!, k = box.width / vw
      g.save()
      g.translate(x, y)
      g.scale(k, k)
      g.translate(-vx, -vy)
      g.fillStyle = style.fill
      g.beginPath()
      g.rect(vx, vy, vw, vw)
      g.clip()
      g.fill(new Path2D(path.getAttribute('d')!))
      g.restore()
    } else {
      if (!/(, 0\)|transparent)$/.test(style.backgroundColor)) {
        g.fillStyle = style.backgroundColor
        g.beginPath()
        g.roundRect(x, y, box.width, box.height, parseFloat(style.borderTopLeftRadius) || 0)
        g.fill()
      }
      const border = parseFloat(style.borderBottomWidth)
      if (border) {
        g.fillStyle = style.borderBottomColor
        g.fillRect(x, y + box.height - border, box.width, border)
      }
      for (const child of el.childNodes) {
        if (child instanceof Text) words(child, style)
        else if (child instanceof Element) visit(child)
      }
    }
    g.globalAlpha = before
  }
  visit(body)
}
