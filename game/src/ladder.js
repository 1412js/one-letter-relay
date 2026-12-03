// Pure word-ladder rules. Nothing here touches the DOM, the clock or any shared state: the word
// graph is derived from WORD_SET, and randomness is injected as an `rng` returning [0, 1), so the
// same rng sequence always builds the same round. Keep this module free of rendering concerns.

import { WORD_LENGTH } from './config.js';
import { WORDS, WORD_SET } from './words.js';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz';

/** How many random starts makeRound tries before giving up on the requested par window. */
const MAX_START_ATTEMPTS = 64;

/** True when `a` and `b` are the same length and differ in exactly one position. */
export function isOneLetterDifferent(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length) return false;
  let differences = 0;
  for (let index = 0; index < a.length; index += 1) {
    if (a[index] !== b[index]) {
      differences += 1;
      if (differences > 1) return false;
    }
  }
  return differences === 1;
}

/** Membership test that accepts either a Set or an array, and treats a missing list as empty. */
function isUsed(usedWords, word) {
  if (!usedWords) return false;
  return typeof usedWords.has === 'function' ? usedWords.has(word) : usedWords.includes(word);
}

/**
 * Check a guess against the rules for the current word.
 * Returns { ok: true, reason: '' } or { ok: false, reason }, where reason is one of:
 *   'must be 4 letters', 'not a real word', 'already used', 'change exactly one letter'.
 */
export function validateMove(current, guess, usedWords) {
  const word = typeof guess === 'string' ? guess.trim().toLowerCase() : '';
  if (word.length !== WORD_LENGTH) return { ok: false, reason: 'must be 4 letters' };
  if (!WORD_SET.has(word)) return { ok: false, reason: 'not a real word' };
  if (isUsed(usedWords, word)) return { ok: false, reason: 'already used' };
  if (!isOneLetterDifferent(current, word)) return { ok: false, reason: 'change exactly one letter' };
  return { ok: true, reason: '' };
}

/** Yield every member of WORD_SET that differs from `word` in exactly one letter. */
function *neighbours(word) {
  const letters = word.split('');
  for (let index = 0; index < letters.length; index += 1) {
    const original = letters[index];
    for (const letter of ALPHABET) {
      if (letter === original) continue;
      letters[index] = letter;
      const candidate = letters.join('');
      if (WORD_SET.has(candidate)) yield candidate;
    }
    letters[index] = original;
  }
}

/**
 * Breadth-first search from `start`. Returns the parent and distance maps for every reachable word.
 * `stopAt` ends the search as soon as that word is discovered; `maxDepth` keeps the search from
 * expanding past a given number of moves (the words already found at that depth stay recorded).
 */
function explore(start, { stopAt = null, maxDepth = Infinity } = {}) {
  const previous = new Map([[start, null]]);
  const distance = new Map([[start, 0]]);
  const queue = [start];
  let head = 0;

  while (head < queue.length) {
    const word = queue[head];
    head += 1;
    const depth = distance.get(word);
    if (depth >= maxDepth) continue;
    for (const next of neighbours(word)) {
      if (previous.has(next)) continue;
      previous.set(next, word);
      distance.set(next, depth + 1);
      if (next === stopAt) return { previous, distance };
      queue.push(next);
    }
  }
  return { previous, distance };
}

/** Walk the parent chain back from `target` to the start and return it start-to-target. */
function rebuild(previous, target) {
  const path = [];
  let word = target;
  while (word !== null) {
    path.push(word);
    word = previous.get(word);
  }
  path.reverse();
  return path;
}

/**
 * The shortest ladder from `start` to `target`: an array that begins with `start` and ends with
 * `target`, or null when either word is unknown or the two are not connected. Because the path
 * includes both endpoints, the number of moves is path.length - 1.
 */
export function shortestPath(start, target) {
  if (!WORD_SET.has(start) || !WORD_SET.has(target)) return null;
  if (start === target) return [start];
  const { previous, distance } = explore(start, { stopAt: target });
  return distance.has(target) ? rebuild(previous, target) : null;
}

/**
 * Build a random round whose shortest solution takes between `minPar` and `maxPar` moves. A random
 * start word is explored with BFS, then a reachable target at a valid distance is chosen at random.
 * Returns { start, target, par, solution }, where solution runs from start to target and has
 * par + 1 entries, or null if no pair inside the window is found after MAX_START_ATTEMPTS tries.
 */
export function makeRound(rng, minPar, maxPar) {
  if (!(minPar >= 1) || !(maxPar >= minPar)) return null;

  for (let attempt = 0; attempt < MAX_START_ATTEMPTS; attempt += 1) {
    const start = WORDS[Math.floor(rng() * WORDS.length)];
    const { previous, distance } = explore(start, { maxDepth: maxPar });

    const targets = [];
    for (const [word, moves] of distance) {
      if (word !== start && moves >= minPar && moves <= maxPar) targets.push(word);
    }
    if (targets.length === 0) continue;

    const target = targets[Math.floor(rng() * targets.length)];
    return {
      start,
      target,
      par: distance.get(target),
      solution: rebuild(previous, target),
    };
  }
  return null;
}
