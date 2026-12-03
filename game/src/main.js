// The game's state machine: TITLE -> PLAY -> ROUND_DONE -> next round or GAME_OVER. This module
// owns the seeded round generation, the word rules in use, the score arithmetic and the stopwatch.
// It never builds DOM itself — render.js returns an element and input.js reports actions.
import {
  HINT_COST,
  MIN_ROUND_SCORE,
  OVER_PAR_PENALTY,
  ROUND_BASE,
  TIME_BONUS_CAP,
  TIME_BONUS_PER_SECOND,
  TOTAL_ROUNDS,
  UNDER_PAR_BONUS,
  WORD_LENGTH,
} from './config.js';
import { makeRound, shortestPath, validateMove } from './ladder.js';
import { WORD_SET } from './words.js';
import { makeRng } from './random.js';
import { renderGameOver, renderPlay, renderRoundDone, renderTitle, updatePlayStats } from './render.js';
import { createInput } from './input.js';
import { readShotRequest, setupShotScene } from './shots.js';

/** Difficulty window per round: par is the shortest ladder, and rises through the game. */
const ROUND_BANDS = [
  [3, 3],
  [3, 4],
  [4, 4],
  [4, 5],
  [5, 5],
  [5, 6],
];

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz';

const root = document.getElementById('root');
const status = document.getElementById('status');
const { mode: shot, seed } = readShotRequest(window.location.search);

const state = {
  screen: 'title',
  seed,
  rng: makeRng(seed),
  totalRounds: TOTAL_ROUNDS,
  roundIndex: 0,
  round: null,
  chain: [],
  used: new Set(),
  input: '',
  moves: 0,
  hints: 0,
  elapsedMs: 0,
  roundStart: 0,
  score: 0,
  history: [],
  lastResult: null,
  message: '',
  messageTone: 'info',
  shaking: false,
  hintWord: null,
};

// ------------------------------------------------------------------ rendering

function view() {
  switch (state.screen) {
    case 'play':
      return renderPlay(state);
    case 'round_done':
      return renderRoundDone(state);
    case 'game_over':
      return renderGameOver(state);
    case 'title':
    default:
      return renderTitle(state);
  }
}

/** Replace the stage with the current screen and keep the relay scrolled to its latest word. */
function mount() {
  root.replaceChildren(view());
  root.dataset.screen = state.screen;
  if (state.screen === 'play') {
    const chain = root.querySelector('[data-chain]');
    if (chain) chain.scrollTop = chain.scrollHeight;
  }
}

function announce(message) {
  if (status) status.textContent = message;
}

// ------------------------------------------------------------------ scores

/** Apply config.js's round formula to one finished round. */
function scoreRound(moves, par, hints, elapsedMs) {
  const seconds = elapsedMs / 1000;
  const parBonus = moves < par ? (par - moves) * UNDER_PAR_BONUS : 0;
  const parPenalty = moves > par ? (moves - par) * OVER_PAR_PENALTY : 0;
  const timeBonus = Math.max(0, Math.round(TIME_BONUS_CAP - seconds * TIME_BONUS_PER_SECOND));
  const hintPenalty = hints * HINT_COST;
  const score = Math.max(MIN_ROUND_SCORE, ROUND_BASE + parBonus - parPenalty + timeBonus - hintPenalty);
  return { base: ROUND_BASE, parBonus, parPenalty, timeBonus, hintPenalty, score };
}

// ------------------------------------------------------------------ round flow

/** Build one round inside the requested par window, retrying if the first draw found nothing. */
function generateRound(index) {
  const band = ROUND_BANDS[Math.min(index, ROUND_BANDS.length - 1)];
  let round = null;
  for (let attempt = 0; attempt < 5 && !round; attempt += 1) {
    round = makeRound(state.rng, band[0], band[1]);
  }
  if (!round) round = makeRound(state.rng, 3, 6);
  if (!round) {
    // A word pair that is known to exist: the game stays playable even if a band draw fails.
    const solution = shortestPath('cold', 'warm');
    round = { start: 'cold', target: 'warm', par: 4, solution };
  }
  return round;
}

function startGame() {
  state.history = [];
  state.score = 0;
  state.lastResult = null;
  state.input = '';
  state.shaking = false;
  beginRound(0);
}

function beginRound(index) {
  const round = generateRound(index);
  state.roundIndex = index;
  state.round = round;
  state.chain = [round.start];
  state.used = new Set([round.start]);
  state.input = '';
  state.moves = 0;
  state.hints = 0;
  state.hintWord = null;
  state.shaking = false;
  state.elapsedMs = 0;
  state.roundStart = performance.now();
  state.message = 'Change one letter to make a new word.';
  state.messageTone = 'info';
  state.screen = 'play';

  announce(`Round ${index + 1} of ${TOTAL_ROUNDS}. ${round.start.toUpperCase()} to ${round.target.toUpperCase()}. Par ${round.par}.`);
  mount();
}

function finishRound() {
  state.elapsedMs = performance.now() - state.roundStart;
  const result = {
    roundNumber: state.roundIndex + 1,
    start: state.round.start,
    target: state.round.target,
    par: state.round.par,
    moves: state.moves,
    hints: state.hints,
    elapsedMs: state.elapsedMs,
    ...scoreRound(state.moves, state.round.par, state.hints, state.elapsedMs),
  };

  state.lastResult = result;
  state.score += result.score;
  state.history.push(result);
  state.screen = 'round_done';
  state.input = '';
  state.message = '';

  announce(`Round ${result.roundNumber} complete. ${result.moves} moves against par ${result.par}. Round score ${result.score}.`);
  mount();
}

/** Leave the round summary for the next round, or end the game after the sixth. */
function advance() {
  if (state.screen !== 'round_done') return;
  if (state.roundIndex + 1 >= TOTAL_ROUNDS) {
    state.screen = 'game_over';
    announce(`Game over. Total score ${state.score}.`);
    mount();
    return;
  }
  beginRound(state.roundIndex + 1);
}

// ------------------------------------------------------------------ play actions

function addLetter(letter) {
  if (state.screen !== 'play' || state.input.length >= WORD_LENGTH) return;
  state.input += letter;
  state.shaking = false;
  state.message = 'Press Enter to play the word.';
  state.messageTone = 'info';
  mount();
}

function deleteLetter() {
  if (state.screen !== 'play' || state.input.length === 0) return;
  state.input = state.input.slice(0, -1);
  state.shaking = false;
  state.message = state.input.length === 0 ? 'Change one letter to make a new word.' : 'Press Enter to play the word.';
  state.messageTone = 'info';
  mount();
}

/** Whether some legal, unused move from `current` begins with `letter`. */
function startsWithMove(current, letter, used) {
  for (const next of neighboursOf(current)) {
    if (next[0] === letter && !used.has(next)) return true;
  }
  return false;
}

/** Plain H/R run their command only when that letter cannot begin a legal next word. */
function isCommand(letter) {
  if (state.screen !== 'play' || state.input.length > 0) return false;
  const current = state.chain[state.chain.length - 1];
  return !startsWithMove(current, letter, state.used);
}

function reasonFor(reason, current) {
  switch (reason) {
    case 'not a real word':
      return 'Not a real word — try again';
    case 'already used':
      return 'Already used — try another word';
    case 'change exactly one letter':
      return `Change exactly one letter from ${current.toUpperCase()}`;
    case 'must be 4 letters':
    default:
      return 'Type all four letters first';
  }
}

function submit() {
  if (state.screen !== 'play') return;

  const current = state.chain[state.chain.length - 1];
  const guess = state.input.toLowerCase();
  const check = validateMove(current, guess, state.used);

  if (!check.ok) {
    state.message = reasonFor(check.reason, current);
    state.messageTone = 'error';
    shakeInput();
    return;
  }

  state.chain.push(guess);
  state.used.add(guess);
  state.input = '';
  state.moves += 1;
  state.hintWord = null;
  state.shaking = false;

  if (guess === state.round.target) {
    finishRound();
    return;
  }

  state.message = state.moves === 1 ? 'One letter changed — keep going.' : `${state.moves} moves — keep going.`;
  state.messageTone = 'success';
  announce(`${guess.toUpperCase()} played. ${state.moves} ${state.moves === 1 ? 'move' : 'moves'}.`);
  mount();
}

/** Shake the guess row for a moment without rebuilding the screen a second time. */
let shakeTimer = 0;
function shakeInput() {
  state.shaking = true;
  mount();
  announce(state.message);
  clearTimeout(shakeTimer);
  shakeTimer = setTimeout(() => {
    state.shaking = false;
    const row = root.querySelector('[data-input-row]');
    if (row) row.classList.remove('shake');
  }, 440);
}

function *neighboursOf(word) {
  for (let index = 0; index < word.length; index += 1) {
    for (const letter of ALPHABET) {
      if (letter === word[index]) continue;
      const candidate = word.slice(0, index) + letter + word.slice(index + 1);
      if (WORD_SET.has(candidate)) yield candidate;
    }
  }
}

/**
 * The next word to try, from a breadth-first search that avoids words already played. Plain
 * shortestPath cannot be used here: a detour may have put one of its words on the used list.
 */
function nextStep(current, target, blocked) {
  const previous = new Map([[current, null]]);
  const queue = [current];

  for (let head = 0; head < queue.length; head += 1) {
    const word = queue[head];
    if (word === target) {
      let step = target;
      while (previous.get(step) !== current) step = previous.get(step);
      return step;
    }
    for (const next of neighboursOf(word)) {
      if (previous.has(next) || blocked.has(next)) continue;
      previous.set(next, word);
      queue.push(next);
    }
  }
  return null;
}

function takeHint() {
  if (state.screen !== 'play') return;
  if (state.input.length > 0) {
    state.shaking = false;
    state.message = 'Clear your letters before taking a hint';
    state.messageTone = 'info';
    mount();
    return;
  }

  const current = state.chain[state.chain.length - 1];
  const step = nextStep(current, state.round.target, state.used);
  if (!step) {
    state.shaking = false;
    state.message = 'No hint available from this word';
    state.messageTone = 'info';
    mount();
    return;
  }

  const alreadyShown = state.hintWord === current;
  if (!alreadyShown) {
    state.hints += 1;
    state.hintWord = current;
  }
  state.shaking = false;
  state.message = alreadyShown
    ? `Hint: try ${step.toUpperCase()}`
    : `Hint: try ${step.toUpperCase()} (−${HINT_COST} points)`;
  state.messageTone = 'info';
  announce(`Hint: try ${step.toUpperCase()}.`);
  mount();
}

function restartRound() {
  if (state.screen !== 'play') return;

  const round = state.round;
  state.chain = [round.start];
  state.used = new Set([round.start]);
  state.input = '';
  state.moves = 0;
  state.hints = 0;
  state.hintWord = null;
  state.shaking = false;
  state.elapsedMs = 0;
  state.roundStart = performance.now();
  state.message = 'Round restarted — change one letter.';
  state.messageTone = 'info';

  announce(`Round ${state.roundIndex + 1} restarted. ${round.start.toUpperCase()} to ${round.target.toUpperCase()}.`);
  mount();
}

/** Enter (or the primary button) means the obvious thing on every screen. */
function primary() {
  switch (state.screen) {
    case 'title':
    case 'game_over':
      startGame();
      break;
    case 'play':
      submit();
      break;
    case 'round_done':
      advance();
      break;
    default:
      break;
  }
}

// ------------------------------------------------------------------ stopwatch

let lastLivePaint = 0;
function tick(now) {
  requestAnimationFrame(tick);
  if (state.screen !== 'play') return;
  state.elapsedMs = Math.max(0, now - state.roundStart);
  if (now - lastLivePaint >= 100) {
    lastLivePaint = now;
    updatePlayStats(state);
  }
}

// ------------------------------------------------------------------ boot

/** Screenshot scenes are static: render, then flag readiness for the capture harness. */
function bootShot(mode) {
  document.body.classList.add('shot-mode');
  setupShotScene(state, mode, seed);
  mount();
  requestAnimationFrame(() => {
    mount();
    requestAnimationFrame(() => {
      window.__shotReady = true;
    });
  });
}

if (shot) {
  bootShot(shot);
} else {
  createInput(root, {
    onLetter: addLetter,
    onDelete: deleteLetter,
    onEnter: primary,
    onHint: takeHint,
    onRestart: restartRound,
    isCommand,
  });
  mount();
  announce('One-Letter Relay. Press Enter or click Start.');
  requestAnimationFrame(tick);
}
