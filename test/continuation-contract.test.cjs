const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");

const indexSource = readFileSync(join(__dirname, "../.pi/extensions/pi-goal/index.ts"), "utf8");

test("persisting a non-active goal cancels any queued continuation", () => {
	assert.match(
		indexSource,
		/if \(next\?\.status !== "active"\) \{\s*continuationQueued = false;\s*if \(continuationTimer\) \{\s*clearTimeout\(continuationTimer\);\s*continuationTimer = null;\s*\}\s*\}/,
	);
});

test("agent_end paces continuation instead of firing on a microtask", () => {
	assert.match(indexSource, /function queueContinuation\(pi: ExtensionAPI, state: GoalState, ctx\?: ExtensionContext\)/);
	assert.match(indexSource, /continuationDelayMs\(idleStreak, options\)/);
	assert.match(indexSource, /shouldStopForIdle\(idleStreak, options\)/);
});

test("a turn that used a tool resets the idle streak", () => {
	assert.match(indexSource, /pi\.on\("tool_execution_start", \(\) => \{\s*turnUsedTool = true;/);
	assert.match(indexSource, /if \(turnUsedTool\) idleStreak = 0;\s*else idleStreak \+= 1;/);
});
