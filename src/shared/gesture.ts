// What a wheel or a trackpad sends goes on long after the fingers have left it: it swells, and then slowly runs out. All of
// that is one gesture. The next one begins after a pause, or when it gets stronger again after it had already died down.

/** So many milliseconds without anything are a pause. */
const PAUSE = 190

export function createGestures() {
  let heard = -Infinity, peak = 0, low = 0
  /** Takes what came at `time` with the strength `much`, and says whether it is the beginning of a gesture. */
  return (time: number, much: number) => {
    const fresh = time - heard > PAUSE || (low < peak * 0.55 && much > low * 2 + 12)
    heard = time
    if (fresh || much >= peak) peak = low = much
    else low = Math.min(low, much)
    return fresh
  }
}
