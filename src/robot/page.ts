import { about, contactLead, contactTitle, experience, person, projects, projectsLead, projectsTitle, slogan } from '../shared/content.ts'
import { SHOWS } from '../shared/shows.ts'
import { drawing, footer, built, ending, link, menu, profileLinks, section, stack } from '../shared/html.ts'

/** The colours of each project's page and of the screen on it, and the side that its columns come from. */
const LOOK: Record<string, { tone: string; cut: string }> = {
  taskflow: { tone: 'pale on-main', cut: 'right' },
  latentzip: { tone: 'main on-tint', cut: 'left' },
  oxidrop: { tone: 'light on-main', cut: 'right' },
  groundtruth: { tone: 'main on-light', cut: 'left' },
  cfast: { tone: 'tint on-main', cut: 'right' },
  droptray: { tone: 'main on-tint', cut: 'left' },
  pageparse: { tone: 'light on-main', cut: 'right' },
}

const strong = (text: string) => about.key.reduce((t, words) => t.replace(words, '<strong>$&</strong>'), text)

const job = ({ title, place, text }: (typeof experience)['work'], kind: string) => `
        <article class="plate job">
          <p class="kind">${kind}</p>
          <div>
            <h3>${title}</h3>
            <p class="place">${place}</p>
          </div>
          <p>${text}</p>
        </article>`

export const page = `${menu}
<main>
${section({
  id: 'home', tone: 'light', cls: 'hero', label: `${person.name}, ${person.role}`,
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
  id: 'about', tone: 'pale on-main', cut: 'right', cls: 'about',
  html: `
      <div class="copy">
        <h2 id="about-title">${ending(about.title)}</h2>
        <p class="lead">${about.lead}</p>
        ${about.body.map((p) => `<p>${strong(p)}</p>`).join('\n        ')}
      </div>
      <div class="plate">
        ${stack(about.stack)}
      </div>`,
})}
${section({
  id: 'projects', tone: 'main', cut: 'out', cls: 'index',
  html: `
      <div class="copy">
        <h2 id="projects-title">${ending(projectsTitle)}</h2>
        <p class="lead">${projectsLead}</p>
      </div>
      <ul class="names">
        ${projects.map((p) => `<li><a href="#${p.slug}"><strong translate="no">${p.name}</strong><span>${p.summary}</span></a></li>`).join('\n        ')}
      </ul>`,
})}
${projects
  .map((p) => section({
    id: p.slug, group: 'projects', tone: LOOK[p.slug].tone, cut: LOOK[p.slug].cut, cls: 'project',
    html: `
      <div class="copy">
        <h3 class="title" id="${p.slug}-title" translate="no">${p.name}</h3>
        <p class="lead">${p.summary}</p>
        <ul class="points">
          ${p.points.map((q) => `<li><h4>${q.title}</h4><p>${q.text}</p></li>`).join('\n          ')}
        </ul>
        ${built(p.built)}
        <p class="links">${p.links.map((l) => link(l, 'button', p.name)).join(' ')}</p>
      </div>
      <div class="plate show">${drawing(p.slug, SHOWS[p.slug])}
      </div>`,
  }))
  .join('')}
${section({
  id: 'experience', tone: 'pale', cut: 'left', cls: 'experience',
  html: `
      <div class="copy">
        <h2 id="experience-title">${ending(experience.title)}</h2>
        <p class="lead">${experience.lead}</p>
      </div>
      <div class="jobs">${job(experience.work, 'Work')}${job(experience.education, 'Education')}
      </div>`,
})}
${section({
  id: 'contact', tone: 'main', cut: 'in', cls: 'contact',
  html: `
      <div class="copy">
        <h2 id="contact-title">${ending(contactTitle)}</h2>
        <p class="lead">${contactLead}</p>
        <p class="links">${profileLinks.map((l) => link(l, 'button')).join(' ')}</p>
      </div>${footer}`,
})}
</main>`
