import { about, contactLead, experience, person, projects, projectsLead } from '../content.ts'
import { link, list, nav, profileLinks } from '../markup.ts'

const job = ({ kind, title, place, text }: (typeof experience)['work']) => `
      <article class="orbit">
        <p class="kind">${kind}</p>
        <h3>${title}</h3>
        <p class="place">${place}</p>
        <p>${text}</p>
      </article>`

// What each module does when it is asked to.
const actions: Record<string, string> = {
  taskflow: 'Crash a worker',
  latentzip: 'Compress it again',
  oxidrop: 'Send another file',
  gamesync: 'Ping the server',
  groundtruth: 'Move the rock',
  cfast: 'Run the tests',
}

export const page = `${nav}
<main>
  <section class="page hero" id="top" aria-label="${person.name}, ${person.role}">
    <h1 class="name"><span>Dhruv</span> <span>Shah</span></h1>
    <p class="star-note">Dhruv is Sanskrit for the pole star, the one the whole sky turns around.</p>
    <p class="role">${person.role}</p>
    <div class="intro">
      <p class="tagline">${person.tagline}</p>
      <p>${person.lead}</p>
    </div>
  </section>

  <section class="page about" id="about" aria-labelledby="about-title">
    <div class="copy">
      <h2 id="about-title">Somebody keeps the lights on.</h2>
      <p class="lead">${about.lead}</p>
      ${about.body.map((p) => `<p>${p}</p>`).join('\n      ')}
      <dl class="stack">
        ${about.stack.map((s) => `<div><dt>${s.label}</dt><dd>${list(s.items)}</dd></div>`).join('\n        ')}
      </dl>
    </div>
  </section>

  <section class="page parts" id="projects" aria-labelledby="projects-title">
    <div class="copy">
      <h2 id="projects-title">One station, six projects.</h2>
      <p class="lead">${projectsLead}</p>
    </div>
    <ul class="labels">
      ${projects.map((p) => `<li><a href="#${p.slug}"><strong>${p.name}</strong><span>${p.summary}</span></a></li>`).join('\n      ')}
    </ul>
  </section>
${projects
  .map(
    (p) => `
  <section class="page project" id="${p.slug}" data-group="projects" aria-labelledby="${p.slug}-title">
    <div class="copy">
      <h2 id="${p.slug}-title">${p.name}</h2>
      <p class="lead">${p.summary}</p>
      <ul class="points">
        ${p.points.map((q) => `<li><h3>${q.title}</h3><p>${q.text}</p></li>`).join('\n        ')}
      </ul>
      <dl class="facts">
        <div><dt>Built with</dt><dd>${list(p.built)}</dd></div>
        <div><dt>Topics</dt><dd>${list(p.topics)}</dd></div>
      </dl>
      <p class="links">${p.links.map((l) => link(l)).join(' ')}<button type="button" class="act">${actions[p.slug]}</button></p>
    </div>
  </section>`,
  )
  .join('\n')}

  <section class="page experience" id="experience" aria-labelledby="experience-title">
    <div class="copy">
      <h2 id="experience-title">What keeps pulling me in.</h2>
      <p class="lead">${experience.lead}</p>
      ${job(experience.work)}
      ${job(experience.education)}
    </div>
  </section>

  <section class="page contact" id="contact" aria-labelledby="contact-title">
    <div class="copy">
      <h2 id="contact-title">Say hello.</h2>
      <p class="lead">${contactLead}</p>
      <p class="links">${profileLinks.map((l) => link(l)).join(' ')}</p>
      <p class="note">In 1977 a gold record left Earth carrying greetings in 55 languages. One is plenty here.</p>
    </div>
  </section>
</main>

<footer class="page end" id="end" aria-label="Footer">
  <p class="closing"><span>The sky turns.</span> <span>One star stays put.</span></p>
  <p class="meaning">In Sanskrit, that star is called dhruv.</p>
  <p class="links">${profileLinks.map((l) => link(l)).join(' ')}<a class="link" href="#top">Back to orbit</a></p>
</footer>

<button type="button" class="next" aria-label="Next page"><span></span></button>`
