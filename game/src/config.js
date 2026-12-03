// One-Letter Relay: every tunable number in one place. The game is turn based, so there is no
// fixed simulation step; the timing constants below drive the per-round stopwatch and the speed
// bonus. Rendering sizes and colours belong to the renderer, not here.

/** Every word in the relay is exactly this many letters. */
export const WORD_LENGTH = 4;

/** A full game is this many rounds, with the shortest-path window rising each round. */
export const TOTAL_ROUNDS = 6;

/** Score for completing a round, before the par, speed and hint adjustments are applied. */
export const ROUND_BASE = 100;

/** Bonus added for each move the player finishes under par. */
export const UNDER_PAR_BONUS = 40;

/** Penalty taken for each move the player finishes over par. */
export const OVER_PAR_PENALTY = 15;

/** A round never scores less than this, however long it takes or however many hints are used. */
export const MIN_ROUND_SCORE = 10;

/** Points removed from the round score for each revealed hint. */
export const HINT_COST = 25;

// Timing: each round starts with a full speed bonus that drains as the clock runs, at
// TIME_BONUS_PER_SECOND points per second, and never drops below zero. Solving quickly therefore
// keeps more of the bonus; the cap keeps it from dwarfing the par-based score.
export const TIME_BONUS_CAP = 60;
export const TIME_BONUS_PER_SECOND = 2;
