import { about, contactLead, experience, person, projects, projectsLead } from '../content.ts'
import { link, list, nav, profileLinks } from '../markup.ts'

// What each scene does when it is asked to.
const actions: Record<string, string> = {
  taskflow: 'Crash a worker',
  latentzip: 'Compress it again',
  oxidrop: 'Send another file',
  gamesync: 'Ping the server',
  groundtruth: 'Change the world',
  cfast: 'Run the tests',
}

const side = ({ kind, title, place, text }: (typeof experience)['work'], word: string) => `
    <article class="${kind.toLowerCase()}">
      <p class="word" aria-hidden="true">${word}</p>
      <h3>${title}</h3>
      <p class="place">${place}</p>
      <p>${text}</p>
    </article>`

/** One line of the footer: the same words over and over, so they can run without an end. */
const row = (text: string, n: number) => `<p data-repeats="${n}">${`<span>${text}</span>`.repeat(n)}</p>`

export const page = `${nav}
<main>
  <section class="page hero" id="top" data-tone="dark" aria-label="${person.name}, ${person.role}">
    <h1 class="on-wall">${person.name}</h1>
    <p class="on-wall">${person.role}</p>
    <div class="intro">
      <p class="tagline">${person.tagline}</p>
      <p>${person.lead}</p>
    </div>
  </section>

  <section class="page about left" id="about" data-tone="light" aria-labelledby="about-title">
    <div class="copy">
      <h2 id="about-title">I’m in it for the plumbing.</h2>
      <p class="lead">${about.lead}</p>
      ${about.body.map((p) => `<p>${p}</p>`).join('\n      ')}
      <dl class="stack">
        ${about.stack.map((s) => `<div><dt>${s.label}</dt><dd>${list(s.items)}</dd></div>`).join('\n        ')}
      </dl>
    </div>
    <i class="pipe"></i>
  </section>

  <section class="page index" id="projects" data-tone="dark" aria-label="Projects">
    <p class="index-lead">${projectsLead}</p>
    <ul class="columns">
      ${projects.map((p) => `<li style="--n:${p.name.length}"><a href="#${p.slug}"><strong>${p.name}</strong><span>${p.summary}</span></a></li>`).join('\n      ')}
    </ul>
  </section>
${projects
  .map(
    (p, i) => `
  <section class="page project ${i % 2 ? 'right' : 'left'}" id="${p.slug}" data-group="projects" data-tone="${i % 2 ? 'dark' : 'light'}" aria-labelledby="${p.slug}-title">
    <div class="copy">
      <h2 id="${p.slug}-title" style="--n:${p.name.length}">${p.name}</h2>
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
    <i class="pipe"></i>
  </section>`,
  )
  .join('\n')}

  <section class="page experience" id="experience" data-tone="split" aria-labelledby="experience-title">
    <h2 class="hidden" id="experience-title">Work and study</h2>
    ${side(experience.work, 'Work')}
    ${side(experience.education, 'Study')}
    <p class="experience-lead">${experience.lead}</p>
  </section>

  <section class="page contact" id="contact" data-tone="dark" aria-labelledby="contact-title">
    <div class="copy">
      <h2 id="contact-title">Your turn to type.</h2>
      <p class="lead">${contactLead}</p>
    </div>
    <textarea aria-label="Write me a message" maxlength="140" spellcheck="false" autocomplete="off" data-drag></textarea>
    <p class="links"><a class="link send" href="${profileLinks[0].href}">${profileLinks[0].label}</a> ${profileLinks.slice(1).map((l) => link(l)).join(' ')}</p>
  </section>
</main>

<footer class="page end" id="end" data-tone="light" aria-label="Footer">
  <p class="hidden">Your idea, piped through dhruv, comes out as something better.</p>
  <div class="line" aria-hidden="true">
    <div class="in">${['an idea', 'an interesting problem', 'a simple hello'].map((t) => row(t, 9)).join('')}</div>
    <div class="through"><b>dhruv</b></div>
    <div class="out">${row('something better', 5).repeat(3)}</div>
  </div>
  <p class="links">${profileLinks.map((l) => link(l)).join(' ')}<a class="link" href="#top">Back to the top</a></p>
</footer>

<button type="button" class="next" aria-label="Next page"><span></span></button>`
