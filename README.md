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

## Built with

- [Vite](https://vite.dev) for the dev server and build
- [three.js](https://threejs.org) for the scene: the keyboard is built in
  code, with sculpted keycaps, legends painted to a canvas texture and keys
  that travel on springs
- [anime.js](https://animejs.com) for the text decode, entrances and the
  keycap wave
- [Recursive](https://www.recursive.design), one variable font whose `MONO`
  axis moves type between code and prose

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

To change a project, a job or the tech stack, edit `src/content.js`; the
page is built from it.

## Accessibility

- With *reduce motion* turned on in your system settings, text appears
  straight away and the camera cuts instead of gliding.
- Every hotkey is also a normal link or button, so the site works with a
  mouse, a keyboard or a screen reader.
- If WebGL isn't available, the 3D scene is skipped and the rest of the
  site still works.
