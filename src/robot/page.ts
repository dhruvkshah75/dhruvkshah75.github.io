import { about, contactLead, contactTitle, experience, person, projects, projectsLead, projectsTitle, slogans } from '../shared/content.ts'
import { built, drawing, link, menu, profileLinks, section, stack } from '../shared/html.ts'

/** What each project's drawing shows. */
const SHOWS: Record<string, string> = {
  taskflow: 'Tasks line up in a queue. More workers open as it grows. One worker breaks down and its task goes to another.',
  latentzip: 'A photo is pressed into a small block beside the bigger JPEG and WebP blocks, then opens again.',
  oxidrop: 'A file leaves a laptop in pieces, crosses the air and is put together again on a phone.',
  groundtruth: 'An agent walks over its map. Where a sensor disagrees with the map, the map is corrected.',
  cfast: 'Test cases run side by side. Each ends in pass or fail, with its time and memory.',
  droptray: 'Files are dropped into a small tray. The window behind it changes, and one file is dragged out of the tray again.',
  pageparse: 'A light moves down a scanned page. Its heading, text and table come out as a tidy document on the other side.',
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

/** The projects lie on top of each other. Every name stays in sight: those already read at the top, the rest at the bottom. */
const layer = (p: (typeof projects)[number], i: number) => `
        <div class="spot" id="${p.slug}" style="--i: ${i}"></div>
        <h3 class="tab" style="--i: ${i}" data-tone="${i}"><a href="#${p.slug}" translate="no">${p.name}</a><span>${p.summary}</span></h3>
        <article class="layer" style="--i: ${i}" data-tone="${i}" aria-label="${p.name}">
          <div class="copy">
            <p class="lead">${p.summary}</p>
            <ul class="points">
              ${p.points.map((q) => `<li><h4>${q.title}</h4><p>${q.text}</p></li>`).join('\n              ')}
            </ul>
            ${built(p.built)}
            <p class="links">${p.links.map((l) => link(l, 'button', p.name)).join(' ')}</p>
          </div>
          <div class="show">${drawing(p.slug, SHOWS[p.slug])}
          </div>
        </article>`

export const page = `${menu}
<main>
${section({
  id: 'home', tone: 'ice', cls: 'hero', label: `${person.name}, ${person.role}`,
  html: `
      <h1 class="name" translate="no"><span><b>Dhruv</b></span> <span><b>Shah</b></span></h1>
      <canvas class="scene" aria-hidden="true"></canvas>
      <div class="intro">
        <p class="role">${person.role}</p>
        <div class="words">
          <p class="tagline">${slogans.robot}</p>
          <p>${person.lead}</p>
        </div>
      </div>`,
})}
${section({
  id: 'about', tone: 'ultra', cut: 'slices', cls: 'about',
  html: `
      <div class="copy">
        <h2 id="about-title">${about.title}</h2>
        <p class="lead">${about.lead}</p>
        ${about.body.map((p) => `<p>${strong(p)}</p>`).join('\n        ')}
      </div>
      ${stack(about.stack)}`,
})}
${section({
  id: 'projects', tone: 'ice', cut: 'sheets', cls: 'projects',
  html: `
      <div class="copy">
        <h2 id="projects-title">${projectsTitle}</h2>
        <p class="lead">${projectsLead}</p>
      </div>
      <div class="layers" style="--n: ${projects.length}">${projects.map(layer).join('')}
      </div>`,
})}
${section({
  id: 'experience', tone: 'paper', cut: 'slats', cls: 'experience',
  html: `
      <div class="copy">
        <h2 id="experience-title">${experience.title}</h2>
        <p class="lead">${experience.lead}</p>
      </div>
      <div class="jobs">${job(experience.work, 'Work')}${job(experience.education, 'Education')}
      </div>`,
})}
${section({
  id: 'contact', tone: 'orange', cut: 'rings', cls: 'contact',
  html: `
      <div class="copy">
        <h2 id="contact-title">${contactTitle}</h2>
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
