// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// Running jobs on the server, with nobody at the window. The scraping proxy gives each port a new IP every 5
// minutes and drops open connections at the switch. Its page says "at minute 1, 6, 11, ..." counting from 1; watched
// on the server, the switch comes 20 to 35 seconds into minute 0, 5, 10, ... of the hour. So nothing starts in the
// minute a switch happens in, a job starts only when it fits before the next switch, a block or a failing IP waits
// for the next IP instead of a person, and after a few tries the job fails with a reason the owner can act on. Pure
// functions plus runJob, which gets its clock, sleep and browser through `deps`, so all of it can be tested without
// a browser.

const num = (v, d) => (v == null || v === "" || !Number.isFinite(Number(v)) ? d : Number(v));
const MIN = 6e4;

export function settings(env = process.env) {
	return {
		rotateMin: num(env.PROXY_ROTATE_MIN, 5), // minutes between IP switches
		rotateAt: num(env.PROXY_ROTATE_AT, 0), // a switch happens in minutes where minute % rotateMin == rotateAt
		graceMs: num(env.PROXY_SWITCH_GRACE_S, 60) * 1000, // after the switch minute starts: the IP changes 20-35 s in
		guardMs: num(env.PROXY_SWITCH_GUARD_S, 20) * 1000, // don't run into the last seconds before a switch
		attempts: num(env.JOB_ATTEMPTS, 4), // and never more than 3 blocks
		budgetMs: num(env.JOB_BUDGET_MIN, 18) * MIN, // all attempts of one job, inside the app's 20-minute lease
	};
}

/** The next IP switch strictly after t (ms). Minutes since the epoch line up with the hour, as 60 % 5 == 0. */
export function nextSwitch(t, s) {
	let m = Math.floor(t / MIN) + 1;
	while (((m % s.rotateMin) + s.rotateMin) % s.rotateMin !== s.rotateAt % s.rotateMin) m++;
	return m * MIN;
}

/** Roughly how long one attempt of a job takes, from the worker's own pacing. */
export function estimate(job) {
	const i = job.input || {};
	if (job.kind === "maps") return 40e3 + 3.5e3 * Math.min(60, Number(i.limit) || 20);
	if (job.kind === "serp") {
		const pages = Number(i.pages) || 2;
		return pages * 35e3 + (pages - 1) * 12e3;
	}
	return 45e3;
}

/** The earliest time from t that is not in a switch minute before its switch is over (graceMs into the minute). */
export function settle(t, s) {
	const last = nextSwitch(t, s) - s.rotateMin * MIN; // the switch minute that began at or before t
	return Math.max(t, last + s.graceMs);
}

/** When to start a job: as soon as the IP has settled if it fits before the next switch, otherwise after that one. */
export function startAt(job, t, s) {
	const from = settle(t, s);
	const next = nextSwitch(from, s);
	return from + estimate(job) <= next - s.guardMs ? from : next + s.graceMs;
}

/** What kind of failure an error is: blocked, proxy, shape, network or fatal. */
export function classify(message) {
	const m = String(message || "");
	if (/^fatal:/i.test(m)) return "fatal";
	if (/^blocked:|captcha/i.test(m)) return "blocked";
	// Everything goes through the proxy, so a connection that times out is its exit not answering.
	if (/ERR_PROXY_|ERR_TUNNEL_CONNECTION_FAILED|ERR_TIMED_OUT|tunneling socket|CONNECT response|ERR_SOCKS_/i.test(m)) return "proxy";
	if (/^shape:/i.test(m)) return "shape";
	if (/net::ERR_|Timeout \d+ms exceeded|Target page, context or browser has been closed|Target closed|has crashed|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EPIPE|socket hang up|attempt timed out/i.test(m)) return "network";
	return "fatal";
}

const firstLine = (e) => String(e?.message ?? e).split("\n")[0];

/**
 * Runs one job unattended. deps: { run(job), now(), sleep(ms), closeBrowser(), openedAt(), shot(label), log(msg) }.
 * Resolves to { result } or { error, cooldownMs }: the cooldown keeps the worker from taking the next job at once
 * after Google blocked several IPs in a row, or while the proxy is down. An attempt that fails with `partial` on its
 * error (a list without its details) leaves that as the result to fall back on.
 */
export async function runJob(job, deps, s = settings()) {
	const deadline = deps.now() + s.budgetMs;
	let at = startAt(job, deps.now(), s);
	let blocks = 0;
	let quick = false; // the one quick retry on the same IP is used
	let best = null;
	let tries = 0;
	let last = "";
	let lastKind = "";
	for (let attempt = 1; attempt <= s.attempts && blocks < 3; attempt++) {
		if (at + estimate(job) > deadline) break;
		const wait = at - deps.now();
		if (wait > 0) {
			deps.log(`waiting ${Math.round(wait / 1000)} s for the proxy's next IP window`);
			await deps.sleep(wait);
		}
		// A browser opened before the last switch holds connections the switch may have cut.
		const prev = nextSwitch(deps.now(), s) - s.rotateMin * MIN;
		if (deps.openedAt() && deps.openedAt() < prev) await deps.closeBrowser();
		const limit = deps.attemptLimitMs ?? 2 * estimate(job) + 60e3;
		let timer;
		const timeout = new Promise((_, reject) => {
			timer = setTimeout(() => reject(new Error(`attempt timed out after ${Math.round(limit / 1000)} s`)), limit);
		});
		const work = Promise.resolve().then(() => deps.run(job));
		work.catch(() => {}); // after a timeout the abandoned attempt still settles
		try {
			const result = await Promise.race([work, timeout]);
			return { result };
		} catch (e) {
			tries++;
			last = firstLine(e);
			const kind = classify(last);
			lastKind = kind;
			if (e?.partial) best = e.partial;
			deps.log(`attempt ${attempt} failed (${kind}): ${last}`);
			await deps.shot(`${job.kind}-${job.id}-${kind}`);
			// A fresh browser for the next attempt; this also stops an attempt that timed out.
			await deps.closeBrowser();
			if (kind === "fatal") return { error: last, cooldownMs: 0 };
			const now = deps.now();
			const next = nextSwitch(now, s);
			if (kind === "blocked") blocks++;
			// One quick retry on the same IP for a hiccup. After that, after a block, or close to a switch: the next IP.
			// A residential exit that stops answering usually stays down for minutes, and the switch replaces it.
			if (kind !== "blocked" && !quick && next - now >= 90e3) {
				quick = true;
				at = settle(now + 30e3, s);
			} else at = next + s.graceMs;
		} finally {
			clearTimeout(timer);
		}
	}
	if (best) {
		deps.log("no proxy IP did better: keeping the list without the place details");
		return { result: best };
	}
	if (lastKind === "proxy") return { error: `The scraping proxy did not get through (${last.match(/ERR_[A-Z_]+|E[A-Z]{3,}/)?.[0] ?? "no connection"}) on ${tries} tries. If this keeps happening, check that the proxy is paid up and its Access IP is the server's IP.`, cooldownMs: 5 * MIN };
	if (blocks) return { error: `Google blocked ${blocks} proxy IP${blocks > 1 ? "s" : ""} in a row (last: ${last}). Try again later.`, cooldownMs: blocks >= 2 ? 15 * MIN : 5 * MIN };
	return { error: last || "the job did not fit in its time budget", cooldownMs: 0 };
}
