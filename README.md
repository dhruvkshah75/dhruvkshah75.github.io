# Dhruv Shah, software developer

My portfolio, in two versions. They share every word and every project; the look and the start page are different. One of them will become the site.

| 1. The Builder | 2. The Curious Mind |
| --- | --- |
| ![Pink block letters spell Dhruv Shah while a lime robot arm hangs between the two names](docs/builder-start.jpg) | ![A head made of thin blue and orange layers stands between the names Dhruv and Shah](docs/mind-start.jpg) |
| A robot arm brings the last letter of the name and then looks after all of them. Knock one over and the arm picks it up and puts it back. | A head made of 73 layers comes together, turns to look at the cursor, and glows orange inside whenever it moves. |
| Wine and rose, with lime breaking out | Ultramarine and ice, with orange breaking out |

The object is only on the start page. After that both are plain pages to read, one section at a time.

| | |
| --- | --- |
| ![About, with the tech stack in a dark block](docs/builder-about.jpg) | ![About, with the tech stack as four plates](docs/mind-about.jpg) |
| ![The taskflow page: text on the left, tasks running through workers on the right](docs/builder-project.jpg) | ![The projects as coloured layers with every name in sight, groundtruth open](docs/mind-project.jpg) |

Each project has a small drawing that acts out what it does. The queue in taskflow really scales and recovers, and the agent in groundtruth really searches for its way.

## Light on the processor

- Nothing is drawn while nothing moves, and the scene stops once the next page covers it.
- Each start page is one small scene with one light. There are no textures, shadow maps or effects.
- Page changes only move plain coloured shapes. Scrolling is the browser's own.
- p5.js is only fetched near the projects, and only the drawing in view runs.

## Built with

- [three.js](https://threejs.org) for the two scenes
- [anime.js](https://animejs.com) for the page changes, the headings and the robot arm's work
- [p5.js](https://p5js.org) for the project drawings
- Claude 3D Builds for the robot arm
- TypeScript and [Vite](https://vite.dev)

Both can be read without JavaScript, by keyboard and with a screen reader, and they hold still for people who ask for less motion.

## Run it yourself

You need Node.js 22.12 or newer.

```bash
npm install
npm run dev
```

The start page lets you pick a version. They are also at `/builder/` and `/mind/`.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts a local server that reloads as you edit |
| `npm run build` | Checks the types and builds the site into `dist` |
| `npm run preview` | Serves the finished build |
| `npm test` | Runs the unit tests |

## Where things are

| Path | What is in it |
| --- | --- |
| `CONTENTS.md`, `src/shared/content.ts` | The words on the site. A test checks that the two agree |
| `src/shared/pages.ts`, `src/shared/pages.css` | How one section opens over the other as you scroll |
| `src/shared/cuts.ts` | The shapes each page change is made of |
| `src/drawings/` | The project drawings |
| `src/builder/`, `src/mind/` | The two versions: page, styles and start scene |
| `scripts/` | Makes the scene files `src/builder/scene.bin` and `src/mind/head.bin` |

Every push to `main` builds the site and publishes it to GitHub Pages.
