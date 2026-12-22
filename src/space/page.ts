import { about, contactLead, experience, person, projects, projectsLead } from '../content.ts'
import { link, list, nav, profileLinks } from '../markup.ts'
import { LIVERY } from './livery.ts'

/** The axes of the drawing: one letter per project, going round the ring. */
const LETTERS = 'ABCDEF'

/** The ring in small, one piece per project, standing the way it does on the drawing. */
const keyPiece = (i: number) => {
  const at = (deg: number, r: number) => [Math.sin((deg * Math.PI) / 180) * r, -Math.cos((deg * Math.PI) / 180) * r].map((v) => v.toFixed(1)).join(' ')
  const from = 306 - 60 * i, to = from + 48
  return `M${at(from, 47)}A47 47 0 0 1 ${at(to, 47)}L${at(to, 31)}A31 31 0 0 0 ${at(from, 31)}Z`
}

/** What each page is called in the index at the edge of the screen. */
const INDEX = [['top', 'Start'], ['about', 'About'], ['projects', 'Projects'], ...projects.map((p) => [p.slug, p.name]), ['experience', 'Experience'], ['contact', 'Contact'], ['end', 'End']]

const job = ({ kind, title, place, text }: (typeof experience)['work'], id: string) => `
      <article class="job" data-ship="${id}">
        <p class="kind">${kind}</p>
        <h3>${title}</h3>
        <p class="place">${place}</p>
        <p>${text}</p>
      </article>`

export const page = `${nav}
<main>
  <section class="page hero" id="top" aria-label="${person.name}, ${person.role}">
    <h1 class="name"><span>Dhruv</span> <span>Shah</span></h1>
    <p class="role">${person.role}</p>
    <div class="intro">
      <p class="tagline">${person.tagline}</p>
      <p>${person.lead}</p>
    </div>
  </section>

  <section class="page about" id="about" aria-labelledby="about-title">
    <div class="copy">
      <h2 id="about-title">First, I take it apart.</h2>
      <p class="lead">${about.lead}</p>
      ${about.body.map((p) => `<p>${about.key.reduce((text, words) => text.replace(words, '<mark>$&</mark>'), p)}</p>`).join('\n      ')}
    </div>
    <dl class="stack">
      ${about.stack.map((s) => `<div class="layer" tabindex="0"><dt>${s.label}</dt><dd>${list(s.items)}</dd></div>`).join('\n      ')}
    </dl>
  </section>

  <section class="page parts" id="projects" aria-labelledby="projects-title">
    <div class="copy">
      <h2 id="projects-title">Six projects, one station.</h2>
      <p class="lead">${projectsLead}</p>
    </div>
    <ul class="labels">
      ${projects.map((p, i) => `<li style="--ink: ${LIVERY[i]}"><a href="#${p.slug}"><strong>${p.name}</strong><span>${p.summary}</span></a></li>`).join('\n      ')}
    </ul>
    <p class="strip"><span>General arrangement</span> <span>Six modules, seen from above</span> <span>Drawn by ${person.name}</span></p>
  </section>
${projects
  .map(
    (p, i) => `
  <section class="page project" id="${p.slug}" data-group="projects" style="--ink: ${LIVERY[i]}" aria-labelledby="${p.slug}-title">
    <header class="title">
      <span class="axis" aria-hidden="true">${LETTERS[i]}</span>
      <h2 id="${p.slug}-title">${p.name}</h2>
      <p class="lead">${p.summary}</p>
      <p class="links">${p.links.map((l) => link(l)).join(' ')}</p>
    </header>
    <ul class="notes">
      ${p.points.map((q) => `<li><h3><span>${q.title}</span></h3><p>${q.text}</p></li>`).join('\n      ')}
    </ul>
    <dl class="facts">
      <div><dt>Built with</dt><dd>${list(p.built)}</dd></div>
      <div><dt>Topics</dt><dd>${list(p.topics)}</dd></div>
    </dl>
  </section>`,
  )
  .join('\n')}

  <section class="page experience" id="experience" aria-labelledby="experience-title">
    <div class="copy">
      <h2 id="experience-title">Off the drawing board.</h2>
      <p class="lead">${experience.lead}</p>
      ${job(experience.work, 'work')}
      ${job(experience.education, 'study')}
    </div>
  </section>

  <section class="page contact" id="contact" aria-labelledby="contact-title">
    <div class="copy">
      <h2 id="contact-title">Make contact.</h2>
      <p class="lead">${contactLead}</p>
      <p class="links">${profileLinks.map((l) => link(l)).join(' ')}</p>
    </div>
  </section>
</main>

<footer class="page end" id="end" aria-label="Footer">
  <p class="closing">The program ran without errors. Thanks for visiting.</p>
  <p class="links">${profileLinks.map((l) => link(l)).join(' ')}<a class="link" href="#top"><span>Run it again</span></a></p>
</footer>

<nav class="key" aria-label="Projects">
  <svg viewBox="-50 -50 100 100">
    ${projects.map((p, i) => `<a href="#${p.slug}" aria-label="${p.name}" style="--ink: ${LIVERY[i]}"><path d="${keyPiece(i)}"/></a>`).join('\n    ')}
    <text class="key-letter" y="9" text-anchor="middle" aria-hidden="true"></text>
  </svg>
</nav>
<nav class="index" aria-label="All pages">
  ${INDEX.map(([id, name]) => `<a href="#${id}"><span>${name}</span></a>`).join('')}
</nav>
<button type="button" class="next"><span class="next-name"></span></button>`
