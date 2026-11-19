// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// Browser worker: takes browser jobs (Maps searches, Google searches, LinkedIn people searches) from the app, does
// them in a real Chrome window and posts the results back. Start it when there is work; it stops by itself after
// 10 idle minutes.
//
//   pnpm intel                                          the app at APP_URL (default http://127.0.0.1:3000)
//   pnpm intel --test maps "plumber" "Leeds, UK"        run one job here and print it (no app needed)
import { APP, env, need } from "./env.mjs";
import { closeBrowser, maps, place, serp, sleep } from "./google.mjs";

const IDLE_MS = Number(env.WORKER_IDLE_MIN || 10) * 6e4;
const RUN = { maps, serp, place };

if (process.argv[2] === "--test") {
	const [, , , kind, a, b] = process.argv;
	const out = kind === "maps" ? await maps({ query: a, location: b, limit: 20 }) : kind === "place" ? await place({ query: a }) : await serp({ keyword: a, location: b });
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

console.log(`[intel] worker on ${APP}`);
let idleSince = Date.now();
let last = null;
for (;;) {
	let job = null;
	try {
		job = await api("next");
	} catch (e) {
		console.log(`[intel] app unreachable: ${e.message}`);
	}
	if (!job) {
		if (Date.now() - idleSince > IDLE_MS) break;
		await closeBrowser();
		await sleep(15000);
		continue;
	}
	idleSince = Date.now();
	// Google flags fast sessions: keep searches apart.
	if (last === "serp" && job.kind === "serp") await sleep(20000 + Math.random() * 25000);
	else if (last && last !== "serp") await sleep(3000 + Math.random() * 4000);
	const label = job.kind === "maps" ? `${job.input.query} ${job.input.at ? "around " + job.input.location : "in " + job.input.location}` : job.kind === "place" ? String(job.input.name ?? job.input.query ?? job.input.mapsUrl) : `"${job.input.keyword}" near ${job.input.location}`;
	console.log(`[intel] #${job.id} ${job.kind}: ${label}`);
	try {
		const result = await RUN[job.kind](job.input);
		await api("done", { id: job.id, result });
		console.log(`  done: ${job.kind === "maps" ? `${result.places.length} places` : job.kind === "place" ? `${result.reviews ?? 0} reviews, ${result.sample.length} sampled` : `${result.organic.length} organic, ${result.local.length} in the map pack`}`);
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
	last = job.kind;
}
await closeBrowser();
console.log("[intel] idle, stopping");
