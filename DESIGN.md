# Design: Watchdog

In software, a watchdog is the small process that notices when a system has stopped and starts
it again. Here it is a robot dog guarding a server hall at night. The site opens as a short film
about one incident, then scrolls down through the building it happened in.

## The film (13.6 s, skippable, replayable)

| Shot | Subtitle |
| --- | --- |
| It patrols the aisle at 3:07 am | Everything is running. |
| A server shorts out | Then a server dies. |
| The lights go out row by row, red beacons start, it wakes and runs | The watchdog hears it first. |
| It slides to a stop and presses restart | It turns it off and on again. |
| Power returns rack by rack and spells the name | Nobody had to wake up. |

Then it becomes real: the racks are a live leader-election model (`src/cluster.ts`). Click one to
crash it, the rest vote, and the dog runs over to restart it.

## The page

One continuous scroll, top to bottom: hero, About, six projects, Experience, Contact, end
credits. The 3D scene is a cutaway building and scrolling is descending through it. Each project
has its own floor and its own colour of light, and its panel runs a small model of the project
(`src/programs.ts`). The dog follows, and shines its lamp at whatever is being pointed at.

## Tokens

| Name | Hex | Use |
| --- | --- | --- |
| night | `#070b12` | The unlit building. The canvas and the page are the same colour |
| ice | `#e4f0ff` | Lit status lights, text |
| haze | `#a3b7d0` | Quieter text |
| azure | `#7cc0ff` | Healthy and running: links, focus, anything you can touch |
| ember | `#ff5a36` | Something is broken. Only ever used for that |

Project lights are in `hues` in `src/programs.ts`.

**Type:** Sofia Sans Extra Condensed for headings (rack labels, film credits), Sofia Sans for
reading. Sentence case. No small capital labels, no monospace.

## Rules

1. Words never depend on scroll position. Only the hero's words wait, and only for the film;
   scrolling, Escape or "Skip the scene" ends it at once.
2. Colour comes from light in the scene, not from painted surfaces. Keep the page dark, not dull.
3. Everything in 3D is something that exists: racks, strip lights, drive modules, one cable. No
   decorative wiring.
4. Red and orange mean a fault.
5. Keep it moving. `src/gl/pace.ts` lowers resolution when frames run late and raises it when
   there is room. `World.compile()` draws every floor behind the loader so none hitches later.

## How it fits together

- Placeholders with `data-` attributes in `src/content/render.ts` say where 3D things stand;
  `World.layout()` reads them. 1 world unit = 100 CSS px, and z = 0 is the page.
- `src/gl/surface.ts` is the lighting rig every material shares.
- `src/gl/film.ts` places everything by time. Distances scale with rack size, so it frames the
  same on any screen.
- `src/gait.ts` works out the legs. `npm test` checks that planted paws do not slide.
- Without WebGL or JavaScript the page is plain and complete. With reduced motion there is no
  film and the dog sits still.

## Earlier versions

In `.tools/backup/`: `old-site-2026-12-05` (first site), `delid-site-2026-12-22` (CPU),
`cloth-site-2026-12-22` (weaving), `moth-site-2026-12-22` (this building with a moth in the lead).
