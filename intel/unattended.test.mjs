// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// node --test intel/unattended.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { classify, estimate, nextSwitch, runJob, settings, settle, startAt } from "./unattended.mjs";

const S = settings({});
const at = (hhmmss) => Date.parse(`2026-12-03T${hhmmss}Z`);
const hm = (t) => new Date(t).toISOString().slice(11, 19);

test("the next switch minute is 0, 5, 10, ... of the hour, strictly after now", () => {
	assert.equal(hm(nextSwitch(at("10:00:30"), S)), "10:05:00");
	assert.equal(hm(nextSwitch(at("10:05:00"), S)), "10:10:00");
	assert.equal(hm(nextSwitch(at("10:04:59"), S)), "10:05:00");
	assert.equal(hm(nextSwitch(at("10:59:30"), S)), "11:00:00");
	assert.equal(hm(nextSwitch(at("10:00:30"), settings({ PROXY_ROTATE_MIN: "10", PROXY_ROTATE_AT: "0" }))), "10:10:00");
});

test("a job starts now when it fits before the switch, else a minute into the next IP", () => {
	const big = { kind: "maps", input: { limit: 60 } };
	assert.equal(estimate(big), 250e3);
	assert.equal(hm(startAt(big, at("10:04:30"), S)), "10:06:00");
	assert.equal(hm(startAt(big, at("10:01:30"), S)), "10:06:00");
	const small = { kind: "maps", input: { limit: 20 } };
	assert.equal(hm(startAt(small, at("10:01:30"), S)), "10:01:30");
	const serp = { kind: "serp", input: { pages: 2 } };
	assert.equal(hm(startAt(serp, at("10:02:00"), S)), "10:02:00");
	assert.equal(hm(startAt(serp, at("10:04:00"), S)), "10:06:00");
});

test("nothing starts in the minute the IP switches in: the switch comes 20 to 35 s into it", () => {
	assert.equal(hm(settle(at("10:05:10"), S)), "10:06:00");
	assert.equal(hm(settle(at("10:07:00"), S)), "10:07:00");
	const small = { kind: "maps", input: { limit: 20 } };
	assert.equal(hm(startAt(small, at("10:05:00"), S)), "10:06:00");
	assert.equal(hm(startAt(small, at("10:05:10"), S)), "10:06:00");
	assert.equal(hm(startAt(small, at("10:05:59"), S)), "10:06:00");
	assert.equal(hm(startAt(small, at("10:06:00"), S)), "10:06:00");
	assert.equal(hm(startAt(small, at("10:06:20"), S)), "10:06:20");
	const big = { kind: "maps", input: { limit: 60 } };
	assert.equal(hm(startAt(big, at("10:05:10"), S)), "10:11:00");
});

test("errors are sorted into kinds", () => {
	const cases = {
		"blocked: Google is challenging this proxy IP (captcha or verification page)": "blocked",
		"captcha not solved within 3 minutes": "blocked",
		"page.goto: net::ERR_TUNNEL_CONNECTION_FAILED at https://www.google.com/": "proxy",
		"page.goto: net::ERR_PROXY_CONNECTION_FAILED at https://www.google.com/": "proxy",
		"page.goto: net::ERR_TIMED_OUT at https://www.google.com/maps/search/plumber": "proxy",
		"shape: Google Maps showed neither a list nor a place": "shape",
		"page.goto: net::ERR_CONNECTION_CLOSED at https://www.google.com/": "network",
		"page.goto: Timeout 60000ms exceeded.": "network",
		"Target page, context or browser has been closed": "network",
		"attempt timed out after 560 s": "network",
		"fatal: SCRAPER_PROXY is not set (http://host:port): the browser worker only runs through the scraping proxy": "fatal",
		"Cannot read properties of null (reading 'x')": "fatal",
	};
	for (const [msg, kind] of Object.entries(cases)) assert.equal(classify(msg), kind, msg);
});

// A fake clock: sleeping moves time on at once, and each attempt takes `took` ms.
function harness(outcomes, { start = "10:01:30", took = 60e3 } = {}) {
	let t = at(start);
	let opened = 0;
	const log = [];
	const runs = [];
	const deps = {
		now: () => t,
		sleep: async (ms) => void (t += ms),
		closeBrowser: async () => void (opened = 0),
		openedAt: () => opened,
		shot: async () => {},
		log: (m) => log.push(m),
		run: async () => {
			runs.push(hm(t));
			opened ||= t;
			t += took;
			const o = outcomes.shift();
			if (o instanceof Error) throw o;
			return o;
		},
	};
	return { deps, runs, log, now: () => t };
}

test("blocked twice, then the third IP works", async () => {
	const h = harness([new Error("blocked: captcha"), new Error("blocked: captcha"), { places: [] }]);
	const out = await runJob({ id: 1, kind: "serp", input: {} }, h.deps, S);
	assert.deepEqual(out, { result: { places: [] } });
	assert.deepEqual(h.runs, ["10:01:30", "10:06:00", "10:11:00"]);
});

test("three blocks fail the job with a cooldown", async () => {
	const h = harness([new Error("blocked: a"), new Error("blocked: b"), new Error("blocked: c"), { places: [] }]);
	const out = await runJob({ id: 2, kind: "serp", input: {} }, h.deps, S);
	assert.match(out.error, /^Google blocked 3 proxy IPs in a row/);
	assert.equal(out.cooldownMs, 15 * 6e4);
	assert.equal(h.runs.length, 3);
	assert.ok(h.now() - at("10:01:30") <= S.budgetMs);
});

test("a failing proxy IP: one quick retry, then the next IP", async () => {
	const fail = () => new Error("net::ERR_TUNNEL_CONNECTION_FAILED");
	const h = harness([fail(), fail(), { places: [] }]);
	const out = await runJob({ id: 3, kind: "maps", input: { limit: 5 } }, h.deps, S);
	assert.deepEqual(out, { result: { places: [] } });
	assert.deepEqual(h.runs, ["10:01:30", "10:03:00", "10:06:00"]);
});

test("a quick retry that would land in a switch minute waits until the switch is over", async () => {
	const fail = () => new Error("net::ERR_TUNNEL_CONNECTION_FAILED");
	const h = harness([fail(), { organic: [] }], { start: "10:02:00", took: 150e3 });
	const out = await runJob({ id: 8, kind: "serp", input: {} }, h.deps, S);
	assert.deepEqual(out, { result: { organic: [] } });
	assert.deepEqual(h.runs, ["10:02:00", "10:06:00"]);
});

test("the proxy failing on every try ends the job and names the proxy", async () => {
	const fail = () => new Error("net::ERR_TUNNEL_CONNECTION_FAILED");
	const h = harness([fail(), fail(), fail(), fail()]);
	const out = await runJob({ id: 3, kind: "maps", input: { limit: 5 } }, h.deps, S);
	assert.match(out.error, /^The scraping proxy did not get through \(ERR_TUNNEL_CONNECTION_FAILED\) on 4 tries/);
	assert.equal(out.cooldownMs, 5 * 6e4);
	assert.deepEqual(h.runs, ["10:01:30", "10:03:00", "10:06:00", "10:11:00"]);
});

test("a dead exit: one quick retry on the same IP, then IP after IP until one answers", async () => {
	const dead = () => new Error("page.goto: net::ERR_TIMED_OUT at https://www.google.com/maps/search/plumber");
	const h = harness([dead(), dead(), dead(), { places: [1] }]);
	const out = await runJob({ id: 9, kind: "maps", input: { limit: 5 } }, h.deps, S);
	assert.deepEqual(out, { result: { places: [1] } });
	assert.deepEqual(h.runs, ["10:01:30", "10:03:00", "10:06:00", "10:11:00"]);
});

test("a list without its details is kept only when no IP does better", async () => {
	const partial = () => Object.assign(new Error("shape: the place panels did not open"), { partial: { places: ["list only"] } });
	const better = harness([partial(), { places: ["full"] }]);
	assert.deepEqual(await runJob({ id: 10, kind: "maps", input: { limit: 5 } }, better.deps, S), { result: { places: ["full"] } });
	const none = harness([partial(), partial(), partial(), partial()]);
	assert.deepEqual(await runJob({ id: 11, kind: "maps", input: { limit: 5 } }, none.deps, S), { result: { places: ["list only"] } });
	assert.equal(none.runs.length, 4);
});

test("a fatal error is not retried", async () => {
	const h = harness([new Error("fatal: no Google Maps link or name to look up")]);
	const out = await runJob({ id: 4, kind: "place", input: {} }, h.deps, S);
	assert.equal(out.error, "fatal: no Google Maps link or name to look up");
	assert.equal(h.runs.length, 1);
});

test("an unexpected page gets one quick retry", async () => {
	const h = harness([new Error("shape: the Google results page did not load"), { organic: [] }]);
	const out = await runJob({ id: 5, kind: "serp", input: {} }, h.deps, S);
	assert.deepEqual(out, { result: { organic: [] } });
	assert.deepEqual(h.runs, ["10:01:30", "10:03:00"]);
});

test("a hung attempt times out and the next one runs on a fresh browser", async () => {
	let first = true;
	const h = harness([]);
	const closed = [];
	h.deps.attemptLimitMs = 30;
	h.deps.closeBrowser = async () => void closed.push("closed");
	h.deps.run = async () => {
		if (first) {
			first = false;
			return new Promise(() => {}); // never settles
		}
		return { ok: true };
	};
	const out = await runJob({ id: 6, kind: "serp", input: {} }, h.deps, S);
	assert.deepEqual(out, { result: { ok: true } });
	assert.ok(closed.length >= 1);
});

test("nothing starts past the job's budget", async () => {
	const h = harness([new Error("blocked: a"), new Error("blocked: b"), new Error("blocked: c")], { took: 6 * 6e4 });
	const out = await runJob({ id: 7, kind: "maps", input: { limit: 60 } }, h.deps, S);
	assert.match(out.error, /^Google blocked/);
	assert.ok(h.runs.length < 3, `ran ${h.runs.length} attempts`);
});
