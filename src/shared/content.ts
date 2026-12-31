// Everything the site says about Dhruv. The wording comes from CONTENTS.md and content.test.ts
// checks that it stays that way; labels and layout are in each site's page.ts.

export const person = {
  name: 'Dhruv Shah',
  role: 'Software Developer',
  lead: 'I build systems, tools, and things I’m curious about.',
  description:
    'Dhruv Shah is a computer science student at BITS Pilani, Goa, building distributed systems, backend architecture and developer tools.',
}

/** The line under the name. Each version has its own, which goes with what stands there. */
export const slogans = {
  builder: 'If it falls over, it gets back up.',
  robot: 'I work on what runs behind the screen.',
}

export const profiles = {
  email: { label: 'Email me', href: 'mailto:dhruvkshah75@gmail.com' },
  github: { label: 'GitHub', href: 'https://github.com/dhruvkshah75' },
  linkedin: { label: 'LinkedIn', href: 'https://www.linkedin.com/in/dhruv-shah-31a136207/' },
}

export const about = {
  title: 'Curiosity is where it starts.',
  lead: 'I like to understand how things work, then build something better.',
  body: [
    'I’m a computer science student at BITS Pilani, Goa, with a focus on distributed systems and backend architecture. I’m drawn to the details behind the scenes: the systems that make everything else work.',
    'My projects explore background task processing and developer tools, one idea at a time.',
  ],
  stack: [
    { label: 'Languages', items: ['C', 'C++', 'Go', 'Python', 'Rust', 'TypeScript'] },
    { label: 'Databases', items: ['PostgreSQL', 'Redis', 'MySQL'] },
    { label: 'Infrastructure', items: ['Docker', 'Kubernetes'] },
    { label: 'Frameworks', items: ['FastAPI', 'Django', 'Next.js', 'PyTorch'] },
  ],
  /** What should stand out in the text above. */
  key: ['computer science student', 'BITS Pilani, Goa', 'distributed systems', 'backend architecture', 'background task processing', 'developer tools'],
}

export interface Project {
  slug: string
  name: string
  summary: string
  points: { title: string; text: string }[]
  built: string[]
  topics: string[]
  links: { label: string; href: string }[]
}

export const projectsTitle = 'Things I’ve built.'
export const projectsLead = 'A selection of systems, tools, and experiments.'

export const projects: Project[] = [
  {
    slug: 'taskflow',
    name: 'taskflow',
    summary: 'Distributed background task processing, built for scalable asynchronous workloads.',
    points: [
      { title: 'Dynamic execution', text: 'Runs uploaded Python scripts on demand without container rebuilds or redeployments.' },
      { title: 'Event-driven autoscaling', text: 'Scales workers based on live queue depth with graceful shutdowns for active jobs.' },
      { title: 'Fault-tolerant HA', text: 'Guarantees at-least-once delivery via leader election, crash recovery, and strict state consistency.' },
    ],
    built: ['Python', 'Docker', 'Kubernetes', 'FastAPI'],
    topics: ['systems', 'distributed-systems', 'job-scheduler', 'task queue'],
    links: [
      { label: 'Source code', href: 'https://github.com/dhruvkshah75/TaskFlow' },
      { label: 'Live site', href: 'https://taskflow-io.vercel.app' },
    ],
  },
  {
    slug: 'latentzip',
    name: 'LatentZip',
    summary: 'A neural image codec written from scratch in PyTorch and C++.',
    points: [
      { title: 'About half the size of JPEG', text: 'Files are 53% smaller than JPEG and 28% smaller than WebP at the same PSNR, measured on the 24 Kodak photos.' },
      { title: 'Learned prediction', text: 'A network turns a photo into mostly zeros, a hyperprior sends a short hint that predicts every value, and a C++ range coder packs the result into an .lz file.' },
      { title: 'Same picture on every machine', text: 'All 96 test files written on an AMD server decode on an Intel laptop to within one brightness level per pixel.' },
    ],
    built: ['PyTorch', 'C++', 'Python'],
    topics: ['deep learning', 'image compression', 'hyperprior', 'range coding'],
    links: [
      { label: 'Source code', href: 'https://github.com/dhruvkshah75/LatentZip' },
      { label: 'Live demo', href: 'https://latentzip.vercel.app' },
    ],
  },
  {
    slug: 'oxidrop',
    name: 'oxidrop',
    summary: 'A TUI for fast wireless file sync between Linux and mobile devices.',
    points: [
      { title: 'Local transfers', text: 'A Linux machine serves files over Wi-Fi or a mobile hotspot. The transfer stays on the local network.' },
      { title: 'Mobile access', text: 'A WebDAV client on a phone or tablet connects directly to the server.' },
    ],
    built: ['Rust', 'WebDAV'],
    topics: ['tools', 'file sharing', 'file server', 'self-hosted'],
    links: [{ label: 'Source code', href: 'https://github.com/dhruvkshah75/oxidrop' }],
  },
  {
    slug: 'groundtruth',
    name: 'groundtruth',
    summary: 'An AI agent that checks beliefs against reality, detects conflicts, and reasons across perspectives.',
    points: [
      { title: 'Conflicting evidence', text: 'When a simulated sensor disagrees with the stored map, the agent records a belief revision.' },
      { title: 'Inspectable reasoning', text: 'The belief graph, evidence, and execution trace make the decision visible to the reader.' },
    ],
    built: ['Python', 'SQLite', 'NetworkX'],
    topics: ['AI', 'ai-agents', 'knowledge-graph', 'belief-revision'],
    links: [{ label: 'Source code', href: 'https://github.com/dhruvkshah75/groundtruth' }],
  },
  {
    slug: 'cfast',
    name: 'cfast',
    summary: 'Import Codeforces samples, compile C++ solutions, and check outputs, time, and memory.',
    points: [
      { title: 'Sample import', text: 'Competitive Companion sends the problem’s samples and resource limits to a local listener.' },
      { title: 'Test runs', text: 'One command compiles the solution and reports each verdict, execution time, and peak memory usage.' },
    ],
    built: ['Python', 'CLI'],
    topics: ['cli', 'test-runner', 'competitive-companion'],
    links: [
      { label: 'Source code', href: 'https://github.com/dhruvkshah75/cfast' },
      { label: 'Live site', href: 'https://cfast.vercel.app' },
    ],
  },
  {
    slug: 'droptray',
    name: 'droptray',
    summary: 'A small tray for your files on the GNOME desktop: drop them now, drag them into any app later.',
    points: [
      { title: 'There when you drag', text: 'Start dragging a file and the tray opens next to the pointer. It stays on top while you switch apps.' },
      { title: 'Screenshots become files', text: 'Paste a screenshot into the tray and it turns into a real file you can drag anywhere.' },
      { title: 'Quiet when idle', text: 'No polling and no repeating timers. In a 60-second idle test, GNOME Shell used no more CPU with it than without it.' },
    ],
    built: ['JavaScript', 'GTK', 'GNOME Shell'],
    topics: ['linux', 'wayland', 'gnome-shell-extension', 'drop-zone'],
    links: [{ label: 'Source code', href: 'https://github.com/dhruvkshah75/droptray' }],
  },
  {
    slug: 'pageparse',
    name: 'pageparse',
    summary: 'A terminal app that turns PDFs and images into Markdown and JSON with local models.',
    points: [
      { title: 'Reads real pages', text: 'Text, scans and tables are parsed by NVIDIA Nemotron on your own GPU. It passed its checks on a laptop with 4 GB of video memory.' },
      { title: 'Check, then save', text: 'The extracted text appears beside the settings, so you can review it before you copy or export it.' },
      { title: 'Chat next door', text: 'A second workspace talks to local Ollama models in the same terminal window.' },
    ],
    built: ['Go', 'Python', 'vLLM', 'Ollama'],
    topics: ['tui', 'local-models', 'page-parsing', 'open-source'],
    links: [{ label: 'Source code', href: 'https://github.com/dhruvkshah75/pageparse' }],
  },
]

export const experience = {
  title: 'Learning by doing.',
  lead: 'A little of where I’ve been, and what I’ve been learning along the way.',
  work: {
    kind: 'Work',
    title: 'Undergraduate Research Intern',
    place: 'GenQuery Technologies Pvt. Ltd.',
    text: 'Working on a parameterized Text-to-SQL benchmark to evaluate how language models translate natural-language questions into SQL across levels of complexity.',
  },
  education: {
    kind: 'Education',
    title: 'BITS Pilani, Goa',
    place: 'Computer science & systems',
    text: 'Studying operating systems, algorithms, database systems, distributed systems, and backend architecture.',
  },
}

export const contactTitle = 'Have something in mind?'
export const contactLead = 'An idea, an interesting problem, or a simple hello. I’d love to hear from you.'
