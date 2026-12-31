import { about, contactLead, contactTitle, experience, person, projects, projectsLead, projectsTitle, slogans } from '../shared/content.ts'
import { built, drawing, link, menu, profileLinks, section, stack, words } from '../shared/html.ts'

/** How each project's page looks and opens, and what its drawing shows. */
const LOOK: Record<string, { tone: string; cut: string; shows: string }> = {
  taskflow: { tone: 'wine', cut: 'drop', shows: 'Tasks line up in a queue. More workers open as it grows. One worker breaks down and its task goes to another.' },
  latentzip: { tone: 'rose', cut: 'squeeze', shows: 'A photo is pressed into a small block beside the bigger JPEG and WebP blocks, then opens again.' },
  oxidrop: { tone: 'paper', cut: 'waves', shows: 'A file leaves a laptop in pieces, crosses the air and is put together again on a phone.' },
  groundtruth: { tone: 'wine', cut: 'tiles', shows: 'An agent walks over its map. Where a sensor disagrees with the map, the map is corrected.' },
  cfast: { tone: 'rose', cut: 'race', shows: 'Test cases run side by side. Each ends in pass or fail, with its time and memory.' },
  droptray: { tone: 'paper', cut: 'sheets', shows: 'Files are dropped into a small tray. The window behind it changes, and one file is dragged out of the tray again.' },
  pageparse: { tone: 'wine', cut: 'slats', shows: 'A light moves down a scanned page. Its heading, text and table come out as a tidy document on the other side.' },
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
        <p class="tagline">${slogans.builder}</p>
        <p>${person.lead}</p>
      </div>
      <p class="hint" aria-hidden="true"></p>`,
})}
${section({
  id: 'about', tone: 'rose split', cut: 'stack', cls: 'about',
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
  id: 'projects', tone: 'lime', cut: 'push', cls: 'index',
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
  id: 'experience', tone: 'paper', cut: 'pull', cls: 'experience',
  html: `
      <div class="copy">
        <h2 id="experience-title">${words(experience.title)}</h2>
        <p class="lead">${experience.lead}</p>
      </div>
      <div class="jobs">${job(experience.work, 'Work')}${job(experience.education, 'Education')}
      </div>`,
})}
${section({
  id: 'contact', tone: 'lime', cut: 'turn', cls: 'contact',
  html: `
      <div class="copy">
        <h2 id="contact-title">${words(contactTitle)}</h2>
        <p class="lead">${contactLead}</p>
        <p class="links">${profileLinks.map((l) => link(l, 'button')).join(' ')}</p>
      </div>
      <footer class="foot">
        <p class="foot-name" translate="no">${person.name}</p>
        <p>${person.role}</p>
        <a href="#home">Back to the top</a>
      </footer>`,
})}
</main>`
