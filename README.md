# Dhruv Shah, software developer

My portfolio. Everything in it is drawn like an engraving, with one ink on white paper, and everything is drawn while you look at it. The start page is only my name. It stands a little out of the paper, and the pointer is the sun that moves its shadow. Scroll once, and the page opens between the two halves of the name. A whole city lies behind it.

![The start page opens between the names Dhruv and Shah. The tallest tower of an engraved city stands in the gap](docs/opening.jpg)

Each scroll turns one page, and the way there runs by itself until it has arrived:

- **About**: one tower of the city comes apart into four storeys, one for each part of the tech stack.
- **Projects**: seven drawings on one page. Point at one and it starts to move, click and it grows until it fills its own page.
- **Experience**: two towers that are still being built.
- **Contact**: an empty plot, with a different idea for it every few seconds. The footer lies below. One scroll glides down to it, and the city and its bridge rise out of the water there.

| | |
| --- | --- |
| ![The page with all projects: seven small engravings, each in its own colour](docs/projects.jpg) | ![The footer: a suspension bridge in front of the skyline](docs/footer.jpg) |

## What the projects show

| Project | Drawing |
| --- | --- |
| taskflow | Numbered tasks wait in a queue and go to the next free worker. Long queues start more workers. One worker breaks down, and its task goes back to the front |
| LatentZip | A neural network makes a photo smaller, layer by layer, until one small block is left, and then builds the same photo again. What the layers show is worked out with real convolutions |
| oxidrop | Files leave a laptop, fly through the air as paper planes and arrive on a phone |
| groundtruth | A drone flies over a flat map, and the real land rises behind it. The bridge on the map is not there, so the way is drawn again |
| cfast | A terminal in which the tests pass one after the other. The times and the memory are made up |
| droptray | A desktop where files are thrown into a small tray, and dragged out of it into another app |
| pageparse | A press that turns a crooked scan into a tidy page, and the page into a file |

Between two drawings nothing fades. The lines of the first one leave their places and build the second one.

## Light on the processor

- Nothing is drawn while nothing moves, and a page that nobody touches rests after a minute.
- There are no pictures or models to download. The drawings are made in the browser in small steps, so the page answers meanwhile. The line under my name grows until they are ready.
- When it loads, it measures how fast the graphics card is. A slow one draws fewer dots while the page changes, and all of them once it has arrived.
- Without a graphics card, every page gets one still drawing. Without WebGL, only the words are shown.

It can be read without JavaScript, by keyboard and with a screen reader. It holds still for people who ask for less motion, and a button pauses what moves.

## Built with

- [three.js](https://threejs.org) for the drawings, with custom shaders for the hatching, the outlines and the water
- [anime.js](https://animejs.com) for the way from one page to the next
- [Hepta Slab](https://github.com/mjlagattuta/Hepta-Slab) and [Overpass](https://overpassfont.org) for the type
- [Simple Icons](https://simpleicons.org) for the logos in the tech stack
- TypeScript and [Vite](https://vite.dev)

## Run it yourself

You need Node.js 22.18 or newer.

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

On a machine without a graphics card, add `?full` to the address to see all of the motion anyway.

## Where things are

| Path | What is in it |
| --- | --- |
| `CONTENTS.md`, `src/shared/content.ts` | The words on the site. A test checks that the two agree |
| `src/shared/inks.ts` | The colour of every page |
| `src/site/page.ts`, `src/site/style.css` | The pages and how they look |
| `src/site/deck.ts` | Turns the pages: wheel, touch, keys, links and the back button |
| `src/site/show.ts` | Which drawing belongs to which page, and the four ways to get from one to the next |
| `src/site/gate.ts`, `src/site/morph.ts` | The doors with my name on them, and the lines that build the next drawing |
| `src/things/` | The project drawings |
| `src/city/` | The city, its bridge, and the three places in it that belong to a page |
| `src/ink/` | The pen: everything is built from faces and lines in `kit.ts`, and inked by the shaders in `ink.ts` |
| `scripts/letters.py` | Makes the outlines of the letters for the doors (Python with fonttools) |

Every push to `main` builds the site and publishes it to GitHub Pages.
