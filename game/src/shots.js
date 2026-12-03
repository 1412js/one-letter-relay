// The fixed scenes behind ?shot=start|play|end. This module owns only the URL parsing and the
// state those scenes need; main.js mounts the screens and flags window.__shotReady. Keeping the
// staged numbers here leaves main.js to run the real game.
import { TOTAL_ROUNDS } from './config.js';
import { shortestPath } from './ladder.js';
import { readSeed } from './random.js';

/** Round-by-round results for the finished-game screenshot; scores follow config.js exactly. */
const END_RESULTS = [
  { roundNumber: 1, start: 'alms', target: 'rams', par: 3, moves: 3, hints: 0, elapsedMs: 12000, timeBonus: 36, score: 136 },
  { roundNumber: 2, start: 'with', target: 'side', par: 4, moves: 5, hints: 0, elapsedMs: 22000, timeBonus: 16, score: 101 },
  { roundNumber: 3, start: 'jail', target: 'helm', par: 4, moves: 4, hints: 1, elapsedMs: 18000, timeBonus: 24, score: 99 },
  { roundNumber: 4, start: 'feat', target: 'loam', par: 5, moves: 5, hints: 0, elapsedMs: 30000, timeBonus: 0, score: 100 },
  { roundNumber: 5, start: 'rust', target: 'lack', par: 5, moves: 6, hints: 2, elapsedMs: 44000, timeBonus: 0, score: 35 },
  { roundNumber: 6, start: 'dale', target: 'mock', par: 6, moves: 6, hints: 1, elapsedMs: 52000, timeBonus: 0, score: 75 },
];

/** The staged play scene: two moves into COLD → WARM, mid-way through typing the next word. */
const PLAY_SCENE = {
  start: 'cold',
  target: 'warm',
  chain: ['cold', 'cord', 'word'],
  input: 'war',
  elapsedMs: 8400,
  score: 145,
  message: 'Two moves in — keep the relay going.',
};

/** 'start', 'play', 'end' from ?shot=, or null for a normal game. */
export function parseShot(search = typeof window === 'undefined' ? '' : window.location.search) {
  const mode = new URLSearchParams(search).get('shot');
  return mode === 'start' || mode === 'play' || mode === 'end' ? mode : null;
}

/** Both screenshot parameters at once: the scene name (or null) and the seed to record. */
export function readShotRequest(search = typeof window === 'undefined' ? '' : window.location.search) {
  return { mode: parseShot(search), seed: readSeed(search) };
}

/**
 * Fill `state` with the named screenshot scene. The seed is recorded but the scene itself is
 * fixed, so the same frame appears for every shot run.
 */
export function setupShotScene(state, mode, seed) {
  state.seed = seed;
  state.totalRounds = TOTAL_ROUNDS;
  state.history = [];
  state.lastResult = null;
  state.shaking = false;
  state.hintWord = null;

  if (mode === 'play') {
    const solution = shortestPath(PLAY_SCENE.start, PLAY_SCENE.target);
    state.screen = 'play';
    state.roundIndex = 0;
    state.round = {
      start: PLAY_SCENE.start,
      target: PLAY_SCENE.target,
      par: solution ? solution.length - 1 : 4,
      solution,
    };
    state.chain = PLAY_SCENE.chain.slice();
    state.used = new Set(state.chain);
    state.input = PLAY_SCENE.input;
    state.moves = state.chain.length - 1;
    state.hints = 0;
    state.elapsedMs = PLAY_SCENE.elapsedMs;
    state.roundStart = 0;
    state.score = PLAY_SCENE.score;
    state.message = PLAY_SCENE.message;
    state.messageTone = 'info';
    return state;
  }

  if (mode === 'end') {
    state.screen = 'game_over';
    state.roundIndex = TOTAL_ROUNDS - 1;
    state.history = END_RESULTS.map((result) => ({ ...result }));
    state.score = END_RESULTS.reduce((sum, result) => sum + result.score, 0);
    state.round = {
      start: END_RESULTS[TOTAL_ROUNDS - 1].start,
      target: END_RESULTS[TOTAL_ROUNDS - 1].target,
      par: END_RESULTS[TOTAL_ROUNDS - 1].par,
      solution: null,
    };
    state.chain = [state.round.start];
    state.used = new Set(state.chain);
    state.input = '';
    state.moves = 0;
    state.hints = 0;
    state.elapsedMs = 0;
    state.lastResult = state.history[state.history.length - 1];
    state.message = '';
    state.messageTone = 'info';
    return state;
  }

  state.screen = 'title';
  return state;
}
