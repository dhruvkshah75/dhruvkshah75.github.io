// Everything the site says.
export const person = {
  first: "Dhruv",
  last: "Shah",
  role: "Software Developer",
  lede: "A curious mind. A path of my own.",
  sub: "I build systems, tools, and things I’m curious about.",
  email: "dhruvkshah75@gmail.com",
  github: "https://github.com/dhruvkshah75",
  linkedin: "https://www.linkedin.com/in/dhruv-shah-31a136207/",
};

export const about = {
  title: "Curiosity is where it starts.",
  big: "I like to understand how things work, then build something better.",
  body: [
    "I’m a computer science student at <strong>BITS Pilani, Goa</strong>, with a focus on distributed systems and backend architecture. I’m drawn to the details behind the scenes: the systems that make everything else work.",
    "My projects explore background task processing, developer tools, and multiplayer networking—one idea at a time.",
  ],
  stack: [
    ["Languages", ["C", "C++", "Go", "Python", "Rust", "TypeScript"]],
    ["Databases", ["PostgreSQL", "Redis", "MySQL"]],
    ["Infrastructure", ["Docker", "Kubernetes"]],
    ["Frameworks", ["FastAPI", "Django", "Next.js"]],
  ],
};

export const work = {
  title: "Things I’ve built.",
  sub: "A selection of systems, tools, and experiments.",
};

export const projects = [
  {
    id: "taskflow",
    lede: "Distributed background task processing, built for scalable asynchronous workloads.",
    features: [
      ["Dynamic execution", "Runs uploaded Python scripts on demand without container rebuilds or redeployments."],
      ["Event-driven autoscaling", "Scales workers based on live queue depth with graceful shutdowns for active jobs."],
      ["Fault-tolerant HA", "Guarantees at-least-once delivery via leader election, crash recovery, and strict state consistency."],
    ],
    stack: ["Python", "Docker", "Kubernetes", "FastAPI"],
    tags: ["systems", "distributed-systems", "job-scheduler", "task queue"],
    repo: "https://github.com/dhruvkshah75/TaskFlow",
    site: "https://taskflow-io.vercel.app",
  },
  {
    id: "oxidrop",
    lede: "A TUI for fast wireless file sync between Linux and mobile devices.",
    features: [
      ["Local transfers", "A Linux machine serves files over Wi-Fi or a mobile hotspot. The transfer stays on the local network."],
      ["Mobile access", "A WebDAV client on a phone or tablet connects directly to the server."],
    ],
    stack: ["Rust", "WebDAV"],
    tags: ["tools", "file sharing", "file server", "self-hosted"],
    repo: "https://github.com/dhruvkshah75/oxidrop",
  },
  {
    id: "gamesync",
    lede: "A Go multiplayer server in development for real-time state synchronisation.",
    features: [
      ["Current build", "The health endpoint is runnable. The game simulation, clients, and gateway are planned."],
      ["Planned architecture", "Players send inputs to an authoritative server that resolves positions, hits, and scores."],
    ],
    stack: ["Go", "Sockets"],
    tags: ["websockets", "2d-game", "concurrency"],
    repo: "https://github.com/dhruvkshah75/gamesync",
  },
  {
    id: "groundtruth",
    lede: "An AI agent that checks beliefs against reality, detects conflicts, and reasons across perspectives.",
    features: [
      ["Conflicting evidence", "When a simulated sensor disagrees with the stored map, the agent records a belief revision."],
      ["Inspectable reasoning", "The belief graph, evidence, and execution trace make the decision visible to the reader."],
    ],
    stack: ["Python", "SQLite", "NetworkX"],
    tags: ["AI", "ai-agents", "knowledge-graph", "belief-revision"],
    repo: "https://github.com/dhruvkshah75/groundtruth",
  },
  {
    id: "cfast",
    lede: "Import Codeforces samples, compile C++ solutions, and check outputs, time, and memory.",
    features: [
      ["Sample import", "Competitive Companion sends the problem’s samples and resource limits to a local listener."],
      ["Test runs", "One command compiles the solution and reports each verdict, execution time, and peak memory usage."],
    ],
    stack: ["Python", "CLI"],
    tags: ["cli", "test-runner", "competitive-companion"],
    repo: "https://github.com/dhruvkshah75/cfast",
    site: "https://cfast.vercel.app",
  },
];

export const experience = {
  title: "Learning by doing.",
  sub: "A little of where I’ve been, and what I’ve been learning along the way.",
  items: [
    {
      kind: "Work",
      title: "Undergraduate Research Intern",
      org: "GenQuery Technologies Pvt. Ltd.",
      desc: "Working on a parameterized Text-to-SQL benchmark to evaluate how language models translate natural-language questions into SQL across levels of complexity.",
    },
    {
      kind: "Education",
      title: "BITS Pilani, Goa",
      org: "Computer science &amp; systems",
      desc: "Studying operating systems, algorithms, database systems, distributed systems, and backend architecture.",
    },
  ],
};

export const contact = {
  title: "Have something in mind?",
  sub: "An idea, an interesting problem, or a simple hello. I’d love to hear from you.",
};

export const icons = {
  github: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.7 5.39-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z"/></svg>',
  linkedin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0Z"/></svg>',
  mail: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/><path d="m3.5 6.5 8.5 6.5 8.5-6.5"/></svg>',
  out: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
};
