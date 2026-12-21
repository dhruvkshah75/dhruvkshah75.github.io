// Renders the whole page to HTML at build time (vite.config.ts), so the copy ships in the
// document. Empty boxes with data- attributes are where the 3D scene lines itself up.

import { about, contact, experience, person, projects, projectsIntro } from './data.ts'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const link = (href: string, inner: string, cls = '', attrs = '') => {
  const away = href.startsWith('http')
  return `<a${cls ? ` class="${cls}"` : ''} href="${esc(href)}"${attrs}${away ? ' target="_blank" rel="noopener"' : ''}>${inner}${
    away ? '<span class="sr-only"> (opens in a new tab)</span>' : ''
  }</a>`
}

const sections = [
  { id: 'about', label: 'About' },
  { id: 'projects', label: 'Projects' },
  { id: 'experience', label: 'Experience' },
  { id: 'contact', label: 'Contact' },
]

export const renderBar = () => `<header class="bar" data-late>
  <a class="bar__home" href="#top" aria-keyshortcuts="H">${person.name}</a>
  <nav aria-label="Sections"><ul role="list">${sections
    .map((s) => `<li><a href="#${s.id}" aria-keyshortcuts="${s.label[0]}">${s.label}</a></li>`)
    .join('')}</ul></nav>
</header>`

const hero = () => `<section class="hero" id="top" data-floor aria-label="Introduction">
  <h1 class="hero__name">${person.name}</h1>
  <div class="hero__wall" data-wall></div>
  <i class="hero__ground" data-ground></i>
  <i class="post hero__post" data-post="2.3" data-face="-104"></i>
  <div class="hero__text" data-late>
    <p class="hero__role">${person.role}</p>
    <p>${esc(person.tagline)} ${esc(person.lead)}</p>
  </div>
  <div class="hero__sim" data-late>
    <p>These racks are a small cluster keeping my name up. Click one to crash it: the rest vote in a new leader while the watchdog runs over to restart it.</p>
    <p class="hero__status" data-status role="status">All racks up.</p>
    <p class="row"><button class="button" type="button" data-crash>Crash the leader</button><button class="button button--quiet" type="button" data-replay>Replay the scene</button></p>
  </div>
</section>`

/** What the note under the modules says about a skill: the projects built with it. */
function skillNote(skill: string, group: string): string {
  const used = projects.filter((p) => p.built.includes(skill)).map((p) => p.name)
  if (!used.length) return `${skill} is one of the ${group.toLowerCase()} I work with.`
  const list = used.length > 1 ? `${used.slice(0, -1).join(', ')} and ${used[used.length - 1]}` : used[0]
  return `${skill} runs in ${list}.`
}

const aboutSection = () => `<section class="about floor" id="about" data-floor>
  <div class="about__text">
    <h2>${about.title}</h2>
    <p class="lead">${esc(about.lead)}</p>
    ${about.body.map((p) => `<p>${p}</p>`).join('')}
  </div>
  <div class="kit" data-spot>
    <h3>${about.stackTitle}</h3>
    ${about.stack
      .map(
        (g) => `<div class="kit__case" data-case><h4>${g.label}</h4><ul role="list">${g.items
          .map((t) => `<li><button type="button" data-module data-note="${esc(skillNote(t, g.label))}">${esc(t)}</button></li>`)
          .join('')}</ul></div>`,
      )
      .join('')}
    <p class="kit__note" data-kit-note role="status">Point at a module to see where I use it.</p>
  </div>
  <i class="post" style="left:43%" data-post="1.9" data-face="-62"></i>
  <i class="floor__ground" data-ground></i>
</section>`

const project = (p: (typeof projects)[number], i: number) => `<article class="project floor${i % 2 ? ' project--flip' : ''}" id="${p.slug}" data-floor>
  <div class="project__stand"><button class="rack" type="button" data-spot data-rack="${p.slug}" aria-label="${esc(`${p.poke} on the ${p.name} rack`)}"></button><i class="post project__post" data-post="2" data-face="${i % 2 ? -112 : -68}"></i></div>
  <div class="project__text">
    <h3>${p.name}</h3>
    <p class="lead">${esc(p.summary)}</p>
    <dl>${p.highlights.map((h) => `<div><dt>${esc(h.title)}</dt><dd>${esc(h.text)}</dd></div>`).join('')}</dl>
    <p class="project__made"><b>Built with</b> ${esc(p.built.join(', '))}<br /><b>Filed under</b> ${esc(p.topics.join(', '))}</p>
    <p class="row">${p.links.map((l, k) => link(l.href, l.label, k ? 'button button--quiet' : 'button')).join('')}</p>
    <p class="project__lights"><b>On the rack.</b> ${esc(p.lights)}</p>
  </div>
  <i class="floor__ground" data-ground></i>
</article>`

const projectsSection = () => `<section class="projects" id="projects" aria-labelledby="t-projects">
  <header class="projects__head">
    <h2 id="t-projects">${projectsIntro.title}</h2>
    <p class="lead">${esc(projectsIntro.lead)} The lights on each rack are a small live model of what the project does. Click one to interfere.</p>
  </header>
  ${projects.map(project).join('\n')}
</section>`

const experienceSection = () => `<section class="work floor" id="experience" data-floor>
  <h2>${experience.title}</h2>
  <p class="lead">${esc(experience.lead)}</p>
  <div class="units" data-units>
    ${experience.entries
      .map(
        (e) => `<article class="unit" data-unit><div><h3>${esc(e.title)}</h3><p class="unit__place">${esc(e.place)}</p></div><p>${esc(e.text)}</p></article>`,
      )
      .join('')}
    <p class="unit unit--open" data-unit="open"><a href="#contact">This slot is open.</a></p>
  </div>
  <i class="post" style="right:17%" data-post="1.8" data-face="-118"></i>
  <i class="floor__ground" data-ground></i>
</section>`

const contactSection = () => {
  const jacks = [
    { href: `mailto:${person.email}`, name: 'Email', text: person.email },
    { href: person.github, name: 'GitHub', text: 'dhruvkshah75' },
    { href: person.linkedin, name: 'LinkedIn', text: 'Dhruv Shah' },
  ]
  return `<section class="contact floor" id="contact" data-floor>
  <div class="contact__text"><h2>${contact.title}</h2><p class="lead">${esc(contact.lead)}</p></div>
  <ul class="jacks" role="list" data-spot>${jacks
    .map((j) => `<li>${link(j.href, `<i data-jack></i><strong>${j.name}</strong><span>${j.text}</span>`, 'jack')}</li>`)
    .join('')}</ul>
  <i class="post" style="left:30%" data-post="1.9" data-face="-60"></i>
  <i class="floor__ground" data-ground></i>
</section>`
}

export const renderPage = () => [hero(), aboutSection(), projectsSection(), experienceSection(), contactSection()].join('\n')

export const renderFooter = () => {
  const credit = (role: string, who: string) => `<div><dt>${role}</dt><dd>${who}</dd></div>`
  return `<footer class="end" data-end>
  <i class="end__lamp" data-lamp></i>
  <div class="end__roll">
    <p class="end__line">Still on watch.</p>
    <dl class="credits">
      ${credit('Written and built by', person.name)}
      ${credit('Starring', projects.map((p) => `<a href="#${p.slug}">${p.name}</a>`).join(', '))}
      ${credit('The watchdog', 'Itself')}
      ${credit('On location at', 'BITS Pilani, Goa')}
      ${credit('Effects', 'All drawn by code in your browser, with no images and no video')}
      ${credit('Reach the crew', `${link(`mailto:${person.email}`, 'Email')}, ${link(person.github, 'GitHub')}, ${link(person.linkedin, 'LinkedIn')}`)}
    </dl>
    <p class="end__note">In software, a watchdog is the small process that notices when a system has stopped, and starts it again. No servers were harmed in this one. Several were restarted.</p>
  </div>
  <p class="end__name" data-lit aria-hidden="true">${person.name}</p>
</footer>`
}
