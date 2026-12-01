/**
 * How often a goal may re-enter the model, and when to stop spinning.
 *
 * Continuations used to be scheduled on a microtask, so an `active` goal re-ran the model the instant the previous turn
 * ended. Every turn re-reads the whole session, so a seat with nothing to do burned its context and its quota as fast as
 * the provider would answer: one observed session issued a continuation about every four seconds, each re-reading ~580k
 * input tokens, for hours, while every turn said "nothing changed".
 *
 * Two rules fix that without weakening the "keep going" promise:
 *
 * 1. A continuation is *paced*. There is a floor between turns (`PI_GOAL_MIN_INTERVAL_MS`, default 30s, 0 restores the
 *    old immediate behaviour).
 * 2. A continuation that changes nothing is *backed off*. A turn that used no tool is idle; idle streaks double the delay
 *    up to `PI_GOAL_MAX_INTERVAL_MS` (default 30 min), and after `PI_GOAL_MAX_IDLE_CONTINUATIONS` (default 5) the goal
 *    pauses itself and tells the human, instead of asking the model again forever.
 *
 * A turn that uses a tool resets the streak, so real work returns to the floor immediately.
 */

export interface PacingOptions {
	/** Floor between continuations. `0` disables pacing entirely (pre-0.1.8 behaviour). */
	minIntervalMs: number;
	/** Ceiling the idle backoff may reach. */
	maxIntervalMs: number;
	/** Consecutive idle continuations before the goal pauses itself. */
	maxIdleContinuations: number;
}

const DEFAULTS: PacingOptions = {
	minIntervalMs: 30_000,
	maxIntervalMs: 30 * 60_000,
	maxIdleContinuations: 5,
};

function readInt(raw: string | undefined, fallback: number, min: number): number {
	if (raw == null || raw.trim() === "") return fallback;
	const value = Number(raw);
	if (!Number.isFinite(value) || value < min) return fallback;
	return Math.floor(value);
}

export function readPacingOptions(env: Record<string, string | undefined> = process.env): PacingOptions {
	const minIntervalMs = readInt(env.PI_GOAL_MIN_INTERVAL_MS, DEFAULTS.minIntervalMs, 0);
	const maxIntervalMs = Math.max(minIntervalMs, readInt(env.PI_GOAL_MAX_INTERVAL_MS, DEFAULTS.maxIntervalMs, 0));
	const maxIdleContinuations = readInt(env.PI_GOAL_MAX_IDLE_CONTINUATIONS, DEFAULTS.maxIdleContinuations, 1);
	return { minIntervalMs, maxIntervalMs, maxIdleContinuations };
}

/** Delay before the next continuation: the floor, doubled once per consecutive idle turn, capped. */
export function continuationDelayMs(idleStreak: number, options: PacingOptions): number {
	if (options.minIntervalMs <= 0) return 0;
	const doublings = Math.max(0, Math.min(idleStreak, 16));
	const delay = options.minIntervalMs * 2 ** doublings;
	return Math.min(delay, Math.max(options.maxIntervalMs, options.minIntervalMs));
}

/** True when the goal has been idle so long that another model turn is worse than stopping and asking the human. */
export function shouldStopForIdle(idleStreak: number, options: PacingOptions): boolean {
	return options.minIntervalMs > 0 && idleStreak >= options.maxIdleContinuations;
}
