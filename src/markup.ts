// Small pieces of HTML the page is put together from.
import { profiles } from './content.ts'

export const link = ({ label, href }: { label: string; href: string }, cls = 'link') =>
  `<a class="${cls}" href="${href}"${href.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}><span>${label}</span></a>`

export const list = (items: string[], cls = '') => `<ul${cls && ` class="${cls}"`}>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`

export const profileLinks = Object.values(profiles)

export const nav = `
  <a class="skip" href="#about">Skip to content</a>
  <header class="top">
    <a class="brand" href="#top">Dhruv Shah</a>
    <nav aria-label="Pages">
      <a class="link" href="#about"><span>About</span></a>
      <a class="link" href="#projects"><span>Projects</span></a>
      <a class="link" href="#experience"><span>Experience</span></a>
      <a class="link" href="#contact"><span>Contact</span></a>
    </nav>
  </header>`
