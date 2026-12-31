# Dhruv Shah, software developer

My portfolio. A robot stands between the two halves of my name and looks at the cursor. Point at its face, or tap it, and the faceplate lifts to show the electronics behind it.

![A glossy robot stands between the names Dhruv and Shah](docs/start.jpg)

The robot is only on the start page. After that come plain pages to read, one section at a time.

| | |
| --- | --- |
| ![About, with the tech stack and its logos lined up on a dark screen](docs/about.jpg) | ![The groundtruth page: a map under a lens that shows a bridge is missing](docs/project.jpg) |

Each project has a small drawing that acts out what it does. The jars of LatentZip are filled to scale. The times and memory shown for cfast are made up.

## Light on the processor

- Nothing is drawn while nothing moves, and the robot stops once the next page covers it.
- The start page is one small scene without shadow maps or effects. The light on the robot is worked out beforehand and comes with the model.
- Without a graphics card, only the parts of the robot that move are drawn again.
- A page change is nine plain columns that move. Scrolling is the browser's own.
- p5.js is only fetched near the projects, and only the drawing in view runs.

## Built with

- [three.js](https://threejs.org) for the robot
- [anime.js](https://animejs.com) for the page changes and everything that comes into its place
- [p5.js](https://p5js.org) for the project drawings
- [Blender](https://www.blender.org) for the light on the robot
- [Simple Icons](https://simpleicons.org) for the logos in the tech stack
- TypeScript and [Vite](https://vite.dev)

It can be read without JavaScript, by keyboard and with a screen reader, and it holds still for people who ask for less motion.

## Run it yourself

You need Node.js 22.12 or newer.

```bash
npm install
npm run dev
```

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
| `src/robot/page.ts`, `src/robot/style.css` | The pages and how they look. All colours are in one list at the top of `style.css` |
| `src/robot/colours.ts` | Hands those colours to the robot and the drawings |
| `src/robot/schemes.css`, `src/robot/schemes.ts` | Only on this branch: other contrast colours, robots and black pages, and the panel to try them with |
| `src/robot/hero.ts`, `src/robot/robot.ts` | The start page and the robot |
| `src/shared/pages.ts`, `src/shared/pages.css` | How one section opens over the other as you scroll |
| `src/shared/cuts.ts` | The columns that put up the next page |
| `src/drawings/` | The project drawings |
| `scripts/` | Makes the robot, `src/robot/robot.bin` (Python with Blender) |

An earlier version of the site, with a robot arm that puts the letters of the name back up, is on the branch `claude/builder`.

Every push to `main` builds the site and publishes it to GitHub Pages.
