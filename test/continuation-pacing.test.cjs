const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createJiti } = require("jiti");

const jiti = createJiti(__filename);
const { continuationDelayMs, readPacingOptions, shouldStopForIdle } = jiti("../.pi/extensions/pi-goal/continuation-pacing.ts");

const opts = { minIntervalMs: 30_000, maxIntervalMs: 30 * 60_000, maxIdleContinuations: 5 };

test("defaults pace continuations instead of firing immediately", () => {
	const o = readPacingOptions({});
	assert.equal(o.minIntervalMs, 30_000);
	assert.equal(o.maxIntervalMs, 30 * 60_000);
	assert.equal(o.maxIdleContinuations, 5);
});

test("env overrides are read, and nonsense falls back to defaults", () => {
	assert.equal(readPacingOptions({ PI_GOAL_MIN_INTERVAL_MS: "5000" }).minIntervalMs, 5000);
	assert.equal(readPacingOptions({ PI_GOAL_MIN_INTERVAL_MS: "" }).minIntervalMs, 30_000);
	assert.equal(readPacingOptions({ PI_GOAL_MIN_INTERVAL_MS: "-1" }).minIntervalMs, 30_000);
	assert.equal(readPacingOptions({ PI_GOAL_MIN_INTERVAL_MS: "abc" }).minIntervalMs, 30_000);
	assert.equal(readPacingOptions({ PI_GOAL_MAX_IDLE_CONTINUATIONS: "0" }).maxIdleContinuations, 5);
	// a ceiling below the floor is raised to the floor rather than producing a negative window
	const clamped = readPacingOptions({ PI_GOAL_MIN_INTERVAL_MS: "90000", PI_GOAL_MAX_INTERVAL_MS: "1000" });
	assert.equal(clamped.maxIntervalMs, 90_000);
});

test("a working goal continues at the floor, an idle one backs off", () => {
	assert.equal(continuationDelayMs(0, opts), 30_000);
	assert.equal(continuationDelayMs(1, opts), 60_000);
	assert.equal(continuationDelayMs(3, opts), 240_000);
	assert.equal(continuationDelayMs(99, opts), opts.maxIntervalMs);
});

test("min interval 0 restores immediate continuations and never stops for idleness", () => {
	const off = { ...opts, minIntervalMs: 0 };
	assert.equal(continuationDelayMs(0, off), 0);
	assert.equal(continuationDelayMs(9, off), 0);
	assert.equal(shouldStopForIdle(1000, off), false);
});

test("the goal pauses itself only after the configured idle streak", () => {
	assert.equal(shouldStopForIdle(4, opts), false);
	assert.equal(shouldStopForIdle(5, opts), true);
});
