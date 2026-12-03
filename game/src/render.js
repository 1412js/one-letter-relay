// Pure DOM rendering. Each screen is built from the plain state object and returned as a fresh
// element; nothing here reads the URL, the clock or the keyboard, and nothing here mutates state.
// main.js mounts the result into #root. Buttons carry data-action attributes, picked up by input.js.
import { TIME_BONUS_CAP, TIME_BONUS_PER_SECOND, WORD_LENGTH } from './config.js';

/** Words the title screen uses to show the mechanic. */
const TITLE_EXAMPLE = ['cold', 'cord', 'word'];

// ------------------------------------------------------------------ small builders

function h(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label, action, className) {
  const node = h('button', `btn ${className}`, label);
  node.type = 'button';
  node.dataset.action = action;
  return node;
}

function keyHint(cap, label) {
  const wrap = h('span', 'key');
  wrap.append(h('span', 'keycap', cap), h('span', '', label));
  return wrap;
}

/** The single index at which two words differ, or -1 when they are not one apart. */
function changedIndex(previous, word) {
  if (!previous || previous.length !== word.length) return -1;
  let found = -1;
  for (let index = 0; index < word.length; index += 1) {
    if (previous[index] === word[index]) continue;
    if (found !== -1) return -1;
    found = index;
  }
  return found;
}

function formatClock(milliseconds) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** What is left of the speed bonus at a given elapsed time, in whole points. */
function timeBonusAt(milliseconds) {
  const seconds = Math.max(0, milliseconds) / 1000;
  return Math.max(0, Math.round(TIME_BONUS_CAP - seconds * TIME_BONUS_PER_SECOND));
}

// ------------------------------------------------------------------ shared fragments

/** A row of four (or more) letter tiles, e.g. COLD. `changed` marks one position in accent. */
function wordTiles(word, changed = -1, className = 'word-tiles') {
  const row = h('div', className);
  const letters = word.toUpperCase();
  for (let index = 0; index < letters.length; index += 1) {
    row.append(h('span', index === changed ? 'tile changed' : 'tile', letters[index]));
  }
  return row;
}

/** The title's miniature COLD → CORD → WORD ladder, one changed letter highlighted per step. */
function titleLadder() {
  const wrap = h('div', 'title-example');
  for (let index = 0; index < TITLE_EXAMPLE.length; index += 1) {
    if (index > 0) wrap.append(h('span', 'example-arrow', '→'));
    const word = TITLE_EXAMPLE[index];
    const changed = index > 0 ? changedIndex(TITLE_EXAMPLE[index - 1], word) : -1;
    const group = h('div', 'example-word');
    for (let letter = 0; letter < word.length; letter += 1) {
      group.append(h('span', letter === changed ? 'example-tile changed' : 'example-tile', word[letter].toUpperCase()));
    }
    wrap.append(group);
  }
  return wrap;
}

// ------------------------------------------------------------------ title

/** Title and how-to-play screen. */
export function renderTitle(state) {
  const screen = h('section', 'screen title-screen');

  const main = h('div', 'title-main');
  const brand = h('h1', 'brand-title');
  brand.append(document.createTextNode('ONE-LETTER'), h('em', '', 'RELAY'));
  main.append(
    h('p', 'eyebrow', 'A word-ladder game'),
    brand,
    h('p', 'brand-sub', 'Turn one word into another, one letter at a time. Six rounds, one relay, no wrong turns — only longer ones.'),
    titleLadder(),
    button('Start', 'start', 'btn-primary btn-start')
  );

  const howto = h('aside', 'howto');
  howto.append(h('h2', '', 'How to play'));

  const rules = h('ol', 'rule-list');
  const ruleTexts = [
    'Change exactly ONE letter to make a new real word',
    'Reach the TARGET word',
    'Six rounds — par is the shortest possible ladder',
  ];
  ruleTexts.forEach((text, index) => {
    const item = h('li', 'rule');
    item.append(h('span', 'rule-num', String(index + 1)), h('span', '', text));
    rules.append(item);
  });
  howto.append(rules);

  const keys = h('div', 'keys');
  keys.append(
    keyHint('A–Z', 'type letters'),
    keyHint('Enter', 'play word'),
    keyHint('Backspace', 'delete'),
    keyHint('Shift+H', 'hint (costs points)'),
    keyHint('Shift+R', 'restart round')
  );
  howto.append(keys, h('p', 'keys-note', 'Buttons are clickable too. H and R also type as letters; Shift+H / Shift+R always run the commands.'));

  screen.append(main, howto);
  return screen;
}

// ------------------------------------------------------------------ play

function renderHud(state) {
  const hud = h('div', 'hud');

  const round = h('div', 'hud-cell');
  const roundValue = h('span', 'hud-value');
  roundValue.append(document.createTextNode(`${state.roundIndex + 1} `), h('span', 'of', `of ${state.totalRounds}`));
  round.append(h('span', 'hud-label', 'Round'), roundValue);

  const dots = h('div', 'round-dots');
  for (let index = 0; index < state.totalRounds; index += 1) {
    let className = 'dot';
    if (index < state.roundIndex) className += ' done';
    else if (index === state.roundIndex) className += ' current';
    dots.append(h('span', className));
  }
  round.append(dots);

  const score = h('div', 'hud-cell center');
  score.append(
    h('span', 'hud-label', 'Total score'),
    h('span', 'hud-value', String(state.score))
  );

  const time = h('div', 'hud-cell right');
  const clock = h('span', 'hud-time');
  const timer = h('span', 'hud-value', formatClock(state.elapsedMs));
  timer.dataset.live = 'timer';
  const bonus = h('span', 'time-bonus', `+${timeBonusAt(state.elapsedMs)}`);
  bonus.dataset.live = 'bonus';
  clock.append(timer, bonus);
  time.append(h('span', 'hud-label', 'Time'), clock);

  hud.append(round, score, time);
  return hud;
}

function renderWordPair(state) {
  const pair = h('div', 'word-pair');

  const start = h('div', 'word-block');
  start.append(h('span', 'word-label', 'Start'), wordTiles(state.round.start));

  const arrow = h('div', 'pair-arrow');
  arrow.append(h('span', 'arrow', '→'), h('span', 'arrow-label', 'one letter'));

  const target = h('div', 'word-block target');
  target.append(h('span', 'word-label', 'Target'), wordTiles(state.round.target));

  pair.append(start, arrow, target);
  return pair;
}

function renderChain(state) {
  const panel = h('div', 'chain-panel');

  const head = h('div', 'chain-head');
  head.append(
    h('span', '', 'Your relay'),
    h('span', '', `${state.moves} ${state.moves === 1 ? 'move' : 'moves'}`)
  );

  const list = h('div', 'chain-list');
  list.dataset.chain = '';
  state.chain.forEach((word, index) => {
    const previous = index > 0 ? state.chain[index - 1] : null;
    const row = h('div', index === state.chain.length - 1 ? 'chain-row latest' : 'chain-row');
    const changed = previous === null ? -1 : changedIndex(previous, word);
    const letters = word.toUpperCase();
    for (let letter = 0; letter < letters.length; letter += 1) {
      row.append(h('span', letter === changed ? 'tile chain-tile changed' : 'tile chain-tile', letters[letter]));
    }
    list.append(row);
  });

  panel.append(head, list);
  return panel;
}

function renderInput(state) {
  const zone = h('div', 'input-zone');

  const meta = h('div', 'input-meta');
  meta.append(
    h('span', '', 'Your move'),
    h('span', 'moves', `${state.moves} ${state.moves === 1 ? 'move' : 'moves'} · par ${state.round.par}`)
  );

  const row = h('div', 'input-tiles');
  row.dataset.inputRow = '';
  if (state.shaking) row.classList.add('shake');
  for (let index = 0; index < WORD_LENGTH; index += 1) {
    const filled = index < state.input.length;
    const caret = index === state.input.length;
    const className = ['tile', 'input-tile', filled ? 'filled' : '', caret ? 'caret' : '']
      .filter(Boolean)
      .join(' ');
    const tile = h('span', className, filled ? state.input[index].toUpperCase() : '');
    if (caret) tile.append(h('span', 'caret-mark'));
    row.append(tile);
  }

  zone.append(meta, row);
  return zone;
}

function renderActions() {
  const actions = h('div', 'actions');
  actions.append(
    button('Hint', 'hint', 'btn-outline'),
    button('Restart round', 'restart', 'btn-ghost'),
    h('span', 'spacer')
  );

  const help = h('span', 'key-help');
  const enter = h('b', '', 'Enter');
  const hint = h('b', '', 'Shift+H');
  const restart = h('b', '', 'Shift+R');
  help.append(enter, document.createTextNode(' play · '), hint, document.createTextNode(' hint · '), restart, document.createTextNode(' restart'));
  actions.append(help);
  return actions;
}

/** The active round: words, relay chain, current guess, feedback and actions. */
export function renderPlay(state) {
  const screen = h('section', 'screen play-screen');
  const message = h('p', `message ${state.messageTone || 'info'}`, state.message || '');

  screen.append(
    renderHud(state),
    renderWordPair(state),
    renderChain(state),
    renderInput(state),
    message,
    renderActions()
  );
  return screen;
}

// ------------------------------------------------------------------ round done

/** The round summary: moves against par, the score breakdown, and the way onward. */
export function renderRoundDone(state) {
  const result = state.lastResult;
  const finalRound = result.roundNumber >= state.totalRounds;

  const screen = h('section', 'screen center-screen');
  const card = h('div', 'result-card');

  card.append(h('p', 'result-kicker', `Round ${result.roundNumber} of ${state.totalRounds}`));
  card.append(h('h2', 'result-title', finalRound ? 'Final round cleared' : `Round ${result.roundNumber} cleared`));

  const route = h('div', 'result-route');
  route.append(
    h('span', '', result.start.toUpperCase()),
    h('span', 'route-arrow', '→'),
    h('span', '', result.target.toUpperCase())
  );
  card.append(route);

  const stats = h('div', 'result-stats');
  const stat = (value, label) => {
    const box = h('div', 'result-stat');
    box.append(h('span', 'stat-value', value), h('span', 'stat-label', label));
    return box;
  };
  stats.append(
    stat(String(result.moves), 'moves'),
    stat(String(result.par), 'par'),
    stat(formatClock(result.elapsedMs), 'time')
  );
  card.append(stats);

  const breakdown = h('div', 'breakdown');
  const row = (label, value, extra = '') => {
    const line = h('div', `breakdown-row ${extra}`.trim());
    line.append(h('span', '', label), h('span', 'value', value));
    return line;
  };

  let parLabel = 'On par';
  let parValue = '±0';
  if (result.parBonus > 0) {
    parLabel = 'Under par';
    parValue = `+${result.parBonus}`;
  } else if (result.parPenalty > 0) {
    parLabel = 'Over par';
    parValue = `−${result.parPenalty}`;
  }

  breakdown.append(row('Base', `+${result.base}`), row(parLabel, parValue), row('Speed bonus', `+${result.timeBonus}`));
  if (result.hints > 0) breakdown.append(row(`Hints × ${result.hints}`, `−${result.hintPenalty}`));
  breakdown.append(row('Round score', String(result.score), 'total'));
  card.append(breakdown);

  const total = h('p', 'game-total', 'Game total ');
  total.append(h('b', '', String(state.score)));
  card.append(total, button(finalRound ? 'See final score' : 'Next round', 'next', 'btn-primary btn-next'));

  screen.append(card);
  return screen;
}

// ------------------------------------------------------------------ game over

/** The finished game: total, a round-by-round recap and a fresh start. */
export function renderGameOver(state) {
  const screen = h('section', 'screen over-screen');

  const head = h('div', 'over-head');
  const titleBox = h('div');
  titleBox.append(
    h('p', 'eyebrow', 'All six rounds done'),
    h('h2', 'over-title', 'Relay complete'),
    h('p', 'over-sub', 'Every word connected. Here is how the relay went.')
  );

  const totalBox = h('div', 'total-block');
  totalBox.append(h('span', 'total-label', 'Total score'), h('span', 'total-score', String(state.score)));
  head.append(titleBox, totalBox);
  screen.append(head);

  const table = h('table', 'recap');
  table.append(h('caption', 'sr-only', 'Round-by-round recap'));

  const headRow = h('tr');
  headRow.append(
    h('th', 'round-no', 'Round'),
    h('th', '', 'Route'),
    h('th', 'num', 'Moves'),
    h('th', 'num', 'Par'),
    h('th', 'num', 'Hints'),
    h('th', 'num', 'Score')
  );
  const thead = h('thead');
  thead.append(headRow);
  table.append(thead);

  const tbody = h('tbody');
  let totalMoves = 0;
  let totalPar = 0;
  let totalHints = 0;
  for (const result of state.history) {
    totalMoves += result.moves;
    totalPar += result.par;
    totalHints += result.hints;

    const row = h('tr');
    row.append(h('td', 'round-no', String(result.roundNumber)));

    const route = h('td', 'route');
    route.append(
      h('span', '', result.start.toUpperCase()),
      h('span', 'route-arrow', '→'),
      h('span', '', result.target.toUpperCase())
    );
    row.append(
      route,
      h('td', 'num', String(result.moves)),
      h('td', 'num', String(result.par)),
      h('td', 'num', String(result.hints)),
      h('td', 'num score-cell', String(result.score))
    );
    tbody.append(row);
  }
  table.append(tbody);

  const tfoot = h('tfoot');
  const totalRow = h('tr');
  totalRow.append(
    h('td', 'round-no', ''),
    h('td', '', 'Total'),
    h('td', 'num', String(totalMoves)),
    h('td', 'num', String(totalPar)),
    h('td', 'num', String(totalHints)),
    h('td', 'num score-cell', String(state.score))
  );
  tfoot.append(totalRow);
  table.append(tfoot);
  screen.append(table);

  const actions = h('div', 'over-actions');
  actions.append(button('Play again', 'again', 'btn-primary'));
  screen.append(actions);
  return screen;
}

// ------------------------------------------------------------------ live HUD

/** Refresh only the timer and speed bonus, so the stopwatch can tick without rebuilding a screen. */
export function updatePlayStats(state) {
  const timer = document.querySelector('[data-live="timer"]');
  if (timer) timer.textContent = formatClock(state.elapsedMs);
  const bonus = document.querySelector('[data-live="bonus"]');
  if (bonus) bonus.textContent = `+${timeBonusAt(state.elapsedMs)}`;
}
