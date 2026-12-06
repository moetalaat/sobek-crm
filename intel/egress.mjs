// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// The scraping exit on the server: a TCP relay that pipes every connection to the residential proxy (UPSTREAM,
// host:port) and nowhere else. It sits between the worker's network, which has no way out, and the internet, so
// whatever the worker sends can only leave through the proxy. It never reads or logs what passes through.
//
//   UPSTREAM=203.0.113.5:8080 node intel/egress.mjs        listen on :3128 (PORT to change)
//   node intel/egress.mjs --check                           exit 0 if the proxy accepts a TCP connection
import net from "node:net";

const m = String(process.env.UPSTREAM || "")
	.trim()
	.match(/^([A-Za-z0-9.-]+):(\d{1,5})$/);
if (!m || Number(m[2]) < 1 || Number(m[2]) > 65535) {
	console.error("[egress] UPSTREAM must be host:port (the scraping proxy); refusing to start");
	process.exit(1);
}
const upstream = { host: m[1], port: Number(m[2]) };

if (process.argv[2] === "--check") {
	const s = net.connect(upstream);
	const done = (ok) => {
		s.destroy();
		process.exit(ok ? 0 : 1);
	};
	s.setTimeout(5000, () => done(false));
	s.on("connect", () => done(true));
	s.on("error", () => done(false));
} else {
	// The proxy takes 50 connections per port; Chrome alone opens up to 32 to one proxy.
	const MAX = 45;
	const IDLE_MS = 10 * 6e4;
	let open = 0;
	let warned = 0;
	let failed = 0;
	const server = net.createServer((client) => {
		open++;
		if (open > 40 && Date.now() - warned > 6e4) {
			warned = Date.now();
			console.log(`[egress] ${open} connections open`);
		}
		const proxy = net.connect(upstream);
		let closed = false;
		const end = () => {
			if (closed) return;
			closed = true;
			open--;
			client.destroy();
			proxy.destroy();
		};
		proxy.setTimeout(10000, end);
		proxy.on("connect", () => {
			proxy.setTimeout(IDLE_MS, end);
			client.setTimeout(IDLE_MS, end);
			client.pipe(proxy);
			proxy.pipe(client);
		});
		proxy.on("error", (e) => {
			if (Date.now() - failed > 6e4) {
				failed = Date.now();
				console.log(`[egress] the proxy refused or dropped a connection: ${e.code || e.message}`);
			}
			end();
		});
		client.on("error", end);
		proxy.on("close", end);
		client.on("close", end);
	});
	server.maxConnections = MAX;
	server.on("error", (e) => {
		console.error(`[egress] ${e.message}`);
		process.exit(1);
	});
	const port = Number(process.env.PORT || 3128);
	server.listen(port, () => console.log(`[egress] listening on :${port}, everything goes to the scraping proxy`));
	const quit = () => {
		server.close(() => process.exit(0));
		setTimeout(() => process.exit(0), 5000).unref();
	};
	process.on("SIGTERM", quit);
	process.on("SIGINT", quit);
}
