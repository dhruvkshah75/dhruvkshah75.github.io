import { about, contactLead, contactTitle, experience, person, projects, projectsLead, projectsTitle } from '../shared/content.ts'
import { SHOWS } from '../shared/shows.ts'
import { built, drawing, footer, link, menu, profileLinks, section, stack, words } from '../shared/html.ts'

/** The colours of each project's page, where the columns that put it up come from, and what its drawing shows. */
const LOOK: Record<string, { tone: string; cut: string; shows: string }> = {
  taskflow: { tone: 'wine', cut: 'right', shows: SHOWS.taskflow },
  latentzip: { tone: 'rose', cut: 'left', shows: SHOWS.latentzip },
  oxidrop: { tone: 'paper', cut: 'right', shows: SHOWS.oxidrop },
  groundtruth: { tone: 'wine', cut: 'left', shows: SHOWS.groundtruth },
  cfast: { tone: 'rose', cut: 'right', shows: SHOWS.cfast },
  droptray: { tone: 'paper', cut: 'left', shows: SHOWS.droptray },
  pageparse: { tone: 'wine', cut: 'right', shows: SHOWS.pageparse },
}

/** Makes the phrases listed in the content stand out. */
const strong = (text: string) => about.key.reduce((t, words) => t.replace(words, '<strong>$&</strong>'), text)

const job = ({ title, place, text }: (typeof experience)['work'], kind: string) => `
          <article class="job">
            <p class="kind">${kind}</p>
            <h3>${title}</h3>
            <p class="place">${place}</p>
            <p>${text}</p>
          </article>`

export const page = `${menu}
<main>
${section({
  id: 'home', tone: 'wine', cls: 'hero', label: `${person.name}, ${person.role}`,
  html: `
      <canvas class="scene" aria-hidden="true"></canvas>
      <h1 class="name" translate="no"><span>Dhruv</span> <span>Shah</span></h1>
      <div class="intro">
        <p class="role">${person.role}</p>
        <div class="words">
          <p class="hint" aria-hidden="true"></p>
          <p class="lead">${person.lead}</p>
        </div>
      </div>`,
})}
${section({
  id: 'about', tone: 'rose split', cut: 'right', cls: 'about',
  html: `
      <div class="copy">
        <h2 id="about-title">${words(about.title)}</h2>
        <p class="lead">${about.lead}</p>
        ${about.body.map((p) => `<p>${strong(p)}</p>`).join('\n        ')}
      </div>
      <div class="block">
        ${stack(about.stack)}
      </div>`,
})}
${section({
  id: 'projects', tone: 'lime', cut: 'out', cls: 'index',
  html: `
      <div class="copy">
        <h2 id="projects-title">${words(projectsTitle)}</h2>
        <p class="lead">${projectsLead}</p>
      </div>
      <ul class="names">
        ${projects.map((p) => `<li><a href="#${p.slug}"><strong translate="no">${p.name}</strong><span>${p.summary}</span></a></li>`).join('\n        ')}
      </ul>`,
})}
${projects
  .map((p) => section({
    id: p.slug, group: 'projects', tone: `${LOOK[p.slug].tone} split`, cut: LOOK[p.slug].cut, cls: 'project',
    html: `
      <div class="copy">
        <h3 class="title" id="${p.slug}-title" translate="no">${words(p.name)}</h3>
        <p class="lead">${p.summary}</p>
        <ul class="points">
          ${p.points.map((q) => `<li><h4>${q.title}</h4><p>${q.text}</p></li>`).join('\n          ')}
        </ul>
        ${built(p.built)}
        <p class="links">${p.links.map((l) => link(l, 'button', p.name)).join(' ')}</p>
      </div>
      <div class="block show">${drawing(p.slug, LOOK[p.slug].shows)}
      </div>`,
  }))
  .join('')}
${section({
  id: 'experience', tone: 'blush split', cut: 'left', cls: 'experience',
  html: `
      <div class="copy">
        <h2 id="experience-title">${words(experience.title)}</h2>
        <p class="lead">${experience.lead}</p>
      </div>
      <div class="block">
        <div class="jobs">${job(experience.work, 'Work')}${job(experience.education, 'Education')}
        </div>
      </div>`,
})}
${section({
  id: 'contact', tone: 'lime', cut: 'in', cls: 'contact',
  html: `
      <div class="copy">
        <h2 id="contact-title">${words(contactTitle)}</h2>
        <p class="lead">${contactLead}</p>
        <p class="links">${profileLinks.map((l) => link(l, 'button')).join(' ')}</p>
      </div>${footer}`,
})}
</main>`
