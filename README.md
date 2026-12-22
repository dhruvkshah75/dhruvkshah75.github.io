# Dhruv Shah, software developer

My portfolio: a space station in orbit, where every module is one of my projects.

**Live at [dhruvkshah75.github.io](https://dhruvkshah75.github.io)**

[![A ring-shaped space station over the Earth, with the name Dhruv Shah in its middle](docs/start.jpg)](https://dhruvkshah75.github.io)

Everything you see is drawn by code in the browser. There are no 3D model files and no image textures: the station, the satellite, the Earth and the Moon are all generated when the page loads.

## A tour

### About

The satellite undocks from the station and comes apart into four sections, one for each part of my tech stack.

![A satellite taken apart into four sections, labelled languages, databases, infrastructure and frameworks](docs/about.jpg)

### Projects

A sheet of paper is pulled across the scene and the station turns into a blueprint. It is still the same live 3D model, and pointing at a piece turns that piece real again.

![The station as a coloured blueprint, its six modules labelled with project names](docs/projects.jpg)

Each project has its own page, where a machine on the module acts out what the project does. The notes explain it step by step.

![The LatentZip page: a picture is broken into bits that fill three tubes, for JPEG, WebP and .lz](docs/project.jpg)

### Experience and the end

| Over the Moon | The last line |
| --- | --- |
| ![Two ships docked to the station above the surface of the Moon](docs/experience.jpg) | ![Hundreds of small satellites forming the words return 0; above the Earth](docs/footer.jpg) |

### On a phone

<img src="docs/phone.jpg" alt="The start, About and taskflow pages on a phone" width="720">

## Built with

- [three.js](https://threejs.org) for the scenes, with custom shaders for the planets and the blueprint
- [anime.js](https://animejs.com) for the moves between pages and the text
- TypeScript and [Vite](https://vite.dev)

The page can also be read without JavaScript, and it respects the reduced motion setting.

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
| `CONTENTS.md`, `src/content.ts` | The words on the site. A test checks that the two agree |
| `src/deck.ts` | Turning pages by scroll, keyboard, touch and links |
| `src/space/main.ts` | The moves between pages |
| `src/space/poses.ts` | Where the camera stands on each page |
| `src/space/draft.ts` | Draws the scene as it really looks, or as a blueprint |
| `src/space/station.ts`, `src/space/satellite.ts` | The models |
| `src/space/gear/` | The machine for each project |

Every push to `main` builds the site and publishes it to GitHub Pages.
