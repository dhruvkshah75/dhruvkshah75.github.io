# Dhruv Shah, software developer

> Dhruv Shah is a computer science student at BITS Pilani, Goa, building distributed systems, backend architecture and developer tools.

## Navigation

- Dhruv Shah
- About
- Projects
- Experience
- Contact
- Skip to content

## Intro

# Dhruv Shah

**Software Developer**

- On the robot’s page: I work on what runs behind the screen.
- On the builder’s page: If it falls over, it gets back up.

I build systems, tools, and things I’m curious about.

## About

### Curiosity is where it starts.

I like to understand how things work, then build something better.

I’m a computer science student at **BITS Pilani, Goa**, with a focus on distributed systems and backend architecture. I’m drawn to the details behind the scenes: the systems that make everything else work.

My projects explore background task processing and developer tools, one idea at a time.

### Tech stack

- **Languages:** C, C++, Go, Python, Rust, TypeScript
- **Databases:** PostgreSQL, Redis, MySQL
- **Infrastructure:** Docker, Kubernetes
- **Frameworks:** FastAPI, Django, Next.js, PyTorch

## Projects

### Things I’ve built.

A selection of systems, tools, and experiments.

---

#### 1. taskflow

Distributed background task processing, built for scalable asynchronous workloads.

- **Dynamic execution:** Runs uploaded Python scripts on demand without container rebuilds or redeployments.
- **Event-driven autoscaling:** Scales workers based on live queue depth with graceful shutdowns for active jobs.
- **Fault-tolerant HA:** Guarantees at-least-once delivery via leader election, crash recovery, and strict state consistency.

**Built with:** Python, Docker, Kubernetes, FastAPI
**Topics:** systems, distributed-systems, job-scheduler, task queue

- Source code: https://github.com/dhruvkshah75/TaskFlow
- Live site: https://taskflow-io.vercel.app

---

#### 2. LatentZip

A neural image codec written from scratch in PyTorch and C++.

- **About half the size of JPEG:** Files are 53% smaller than JPEG and 28% smaller than WebP at the same PSNR, measured on the 24 Kodak photos.
- **Learned prediction:** A network turns a photo into mostly zeros, a hyperprior sends a short hint that predicts every value, and a C++ range coder packs the result into an .lz file.
- **Same picture on every machine:** All 96 test files written on an AMD server decode on an Intel laptop to within one brightness level per pixel.

**Built with:** PyTorch, C++, Python
**Topics:** deep learning, image compression, hyperprior, range coding

- Source code: https://github.com/dhruvkshah75/LatentZip
- Live demo: https://latentzip.vercel.app

---

#### 3. oxidrop

A TUI for fast wireless file sync between Linux and mobile devices.

- **Local transfers:** A Linux machine serves files over Wi-Fi or a mobile hotspot. The transfer stays on the local network.
- **Mobile access:** A WebDAV client on a phone or tablet connects directly to the server.

**Built with:** Rust, WebDAV
**Topics:** tools, file sharing, file server, self-hosted

- Source code: https://github.com/dhruvkshah75/oxidrop

---

#### 4. groundtruth

An AI agent that checks beliefs against reality, detects conflicts, and reasons across perspectives.

- **Conflicting evidence:** When a simulated sensor disagrees with the stored map, the agent records a belief revision.
- **Inspectable reasoning:** The belief graph, evidence, and execution trace make the decision visible to the reader.

**Built with:** Python, SQLite, NetworkX
**Topics:** AI, ai-agents, knowledge-graph, belief-revision

- Source code: https://github.com/dhruvkshah75/groundtruth

---

#### 5. cfast

Import Codeforces samples, compile C++ solutions, and check outputs, time, and memory.

- **Sample import:** Competitive Companion sends the problem’s samples and resource limits to a local listener.
- **Test runs:** One command compiles the solution and reports each verdict, execution time, and peak memory usage.

**Built with:** Python, CLI
**Topics:** cli, test-runner, competitive-companion

- Source code: https://github.com/dhruvkshah75/cfast
- Live site: https://cfast.vercel.app

---

#### 6. droptray

A small tray for your files on the GNOME desktop: drop them now, drag them into any app later.

- **There when you drag:** Start dragging a file and the tray opens next to the pointer. It stays on top while you switch apps.
- **Screenshots become files:** Paste a screenshot into the tray and it turns into a real file you can drag anywhere.
- **Quiet when idle:** No polling and no repeating timers. In a 60-second idle test, GNOME Shell used no more CPU with it than without it.

**Built with:** JavaScript, GTK, GNOME Shell
**Topics:** linux, wayland, gnome-shell-extension, drop-zone

- Source code: https://github.com/dhruvkshah75/droptray

---

#### 7. pageparse

A terminal app that turns PDFs and images into Markdown and JSON with local models.

- **Reads real pages:** Text, scans and tables are parsed by NVIDIA Nemotron on your own GPU. It passed its checks on a laptop with 4 GB of video memory.
- **Check, then save:** The extracted text appears beside the settings, so you can review it before you copy or export it.
- **Chat next door:** A second workspace talks to local Ollama models in the same terminal window.

**Built with:** Go, Python, vLLM, Ollama
**Topics:** tui, local-models, page-parsing, open-source

- Source code: https://github.com/dhruvkshah75/pageparse

## Experience

### Learning by doing.

A little of where I’ve been, and what I’ve been learning along the way.

**Work — Undergraduate Research Intern**
GenQuery Technologies Pvt. Ltd.
Working on a parameterized Text-to-SQL benchmark to evaluate how language models translate natural-language questions into SQL across levels of complexity.

**Education — BITS Pilani, Goa**
Computer science & systems
Studying operating systems, algorithms, database systems, distributed systems, and backend architecture.

## Contact

### Have something in mind?

An idea, an interesting problem, or a simple hello. I’d love to hear from you.

- Email me: dhruvkshah75@gmail.com
- GitHub: https://github.com/dhruvkshah75
- LinkedIn: https://www.linkedin.com/in/dhruv-shah-31a136207/
