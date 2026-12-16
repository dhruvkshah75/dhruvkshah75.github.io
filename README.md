# Dhruv Shah — portfolio

My personal site: a mechanical keyboard on a desk under a lamp, rendered in
three.js. You move through the site by scrolling or by typing, and the board
on the desk types along with you.

![The hero: my name above a 3D mechanical keyboard lit by a desk lamp](docs/hero.jpg)

## What it does

- **A keyboard you can type on.** Every key you press on your own keyboard
  goes down on the 3D board, and clicking a key on the board presses it.
  What you type floats on the page, and Backspace deletes it.
- **Hotkeys for navigation.** <kbd>A</kbd> <kbd>P</kbd> <kbd>E</kbd>
  <kbd>C</kbd> jump to About, Projects, Experience and Contact, and
  <kbd>1</kbd>–<kbd>5</kbd> open a project. Typing a project's name opens it
  too.
- **Headings that decode.** Section titles resolve from random hex digits
  into words, and each letter's key is pressed on the board as it lands.
- **Transitions between sections.** The section you are leaving lifts away
  as you scroll. While the camera moves to the next spot, a ripple of
  keypresses runs across the board. Then the next heading decodes and the
  text under it follows. Jumping by hotkey covers the screen with a wave of
  keycaps that spells out where you are going.
- **Pinned projects.** The projects section holds still while you scroll
  through five project cards, each with its features, stack and links.

![A project card for taskflow, floating above the keyboard](docs/work.jpg)

## Three design options

Alongside the current site, [`options/`](options/) holds three other
directions for it. Each is built from the same `src/content.js`, draws its
scene with three.js and runs its motion with anime.js, works on a phone, and
respects *reduce motion*. The page at `/options/` puts them side by side.

| Option | Where | The idea |
| --- | --- | --- |
| **Seek** | `/options/seek/` | Dark, built around one object: a 3.5-inch hard drive. Scrolling turns it; the lid comes off for About, the head seeks a track for each project, the drive comes apart for Experience and the cable plugs in for Contact. |
| **Plot** | `/options/plot/` | Light: a pen plotter on engineering paper. Each page is a sheet that feeds through; the pen letters the heading in single-stroke Hershey type, plots a hidden-line 3D drawing of the project and adds callouts in blue ink. |
| **Mainline** | `/options/mainline/` | Dark: a transit map at night. The main line is git's main branch, each project is a line that branches off and merges back at its station, and scrolling rides the train, HEAD, from stop to stop. |

![Seek: the name set huge behind a 3D hard drive](options/shots/seek.jpg)

![Plot: the name in pen-plotter script beside a hidden-line landscape](options/shots/plot.jpg)

![Mainline: a night transit map with the name as the first station](options/shots/mainline.jpg)

With `npm run dev` running, open <http://localhost:5173/options/>. Once this
is on `main`, the options are deployed with the rest of the site at
<https://dhruvkshah75.github.io/options/>.

## Built with

- [Vite](https://vite.dev) for the dev server and build
- [three.js](https://threejs.org) for the scene: the keyboard is built in
  code, with sculpted keycaps, legends painted to a canvas texture and keys
  that travel on springs
- [anime.js](https://animejs.com) for the text decode, entrances and the
  keycap wave
- [Recursive](https://www.recursive.design), one variable font whose `MONO`
  axis moves type between code and prose
- For the options: [Archivo](https://fonts.google.com/specimen/Archivo)
  (Seek), Computer Modern as [CMU Serif](https://fontsource.org/fonts/cmu-serif)
  and the 1967 [Hershey](https://en.wikipedia.org/wiki/Hershey_fonts)
  single-stroke fonts (Plot), and [Overpass](https://overpassfont.org)
  (Mainline)

## Run it locally

You need Node.js 20.19 or newer (Vite 8 requires it).

```bash
npm install
npm run dev
```

Then open <http://localhost:5173/>.

To build the static site into `dist/` and preview the production build:

```bash
npm run build
npm run preview
```

## Deploying

The site is served by GitHub Pages at <https://dhruvkshah75.github.io>.
[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) builds it and
publishes `dist/` on every push to `main`. You can also run it by hand from
the Actions tab. In the repository's *Settings → Pages*, *Source* must be set
to *GitHub Actions*.

## Where things live

| File | What it holds |
| --- | --- |
| `src/content.js` | Everything the site says: bio, tech stack, projects, experience, links |
| `src/main.js` | Page markup, typing, hotkeys, section transitions and the scroll loop |
| `src/scene.js` | The three.js scene: desk, lamp, camera framing per section |
| `src/keyboard.js` | The keyboard model, keycap legends and key travel |
| `src/core.js` | Scroll model, in-page navigation and small helpers |
| `src/style.css` | All styles |
| `options/index.html` | The page that compares the three options |
| `options/seek/` | Seek: the drive model (`drive.js`), its scene (`scene.js`) and the page (`main.js`) |
| `options/plot/` | Plot: hidden-line drawing (`plotter.js`, `drawings.js`), single-stroke lettering (`hershey.js`) and the page |
| `options/mainline/` | Mainline: the map, its lines and the train (`map.js`) and the page |
| `options/shared/env.js` | Small helpers the options share |
| `scripts/extract-hershey.mjs` | Rebuilds `options/plot/hershey.json` from the Hershey fonts (run `npm install --no-save hersheytext` first) |
| `vite.config.js` | Lists the pages in the build |

To change a project, a job or the tech stack, edit `src/content.js`; the
page is built from it.

## Accessibility

- With *reduce motion* turned on in your system settings, text appears
  straight away and the camera cuts instead of gliding.
- Every hotkey is also a normal link or button, so the site works with a
  mouse, a keyboard or a screen reader.
- If WebGL isn't available, the 3D scene is skipped and the rest of the
  site still works.
