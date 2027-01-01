# Dhruv Shah, software developer

My portfolio. A robot arm slides in on an overhead track, sets a robot down between the two halves of my name, and folds up beside it. The robot then looks at the cursor. Point at its face, or tap it, and the faceplate lifts to show the electronics behind it.

![A violet robot arm hangs from a track under the menu. Below it a glossy green robot stands between the names Dhruv and Shah](docs/start.jpg)

The pages are quiet. The way from one to the next is not: the page itself comes apart, and the next one is put together from it. Each change acts out what the page it leads to is about.

![Twelve moments, each between two pages: the robot's face, the lights of its eye, a sign of slats, a conveyor, a block of pixels, rings of a signal, a magnifying glass, racing lanes, the robot arm with a page, characters under a light, a sorted staircase of columns, and a paper plane](docs/changes.jpg)

| To | The page |
| --- | --- |
| About | One flies into the robot's eye. Its lights divide until they are so fine that they are a page |
| Projects | is a sign made of slats that turn over, one for each project |
| taskflow | is cut into tasks that queue on a conveyor and are done one after the other |
| LatentZip | is compressed into a small block, and unpacked again |
| oxidrop | is sent through the air, in the rings of a wireless signal |
| groundtruth | lies under a magnifying glass that shows what is really there |
| cfast | runs in lanes, each as fast as it can |
| droptray | is brought by the arm, and set down like the robot |
| pageparse | turns into characters under a light |
| Experience | is cut into columns, and a merge sort puts them in order |
| Contact | folds itself into a paper plane and flies away |

| | |
| --- | --- |
| ![About, with the tech stack on a shelf along the bottom](docs/about.jpg) | ![The taskflow page: what there is to know on the left, and on the right a crew of three small robots at work](docs/project.jpg) |

Each project has a small drawing that acts out what it does. The jars of LatentZip are filled to scale. The times and memory shown for cfast are made up.

## Three colours

Every page keeps to the same shares of them, and the robot and the arm wear them too.

| | | |
| --- | --- | --- |
| 60% | Mist `#ece7fc` | The ground, always |
| 30% | Forest `#17492f` | The writing, and one solid panel on each page that holds what matters there |
| 10% | Violet `#9d33ff` | What can be pressed, where one is, and the arm |

## Getting around

A wheel, a trackpad or a key turns one page at a time. To go on scrolling makes it faster, and to scroll back turns it around. On a touch screen the page follows the finger. Links, the back button, deep links and the scrollbar work as on any other page.

It can be read without JavaScript, by keyboard and with a screen reader. For people who ask for less motion it is a plain page that scrolls, and on a machine without a graphics card each page is simply uncovered from below.

## Light on the processor

- Nothing is drawn while nothing moves, and the robot stops once the next page covers it.
- The start page is one small scene without shadow maps or effects. The light on the robot is worked out beforehand and comes with the model.
- Once the arm has folded up, a picture of it takes its place, and it costs nothing any more.
- The pictures of two pages are taken, and the next change is made ready, while one reads. A machine that cannot keep up gets a coarser picture.
- p5.js is only fetched near the projects, and only the drawing in view runs.

## Built with

- [three.js](https://threejs.org) for the robot, the arm and the page changes
- [p5.js](https://p5js.org) for the project drawings
- [anime.js](https://animejs.com) for the timing of it all
- Claude 3D Builds for the model of the arm, and [Blender](https://www.blender.org) for the light on both
- [Hubot Sans](https://github.com/github/hubot-sans), GitHub's typeface for robots, and [Simple Icons](https://simpleicons.org) for the logos in the tech stack
- TypeScript and [Vite](https://vite.dev)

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
| `src/robot/colours.ts` | Hands those colours to the robot, the drawings and the page changes |
| `src/robot/hero.ts` | The start page: who comes when, where everything is, and the flight into the eye |
| `src/robot/robot.ts`, `src/robot/arm.ts` | The robot and the arm, joint by joint |
| `src/robot/shade.ts` | How paint, metal and glass look |
| `src/shared/pages.ts`, `src/shared/pages.css` | How scrolling turns into page changes |
| `src/shared/gesture.ts` | Tells one swipe from the next |
| `src/changes/index.ts` | The list of page changes: which there are, and how long each takes |
| `src/changes/picture.ts` | Takes the picture of a page, word by word from where the browser put it |
| `src/changes/stage.ts`, `props.ts`, `shine.ts` | The stage they all play on, and what several of them need |
| `src/drawings/` | The project drawings |
| `scripts/` | Makes the robot and the arm, `src/robot/robot.bin` and `arm.bin` (Python with Blender) |

To make a page change of your own, write a file like `src/changes/race.ts`, which is the shortest, add it to `index.ts`, and name it in `src/robot/page.ts`. At 0 it has to look just like the first page, and at 1 just like the second.

Earlier versions of the site are on other branches: one with a robot arm that puts the letters of the name back up is on `claude/builder`.

Every push to `main` builds the site and publishes it to GitHub Pages.
