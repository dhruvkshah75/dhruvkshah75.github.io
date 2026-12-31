// A panel to try the variations of schemes.css while the page stays where it is. Only on this branch.
const CHOICES = {
  colour: { title: 'Contrast colour', of: { yellow: 'Yellow', red: 'Red', pink: 'Pink', violet: 'Violet', green: 'Green', lime: 'Lime' } },
  robot: { title: 'Panels on the robot', of: { white: 'White', black: 'Black', colour: 'In colour' } },
  pages: { title: 'Pages', of: { light: 'All light', dark: 'Some black' } },
} as const

export function addSchemes(change: () => void) {
  const { dataset } = document.documentElement, box = document.createElement('aside')
  box.className = 'schemes'
  box.ariaLabel = 'Colours to try'
  box.innerHTML = `<button type="button">Colours</button><div hidden>${Object.entries(CHOICES).map(([key, { title, of }]) => `
    <div role="group" aria-labelledby="try-${key}"><p id="try-${key}">${title}</p><div>${Object.entries(of).map(([value, name]) => `<button type="button" data-${key}="${value}"${key === 'colour' ? ` aria-label="${name}" title="${name}"` : ''}>${key === 'colour' ? '' : name}</button>`).join('')}</div></div>`).join('')}
    <button type="button" class="close">Close</button></div>`
  const open = box.querySelector('button')!, panel = box.querySelector('div')!, close = box.querySelector<HTMLButtonElement>('.close')!
  const turn = (on: boolean) => {
    panel.hidden = !on
    open.hidden = on
    ;(on ? close : open).focus({ preventScroll: true })
  }
  open.addEventListener('click', () => turn(true))
  close.addEventListener('click', () => turn(false))
  const buttons = Object.keys(CHOICES).flatMap((key) => [...panel.querySelectorAll<HTMLButtonElement>(`button[data-${key}]`)].map((button) => ({ button, key, value: button.dataset[key]! })))
  const mark = () => { for (const { button, key, value } of buttons) button.ariaPressed = String(dataset[key] === value) }
  for (const { button, key, value } of buttons) button.addEventListener('click', () => {
    dataset[key] = value
    mark()
    change()
  })
  mark()
  document.body.append(box)
}
