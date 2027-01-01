import { about, contactLead, contactTitle, experience, person, projects, projectsLead, projectsTitle, slogan } from '../shared/content.ts'
import { SHOWS } from '../shared/shows.ts'
import { built, drawing, footer, head, link, menu, profileLinks, section, stack } from '../shared/html.ts'

/** The change that leads to each project. It acts out what the project does. */
const CHANGE: Record<string, string> = { taskflow: 'queue', latentzip: 'zip', oxidrop: 'waves', groundtruth: 'lens', cfast: 'race', droptray: 'pick', pageparse: 'scan' }

const strong = (text: string) => about.key.reduce((t, words) => t.replace(words, '<strong>$&</strong>'), text)

const job = ({ kind, title, place, text }: (typeof experience)['work']) => `
        <article class="panel job">
          <p class="kind">${kind}</p>
          <h3>${title}</h3>
          <p class="place">${place}</p>
          <p class="what">${text}</p>
        </article>`

export const page = `${menu}
<main>
${section({
  id: 'home', cls: 'hero', label: `${person.name}, ${person.role}`,
  html: `
      <h1 class="name" translate="no"><span><b>Dhruv</b></span> <span><b>Shah</b></span></h1>
      <canvas class="rest" aria-hidden="true" hidden></canvas>
      <canvas class="scene" aria-hidden="true"></canvas>
      <div class="intro">
        <p class="role">${person.role}</p>
        <div class="words">
          <p class="tagline">${slogan}</p>
          <p>${person.lead}</p>
        </div>
      </div>`,
})}
${section({
  id: 'about', change: 'eye', cls: 'about',
  html: `
      <div class="copy">${head('about', about.title, about.lead)}
        ${about.body.map((p) => `<p>${strong(p)}</p>`).join('\n        ')}
      </div>
      <div class="panel">
        ${stack(about.stack)}
      </div>`,
})}
${section({
  id: 'projects', change: 'slats', cls: 'index',
  html: `
      <div class="panel">${head('projects', projectsTitle, projectsLead)}
      </div>
      <ul class="names">
        ${projects.map((p) => `<li><a href="#${p.slug}"><strong translate="no">${p.name}</strong><span>${p.summary}</span></a></li>`).join('\n        ')}
      </ul>`,
})}
${projects
  .map((p) => section({
    id: p.slug, group: 'projects', change: CHANGE[p.slug], cls: 'project',
    html: `
      <div class="copy">
        <h3 class="title" id="${p.slug}-title" translate="no">${p.name}</h3>
        <p class="lead">${p.summary}</p>
        <ul class="points">
          ${p.points.map((q) => `<li><h4>${q.title}</h4><p>${q.text}</p></li>`).join('\n          ')}
          <li class="built"><h4>Built with</h4>${built(p.built)}</li>
        </ul>
        <p class="links">${p.links.map((l) => link(l, 'button', p.name)).join(' ')}</p>
      </div>
      <div class="panel show">${drawing(p.slug, SHOWS[p.slug])}
      </div>`,
  }))
  .join('')}
${section({
  id: 'experience', change: 'sort', cls: 'experience',
  html: `${head('experience', experience.title, experience.lead)}
      <div class="jobs">${job(experience.work)}${job(experience.education)}
      </div>`,
})}
${section({
  id: 'contact', tone: 'forest', change: 'plane', cls: 'contact',
  html: `${head('contact', contactTitle, contactLead)}
      <p class="links">${profileLinks.map((l) => link(l, 'way')).join(' ')}</p>${footer}`,
})}
</main>`
