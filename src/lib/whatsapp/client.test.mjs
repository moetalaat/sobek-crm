// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// node --import ./scripts/test-alias.mjs --test src/lib/whatsapp/client.test.mjs
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

process.env.EVOLUTION_URL = "http://evo.test";
process.env.EVOLUTION_API_KEY = "test-key";
process.env.WHATSAPP_HOOK_URL = "http://app.test";
process.env.WHATSAPP_HOOK_SECRET = "s".repeat(32);
delete process.env.WHATSAPP_INSTANCE;

const { connect } = await import("./client.ts");

const realFetch = globalThis.fetch;
afterEach(() => {
	globalThis.fetch = realFetch;
});

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const missing = () => json({ status: 404, error: "Not Found", response: { message: ['The "crm" instance does not exist'] } }, 404);

/** Evolution API as the CRM sees it: one instance "crm", which keeps its last code (and number) until it is deleted.
 *  A delete drops it from memory at once (fetchInstances by name: 404) and from the database `dbReads` list reads
 *  later; create refuses the name while either still has it. Every call is kept in `calls`. */
function fakeEvolution({ exists = true, state = "close", dbReads = 0 } = {}) {
	const evo = { mem: exists, db: exists, state, fresh: !exists, calls: [] };
	let readsLeft = 0;
	globalThis.fetch = async (url, init = {}) => {
		const u = new URL(url);
		const p = u.pathname;
		evo.calls.push(`${init.method ?? "GET"} ${p}${u.search}`);
		if (p === "/instance/fetchInstances") {
			if (u.searchParams.has("instanceName")) return evo.mem ? json([{ name: "crm", connectionStatus: evo.state }]) : missing();
			if (evo.db && readsLeft > 0 && --readsLeft === 0) evo.db = false;
			return json(evo.db ? [{ name: "crm", connectionStatus: evo.state }] : []);
		}
		if (p === "/instance/connectionState/crm") return evo.mem ? json({ instance: { instanceName: "crm", state: evo.state } }) : missing();
		if (p === "/instance/delete/crm") {
			if (!evo.mem) return missing();
			Object.assign(evo, { mem: false, state: "close" });
			if (dbReads > 0) readsLeft = dbReads;
			else evo.db = false;
			return json({ status: "SUCCESS", error: false, response: { message: "Instance deleted" } });
		}
		if (p === "/instance/create") {
			if (evo.mem || evo.db) return json({ status: 403, error: "Forbidden", response: { message: ['This name "crm" is already in use.'] } }, 403);
			Object.assign(evo, { mem: true, db: true, state: "close", fresh: true });
			return json({ instance: { instanceName: "crm", status: "created" } });
		}
		if (p === "/settings/set/crm" || p === "/webhook/set/crm") return evo.mem ? json({}) : missing();
		if (p === "/instance/connect/crm") {
			if (!evo.mem) return missing();
			if (evo.state === "open") return json({ instance: { instanceName: "crm", state: "open" } });
			const number = u.searchParams.get("number");
			// An instance that was never deleted hands back what it showed last: the code of an earlier link by number.
			if (!evo.fresh) return json({ pairingCode: "OLDCODE1", code: "2@old", base64: "data:image/png;base64,old", count: 7 });
			evo.state = "connecting";
			return json({ pairingCode: number ? "NEWCODE1" : null, code: "2@new", base64: "data:image/png;base64,new", count: 1 });
		}
		return json({ status: 404, error: "Not Found", response: { message: [`Cannot ${init.method ?? "GET"} ${p}`] } }, 404);
	};
	return evo;
}

const order = (calls, ...wanted) => wanted.map((w) => calls.findIndex((c) => c.startsWith(w)));

test("a QR link after a link by number starts over: the old instance goes, and the QR comes without a code", async () => {
	const evo = fakeEvolution({ state: "connecting" });
	const r = await connect();
	assert.deepEqual(r, { state: "connecting", qr: { base64: "data:image/png;base64,new", code: "2@new", pairingCode: null } });
	const [del, create, link] = order(evo.calls, "DELETE /instance/delete/crm", "POST /instance/create", "GET /instance/connect/crm");
	assert.ok(del >= 0 && del < create && create < link, evo.calls.join("\n"));
	assert.equal(evo.calls[link], "GET /instance/connect/crm");
});

test("a link by number while another link shows its code starts over too, and gives the new pairing code", async () => {
	const evo = fakeEvolution({ state: "connecting" });
	const r = await connect("201001234567");
	assert.equal(r.qr?.pairingCode, "NEWCODE1");
	assert.ok(evo.calls.includes("DELETE /instance/delete/crm"));
	assert.ok(evo.calls.includes("GET /instance/connect/crm?number=201001234567"));
});

test("a link after Cancel starts from a new instance", async () => {
	const evo = fakeEvolution({ state: "close" });
	const r = await connect();
	assert.equal(r.qr?.base64, "data:image/png;base64,new");
	assert.equal(r.qr?.pairingCode, null);
	assert.ok(evo.calls.includes("DELETE /instance/delete/crm"));
});

test("it waits until Evolution's database lets the old instance go before creating the new one", async () => {
	const evo = fakeEvolution({ state: "close", dbReads: 3 });
	const r = await connect("12025550123");
	assert.equal(r.qr?.pairingCode, "NEWCODE1");
	assert.equal(evo.calls.filter((c) => c.startsWith("POST /instance/create")).length, 1);
});

test("Evolution refusing a request says why, not that the key is wrong", async () => {
	fakeEvolution({ state: "close" });
	const create = globalThis.fetch;
	globalThis.fetch = async (url, init) =>
		new URL(url).pathname === "/instance/create" ? json({ status: 403, error: "Forbidden", response: { message: ['This name "crm" is already in use.'] } }, 403) : create(url, init);
	await assert.rejects(connect(), { message: 'This name "crm" is already in use.' });
});

test("the first link creates the instance without deleting anything", async () => {
	const evo = fakeEvolution({ exists: false });
	const r = await connect();
	assert.equal(r.qr?.code, "2@new");
	assert.ok(!evo.calls.some((c) => c.startsWith("DELETE")));
});

test("a linked number is left alone", async () => {
	const evo = fakeEvolution({ state: "open" });
	const r = await connect();
	assert.deepEqual(r, { state: "open", qr: null });
	assert.ok(!evo.calls.some((c) => c.startsWith("DELETE") || c.startsWith("POST /instance/create")));
});
