// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// Browser worker: takes browser jobs (Maps searches, Google searches, LinkedIn people searches) from the app, does
// them in Chrome and posts the results back. Every request goes through the scraping proxy (SCRAPER_PROXY); it
// doesn't start without one.
//
// On a server (WORKER_MODE=server) it can run next to the app with no way out except the
// proxy: it never stops, a Google block waits for the proxy's next IP instead of a person (intel/unattended.mjs),
// and it tells the app it is alive while it works. On a PC it is started by hand and stops after 10 idle minutes.
//
//   pnpm intel                                          the app at APP_URL (default http://127.0.0.1:3000)
//   pnpm intel --test maps "plumber" "Leeds, UK"        run one job here and print it (no app needed)
//   pnpm intel --test ip                                the IP the sites see, from Chrome and from the Node side
import dns from "node:dns/promises";
import net from "node:net";
import path from "node:path";
import { APP, env, need } from "./env.mjs";
import { PROFILE, UNATTENDED, browserOpenedAt, closeBrowser, debugShot, maps, place, proxyServer, serp, sleep, whoami } from "./google.mjs";
import { runJob } from "./unattended.mjs";

const IDLE_MS = Number(env.WORKER_IDLE_MIN || 10) * 6e4;
const RUN = { maps, serp, place };

let proxy;
try {
	proxy = proxyServer();
} catch (e) {
	console.error(`[intel] ${e.message.replace(/^fatal: /, "")}`);
	process.exit(1);
}

if (process.argv[2] === "--test") {
	if (UNATTENDED && PROFILE === path.resolve("data/intel-browser")) {
		console.error("[intel] the running worker uses this browser profile: set INTEL_PROFILE=/tmp/<name> for a test run");
		process.exit(1);
	}
	const [, , , kind, a, b] = process.argv;
	const out = kind === "ip" ? await whoami() : kind === "maps" ? await maps({ query: a, location: b, limit: 20 }) : kind === "place" ? await place({ query: a }) : await serp({ keyword: a, location: b });
	console.log(JSON.stringify(out, null, 2));
	await closeBrowser();
	process.exit(0);
}

need("API_TOKEN");
const api = (p, body) =>
	fetch(`${APP}/api/intel/agent/${p}`, {
		method: body ? "POST" : "GET",
		headers: { "x-api-token": env.API_TOKEN, ...(body ? { "content-type": "application/json" } : {}) },
		body: body ? JSON.stringify(body) : undefined,
		signal: AbortSignal.timeout(30000),
	}).then(async (r) => (r.ok ? (r.status === 204 ? null : r.json()) : Promise.reject(new Error(`app ${r.status}: ${await r.text()}`))));

// On a server the worker's network should have no way out but the proxy. If it ever does, stop rather than scrape
// from the server's own IP.
if (UNATTENDED) {
	const [host, port] = String(env.ISOLATION_PROBE || "1.1.1.1:443").split(":");
	const direct = await new Promise((resolve) => {
		const s = net.connect({ host, port: Number(port) });
		const done = (v) => {
			s.destroy();
			resolve(v);
		};
		s.setTimeout(3000, () => done(false));
		s.on("connect", () => done(true));
		s.on("error", () => done(false));
	});
	const outside = await Promise.race([dns.lookup("www.google.com").then(() => true, () => false), sleep(5000).then(() => false)]);
	if (direct || outside) {
		console.error(`[intel] refusing to run: this container ${direct ? "can open connections to the internet" : "can resolve outside names"} without the proxy`);
		process.exit(1);
	}
}

const summary = (kind, result) =>
	kind === "maps" ? `${result.places.length} places` : kind === "place" ? `${result.reviews ?? 0} reviews, ${result.sample.length} sampled` : `${result.organic.length} organic, ${result.local.length} in the map pack`;

let current = null;
let stopping = false;
// On a redeploy the job in hand goes back to the queue, so it isn't stuck as running.
async function stop() {
	if (stopping) return;
	stopping = true;
	if (current) {
		for (let i = 0; i < 10; i++) {
			try {
				await api("ping", { id: current.id, release: true });
				console.log(`[intel] #${current.id} handed back to the queue`);
				break;
			} catch {
				await sleep(2000);
			}
		}
	}
	await closeBrowser();
	process.exit(0);
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);

console.log(`[intel] worker on ${APP}, through the proxy ${proxy}${UNATTENDED ? " (server, unattended)" : ""}`);
let idleSince = Date.now();
let last = null;
let pausedUntil = 0;
for (;;) {
	if (Date.now() < pausedUntil) {
		await api("ping", {}).catch(() => {});
		await sleep(Math.min(30000, pausedUntil - Date.now()));
		continue;
	}
	let job = null;
	try {
		job = await api("next");
	} catch (e) {
		console.log(`[intel] app unreachable: ${e.message}`);
	}
	if (!job) {
		if (!UNATTENDED && Date.now() - idleSince > IDLE_MS) break;
		await closeBrowser();
		await sleep(15000);
		continue;
	}
	idleSince = Date.now();
	current = job;
	// Google flags fast sessions: keep searches apart.
	if (last === "serp" && job.kind === "serp") await sleep(20000 + Math.random() * 25000);
	else if (last && last !== "serp") await sleep(3000 + Math.random() * 4000);
	const label = job.kind === "maps" ? `${job.input.query} ${job.input.at ? "around " + job.input.location : "in " + job.input.location}` : job.kind === "place" ? String(job.input.name ?? job.input.query ?? job.input.mapsUrl) : `"${job.input.keyword}" near ${job.input.location}`;
	console.log(`[intel] #${job.id} ${job.kind}: ${label}`);
	if (UNATTENDED) {
		// Alive and still on it: keeps the job's lease and the screens' "Running".
		const beat = setInterval(() => api("ping", { id: job.id }).catch(() => {}), 30000);
		const t0 = Date.now();
		const out = await runJob(job, { run: (j) => RUN[j.kind](j.input), now: Date.now, sleep, closeBrowser, openedAt: browserOpenedAt, shot: debugShot, log: (m) => console.log(`  ${m}`) });
		clearInterval(beat);
		const body = out.error ? { id: job.id, error: out.error } : { id: job.id, result: out.result };
		for (let i = 0; i < 5; i++) {
			try {
				await api("done", body);
				break;
			} catch (e) {
				console.log(`  could not report to the app (${e.message}), retrying`);
				await sleep(10000);
			}
		}
		const took = `${Math.round((Date.now() - t0) / 1000)} s`;
		console.log(out.error ? `  failed after ${took}: ${out.error}` : `  done in ${took}: ${summary(job.kind, out.result)}`);
		if (out.cooldownMs) {
			pausedUntil = Date.now() + out.cooldownMs;
			console.log(`[intel] pausing ${Math.round(out.cooldownMs / 6e4)} minutes before the next job`);
		}
	} else {
		try {
			const result = await RUN[job.kind](job.input);
			await api("done", { id: job.id, result });
			console.log(`  done: ${summary(job.kind, result)}`);
		} catch (e) {
			console.log(`  failed: ${e.message.split("\n")[0]}`);
			await api("done", { id: job.id, error: e.message.split("\n")[0] }).catch(() => {});
			if (/captcha/.test(e.message)) await sleep(10 * 6e4);
			// Google has blocked this IP: stop asking, everything else would fail too.
			if (/^blocked:/.test(e.message)) {
				console.log("[intel] Google is blocking this IP, stopping. Run again in a few hours.");
				break;
			}
		}
	}
	current = null;
	last = job.kind;
}
await closeBrowser();
console.log("[intel] idle, stopping");
