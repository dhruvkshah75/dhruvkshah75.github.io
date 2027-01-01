/** So many pixels beside the place where a page rests still count as there. */
export const NEAR = 1.5

/**
 * How much of the change to a page is done, 0 to 1, when one has scrolled `gone` pixels into the `run` that it takes.
 * On a display or with a zoom of, say, 125% the browser can only stop at whole dots of the screen. It then comes to rest a
 * fraction of a pixel before or after the page, and that must not look like a change that is still going on.
 */
export const share = (gone: number, run: number) => (gone < NEAR ? 0 : gone > run - NEAR ? 1 : gone / run)
