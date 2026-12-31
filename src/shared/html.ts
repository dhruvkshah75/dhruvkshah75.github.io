// Small pieces of HTML that both sites are put together from. This runs when the site is built, not in the browser.
import { person, profiles } from './content.ts'
import { logos } from './logos.ts'

/** `of` is what the link belongs to, for people who hear the page: "Source code, taskflow". */
export const link = ({ label, href }: { label: string; href: string }, cls = 'link', of = '') =>
  `<a class="${cls}" href="${href}"${of && ` aria-label="${label}, ${of}"`}${href.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${label}</a>`

export const list = (items: string[], cls = '') => `<ul${cls && ` class="${cls}"`}>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`

/** The tech stack: a group for each kind of tool, with everything lined up in the same columns. */
export const stack = (groups: { label: string; items: string[] }[]) => `<dl class="stack">
        ${groups.map(({ label, items }) => `<div><dt>${label}</dt><dd><ul>${items.map((i) => `<li><svg viewBox="${logos[i].box}" aria-hidden="true"><path d="${logos[i].path}"/></svg>${i}</li>`).join('')}</ul></dd></div>`).join('\n        ')}
      </dl>`

/** What a project is made with, as a row of labels. */
export const built = (items: string[]) => `<div class="built"><p>Built with</p>${list(items)}</div>`

/** Gives the mark at the end of a heading its own colour. */
export const ending = (text: string) => text.replace(/[.?]$/, '<span class="end">$&</span>')

/** Wraps each word, so a heading can be moved into place word by word. */
export const words = (text: string) => text.split(' ').map((w) => `<span class="w"><span>${w}</span></span>`).join(' ')

/** The place for a project's drawing, with a button to stop it. `shows` describes it for people who do not see it. */
export const drawing = (slug: string, shows: string) => `
          <figure role="img" aria-label="${shows}" data-sketch="${slug}"></figure>
          <button type="button" class="pause">Pause</button>`

/** One quiet line at the end of the last page. The year is the one in which the site is built. */
export const footer = `
      <footer class="foot">
        <p>© ${new Date().getFullYear()} <span translate="no">${person.name}</span></p>
        <a href="#home">Back to top</a>
      </footer>`

export const profileLinks = Object.values(profiles)

export const menu = `
<a class="skip" href="#about">Skip to content</a>
<header class="top">
  <a class="brand" href="#home" translate="no">${person.name}</a>
  <nav aria-label="Main">
    <a href="#about">About</a>
    <a href="#projects">Projects</a>
    <a href="#experience">Experience</a>
    <a href="#contact">Contact</a>
  </nav>
</header>`

interface Section {
  id: string
  /** Its colours, a class in style.css. */
  tone: string
  /** How it opens, one of cuts.ts. The first section has none. */
  cut?: string
  cls: string
  html: string
  /** The menu entry it belongs to, if that is not its own id. */
  group?: string
  label?: string
}

/** One section of the site. See pages.css for what the wrappers do. */
export const section = ({ id, tone, cut, cls, html, group, label }: Section) => `
<section class="page ${tone}"${cut ? ` data-cut="${cut}"` : ''}${group ? ` data-group="${group}"` : ''} ${label ? `aria-label="${label}"` : `aria-labelledby="${id}-title"`}>
  <div class="stop" id="${id}" tabindex="-1"></div>
  <div class="hold"><div class="pin">${cut ? '<div class="cut" aria-hidden="true"></div>' : ''}
    <div class="body ${cls}">${html}
    </div>
  </div></div>
</section>`
