// The few bits of HTML both themes need.
import { profiles } from './content.ts'

export const link = ({ label, href }: { label: string; href: string }, cls = 'link') =>
  `<a class="${cls}" href="${href}"${href.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${label}</a>`

export const list = (items: string[], cls = '') => `<ul${cls && ` class="${cls}"`}>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`

export const profileLinks = Object.values(profiles)

export const nav = `
  <a class="skip" href="#about">Skip to content</a>
  <header class="top">
    <a class="brand" href="#top">Dhruv Shah</a>
    <nav aria-label="Pages">
      <a href="#about">About</a>
      <a href="#projects">Projects</a>
      <a href="#experience">Experience</a>
      <a href="#contact">Contact</a>
    </nav>
  </header>`
