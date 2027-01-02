// The words of the site in their places. This runs when the site is built, not in the browser.
import { about, contactLead, contactTitle, experience, person, profiles, projects, projectsLead, projectsTitle, slogan, type Project } from '../shared/content.ts'
import { icons, logos } from '../shared/logos.ts'
import { INKS } from '../shared/inks.ts'
import { SHOWS } from '../shared/shows.ts'

const outside = (href: string) => (href.startsWith('http') ? ' target="_blank" rel="noopener"' : '')
/** `of` is what a link belongs to, for people who hear the page: "Source code, taskflow". */
const button = ({ label, href }: { label: string; href: string }, of = '') => `<a class="button" href="${href}"${of && ` aria-label="${label}, ${of}"`}${outside(href)}>${label}</a>`
const figure = (id: string) => `<div class="view" role="img" aria-label="${SHOWS[id]}"></div>`
const mark = (name: string) => `<svg viewBox="${logos[name].box}" aria-hidden="true"><path d="${logos[name].path}"/></svg>`

/** One page. `label` is its name where no heading says it. */
const page = (id: string, cls: string, html: string, { label = '', group = '' } = {}) => `
<section class="page ${cls}" id="${id}" style="--ink: ${INKS[id]}" tabindex="-1" ${label ? `aria-label="${label}"` : `aria-labelledby="${id}-title"`}${group && ` data-group="${group}"`}>${html}
</section>`

const sections = { about: 'About', projects: 'Projects', experience: 'Experience', contact: 'Contact' }
const menu = Object.entries(sections).map(([id, name]) => `<a href="#${id}" data-name="${name}">${name}</a>`).join('\n    ')

const home = page('home', 'home', `
  <div class="name">
    <h1 translate="no">${person.name.split(' ').map((w) => `<span>${w}</span>`).join(' ')}</h1>
    <p class="measure">${person.role.split(' ').map((w) => `<span>${w}</span>`).join(' ')}</p>
  </div>
  <div class="intro">
    <p>${slogan}</p>
    <p>${person.lead}</p>
  </div>`, { label: `${person.name}, ${person.role}` })

const aboutPage = page('about', 'side', `
  ${figure('about')}
  <div class="text">
    <h2 id="about-title">${about.title}</h2>
    <p class="lead">${about.lead}</p>
    ${about.body.map((p) => `<p>${p}</p>`).join('\n    ')}
  </div>
  <dl class="stack">
    ${about.stack.map(({ label, items }) => `<div><dt>${label}</dt><dd><ul>${items.map((i) => `<li>${mark(i)}${i}</li>`).join('')}</ul></dd></div>`).join('\n    ')}
  </dl>`)

const plate = page('projects', 'plate', `
  <ul class="places">
    <li class="text">
      <h2 id="projects-title">${projectsTitle}</h2>
      <p class="lead">${projectsLead}</p>
    </li>
    ${projects.map((p) => `<li style="--ink: ${INKS[p.slug]}"><a href="#${p.slug}"><span class="shape" data-of="${p.slug}"></span><strong translate="no">${p.name}</strong><span class="about">${p.summary}</span></a></li>`).join('\n    ')}
  </ul>`)

/** Words next to a part of a drawing. */
const LABELS: Record<string, string[]> = { taskflow: ['Queue', 'Workers'], latentzip: ['Photo', '.lz', 'Same photo'] }
const labels = (slug: string) => (LABELS[slug] ? `\n  <p class="tags" aria-hidden="true">${LABELS[slug].map((l) => `<b>${l}</b>`).join('')}</p>` : '')
const project = (p: Project) => page(p.slug, 'side project', `
  ${figure(p.slug)}${labels(p.slug)}
  <div class="text">
    <h3 id="${p.slug}-title" translate="no">${p.name}</h3>
    <p class="lead">${p.summary}</p>
    <ul class="points">
      ${p.points.map((q) => `<li><h4>${q.title}</h4><p>${q.text}</p></li>`).join('\n      ')}
    </ul>
    <p class="built"><span>Built with</span> ${p.built.join(', ')}</p>
    <p class="links">${p.links.map((l) => button(l, p.name)).join(' ')}</p>
  </div>`, { group: 'projects' })

const job = ({ kind, title, place, text }: (typeof experience)['work'] | (typeof experience)['education']) => `
      <article>
        <p class="kind">${kind}</p>
        <h3>${title}</h3>
        <p class="place">${place}</p>
        <p>${text}</p>
      </article>`
const jobs = page('experience', 'side', `
  ${figure('experience')}
  <div class="text">
    <h2 id="experience-title">${experience.title}</h2>
    <p class="lead">${experience.lead}</p>
    <div class="jobs">${job(experience.work)}${job(experience.education)}
    </div>
  </div>`)

const links = Object.entries(profiles) as [keyof typeof profiles, { label: string; href: string }][]
const contact = page('contact', 'side contact', `
  <div class="screen">
    ${figure('contact')}
    <div class="text">
      <h2 id="contact-title">${contactTitle}</h2>
      <p class="lead">${contactLead}</p>
      <p class="links">${links.map(([, l]) => button(l)).join(' ')}</p>
    </div>
  </div>
  <footer style="--ink: ${INKS.footer}">
    <div class="panorama" role="img" aria-label="${SHOWS.footer}"></div>
    <div class="about-me">
      <p class="brand" translate="no">${person.name}</p>
      <p>${person.lead}</p>
    </div>
    <nav aria-label="Pages"><h3>Menu</h3><ul>${Object.entries(sections).map(([id, name]) => `<li><a href="#${id}">${name}</a></li>`).join('')}</ul></nav>
    <nav aria-label="Projects" class="wide"><h3>Projects</h3><ul>${projects.map((p) => `<li><a href="#${p.slug}" translate="no">${p.name}</a></li>`).join('')}</ul></nav>
    <nav aria-label="Elsewhere"><h3>Connect</h3><ul>${links.map(([id, l]) => `<li><a href="${l.href}"${outside(l.href)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[id]}"/></svg>${l.label}</a></li>`).join('')}</ul></nav>
    <a class="up" href="#home">Back to top</a>
  </footer>`)

export const html = `
<a class="skip" href="#about">Skip to content</a>
<header class="top">
  <a class="brand" href="#home" translate="no">${person.name}</a>
  <nav aria-label="Main">
    ${menu}
  </nav>
</header>
<div class="stage" aria-hidden="true"><canvas></canvas></div>
<main>${home}${aboutPage}${plate}${projects.map(project).join('')}${jobs}${contact}
</main>
<nav class="scale" aria-label="Projects, one after the other">
  ${projects.map((p) => `<a href="#${p.slug}" translate="no"><span>${p.name}</span></a>`).join('\n  ')}
</nav>
<button type="button" class="pause" hidden>Pause</button>`
