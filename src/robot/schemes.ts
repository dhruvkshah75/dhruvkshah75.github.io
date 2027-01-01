// A panel to try the colour sets of schemes.css while the page stays where it is. Only on this branch.
const SETS = { violet: 'Violet', raspberry: 'Raspberry', teal: 'Teal', brick: 'Brick', plum: 'Plum', evergreen: 'Evergreen' } as const

export function addSchemes(change: () => void) {
  const { dataset } = document.documentElement, box = document.createElement('aside')
  box.className = 'schemes'
  box.ariaLabel = 'Colours to try'
  box.innerHTML = `<button type="button" class="open"><i></i>Colours</button><div hidden><p>Try the colours</p>
    ${Object.entries(SETS).map(([value, name]) => `<button type="button" data-colour="${value}"><i></i>${name}</button>`).join('')}
    <button type="button" class="close">Close</button></div>`
  const open = box.querySelector<HTMLButtonElement>('.open')!, panel = box.querySelector('div')!, close = box.querySelector<HTMLButtonElement>('.close')!
  const turn = (on: boolean) => {
    panel.hidden = !on
    open.hidden = on
    ;(on ? close : open).focus({ preventScroll: true })
  }
  open.addEventListener('click', () => turn(true))
  close.addEventListener('click', () => turn(false))
  const buttons = [...panel.querySelectorAll<HTMLButtonElement>('[data-colour]')]
  const mark = () => { for (const b of buttons) b.ariaPressed = String(dataset.colour === b.dataset.colour) }
  for (const b of buttons) b.addEventListener('click', () => {
    dataset.colour = b.dataset.colour
    mark()
    change()
  })
  mark()
  document.body.append(box)
}
