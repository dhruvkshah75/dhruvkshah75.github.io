// Everything the site says about Dhruv. The wording comes from CONTENTS.md and content.test.ts
// checks that it stays that way; headings and labels are in space/page.ts.

export const person = {
  name: 'Dhruv Shah',
  role: 'Software Developer',
  tagline: 'A curious mind. A path of my own.',
  lead: 'I build systems, tools, and things I’m curious about.',
  description:
    'Dhruv Shah is a computer science student at BITS Pilani, Goa, building distributed systems, backend architecture and developer tools.',
}

export const profiles = {
  email: { label: 'Email me', href: 'mailto:dhruvkshah75@gmail.com' },
  github: { label: 'GitHub', href: 'https://github.com/dhruvkshah75' },
  linkedin: { label: 'LinkedIn', href: 'https://www.linkedin.com/in/dhruv-shah-31a136207/' },
}

export const about = {
  lead: 'I like to understand how things work, then build something better.',
  body: [
    'I’m a computer science student at BITS Pilani, Goa, with a focus on distributed systems and backend architecture. I’m drawn to the details behind the scenes: the systems that make everything else work.',
    'My projects explore background task processing, developer tools, and multiplayer networking—one idea at a time.',
  ],
  stack: [
    { label: 'Languages', items: ['C', 'C++', 'Go', 'Python', 'Rust', 'TypeScript'] },
    { label: 'Databases', items: ['PostgreSQL', 'Redis', 'MySQL'] },
    { label: 'Infrastructure', items: ['Docker', 'Kubernetes'] },
    { label: 'Frameworks', items: ['FastAPI', 'Django', 'Next.js', 'PyTorch'] },
  ],
  /** What should stand out in the text above. */
  key: ['computer science student', 'BITS Pilani, Goa', 'distributed systems', 'backend architecture', 'background task processing', 'developer tools', 'multiplayer networking'],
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
      { label: 'Live demo', href: 'https://dhruvkshah75.github.io/LatentZip/demo/' },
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
    slug: 'gamesync',
    name: 'gamesync',
    summary: 'A Go multiplayer server in development for real-time state synchronisation.',
    points: [
      { title: 'Current build', text: 'The health endpoint is runnable. The game simulation, clients, and gateway are planned.' },
      { title: 'Planned architecture', text: 'Players send inputs to an authoritative server that resolves positions, hits, and scores.' },
    ],
    built: ['Go', 'Sockets'],
    topics: ['websockets', '2d-game', 'concurrency'],
    links: [{ label: 'Source code', href: 'https://github.com/dhruvkshah75/gamesync' }],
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
]

export const experience = {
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

export const contactLead = 'An idea, an interesting problem, or a simple hello. I’d love to hear from you.'
