// Small pieces of HTML that the site is put together from. This runs when the site is built, not in the browser.
import { person, profiles } from './content.ts'
import { logos } from './logos.ts'

/** `of` is what the link belongs to, for people who hear the page: "Source code, taskflow". */
export const link = ({ label, href }: { label: string; href: string }, cls = 'link', of = '') =>
  `<a class="${cls}" href="${href}"${of && ` aria-label="${label}, ${of}"`}${href.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${label}</a>`

/** The tech stack as one long shelf: a group for each kind of tool. `--n` is how many stand side by side, two deep where there are more. */
export const shelf = (groups: { label: string; items: string[] }[]) => `<dl class="shelf">
        ${groups.map(({ label, items }) => `<div style="--n:${items.length > 3 ? Math.ceil(items.length / 2) : items.length}"><dt>${label}</dt><dd><ul>${items.map((i) => `<li><svg viewBox="${logos[i].box}" aria-hidden="true"><path d="${logos[i].path}"/></svg>${i}</li>`).join('')}</ul></dd></div>`).join('\n        ')}
      </dl>`

/** What a project is made with, as one plain line. */
export const built = (items: string[]) => `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`

/** The top of a page: its name, and what it is about. */
export const head = (id: string, title: string, lead: string) => `
      <div class="head">
        <h2 id="${id}-title">${title}</h2>
        <p class="lead">${lead}</p>
      </div>`

/** The place for a project's drawing, with a button to stop it. `shows` describes it for people who do not see it. */
export const drawing = (slug: string, shows: string) => `
      <figure class="stage" role="img" aria-label="${shows}" data-sketch="${slug}"></figure>
      <button type="button" class="pause">Pause</button>`

/** One quiet line at the end of the last page. The year is the one in which the site is built. */
export const footer = `
      <footer class="foot">
        <p>© ${new Date().getFullYear()} <span translate="no">${person.name}</span></p>
        <a href="#home">Back to top</a>
      </footer>`

export const profileLinks = Object.values(profiles)

/** The little block in front of the links hangs over the section one is in, and travels along as the arm does on its track. */
export const menu = `
<a class="skip" href="#about">Skip to content</a>
<header class="top">
  <a class="brand" href="#home" translate="no">${person.name}</a>
  <nav aria-label="Main">
    <i class="trolley" aria-hidden="true"></i>
    <a href="#about">About</a>
    <a href="#projects">Projects</a>
    <a href="#experience">Experience</a>
    <a href="#contact">Contact</a>
  </nav>
</header>`

interface Section {
  id: string
  /** `forest` for the one page that turns the colours around. */
  tone?: string
  /** How the page before it gives way to it, one of src/changes. The first section has none. */
  change?: string
  cls: string
  html: string
  /** The menu entry it belongs to, if that is not its own id. */
  group?: string
  label?: string
}

/** One section of the site. See pages.css for what the wrappers do. */
export const section = ({ id, tone = '', change, cls, html, group, label }: Section) => `
<section class="page${tone && ` ${tone}`}"${change ? ` data-change="${change}"` : ''}${group ? ` data-group="${group}"` : ''} ${label ? `aria-label="${label}"` : `aria-labelledby="${id}-title"`}>
  <div class="stop" id="${id}" tabindex="-1"></div>
  <div class="hold"><div class="pin">
    <div class="body ${cls}">${html}
    </div>
  </div></div>
</section>`
