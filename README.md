# Dhruv Shah, software developer

My portfolio, in two versions. They share every word and every project; the look and the start page are different. One of them will become the site.

| 1. The Builder | 2. The Robot |
| --- | --- |
| ![Pink block letters spell Dhruv Shah while a lime robot arm hangs between the two names](docs/builder-start.jpg) | ![A glossy blue robot with orange eyes stands between the names Dhruv and Shah](docs/robot-start.jpg) |
| A robot arm brings the last letter of the name and then looks after all of them. Knock one over and the arm picks it up and puts it back. | A robot rises between the two names and looks at the cursor. Point at its face, or tap it, and the faceplate lifts to show the electronics behind it. |
| Wine and rose, with lime breaking out | Ultramarine and ice, with orange breaking out |
| Pages are put up in columns | Pages are switched on pixel by pixel |

The object is only on the start page. After that both are plain pages to read, one section at a time.

| | |
| --- | --- |
| ![About, with the tech stack in a dark block](docs/builder-about.jpg) | ![About, with the tech stack and its logos lined up on a light blue screen](docs/robot-about.jpg) |
| ![The taskflow page: text on the left, three small robots working through a queue on the right](docs/builder-project.jpg) | ![The groundtruth page: a map under a lens that shows a bridge is missing](docs/robot-project.jpg) |

Each project has a small drawing that acts out what it does. The jars of LatentZip are filled to scale. The times and memory shown for cfast are made up.

## Light on the processor

- Nothing is drawn while nothing moves, and the scene stops once the next page covers it.
- Each start page is one small scene without shadow maps or effects. The light on the robot is worked out beforehand and comes with the model.
- Without a graphics card, only the parts of the robot that move are drawn again.
- The columns of a page change are plain shapes that move, and its pixels are a picture of 24 by 15 dots that the browser blows up. Scrolling is the browser's own.
- p5.js is only fetched near the projects, and only the drawing in view runs.

## Built with

- [three.js](https://threejs.org) for the two scenes
- [anime.js](https://animejs.com) for the page changes, the headings and the robot arm's work
- [p5.js](https://p5js.org) for the project drawings
- Claude 3D Builds for the robot arm, and [Blender](https://www.blender.org) for the light on the robot
- [Simple Icons](https://simpleicons.org) for the logos in the tech stack
- TypeScript and [Vite](https://vite.dev)

Both can be read without JavaScript, by keyboard and with a screen reader, and they hold still for people who ask for less motion.

## Run it yourself

You need Node.js 22.12 or newer.

```bash
npm install
npm run dev
```

The start page lets you pick a version. They are also at `/builder/` and `/robot/`.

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
| `src/shared/cuts.ts` | The two page changes: columns and pixels |
| `src/drawings/` | The project drawings |
| `src/builder/`, `src/robot/` | The two versions: page, styles and start scene |
| `scripts/` | Makes the scene files `src/builder/scene.bin` (Node.js) and `src/robot/robot.bin` (Python with Blender) |

Every push to `main` builds the site and publishes it to GitHub Pages.
