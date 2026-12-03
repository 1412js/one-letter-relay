// The only source of randomness the game needs. A seed in, a repeatable stream of numbers out:
// the same seed always builds the same six rounds, which is what makes ?seed= and the screenshot
// scenes trustworthy.

/**
 * Mulberry32: a tiny, fast 32-bit generator. Returns a function that yields floats in [0, 1).
 * The caller owns the stream; create a fresh one per game (or per screenshot scene).
 */
export function makeRng(seed) {
  let state = seed >>> 0;
  return function rng() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The seed for this page load: ?seed=N when present and numeric, otherwise a fresh value from the
 * clock. Pass a search string to keep the helper testable outside a browser.
 */
export function readSeed(search = typeof window === 'undefined' ? '' : window.location.search) {
  const raw = new URLSearchParams(search).get('seed');
  const parsed = Number.parseInt(raw ?? '', 10);
  if (Number.isInteger(parsed) && parsed >= 0) return parsed >>> 0;
  return Date.now() >>> 0;
}
