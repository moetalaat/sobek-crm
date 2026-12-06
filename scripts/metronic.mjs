// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// The screens are built on Metronic 9.5 by Keenthemes, which is sold under its own license, so its files are not in
// this repository. This puts the ones the CRM uses in place from your own Metronic download, and applies Sobek's edits
// to the ones it changes. scripts/metronic.json lists each file, where it comes from, and the edits as line operations.
//   pnpm metronic <dir>            copy them from <dir>: the folder that holds metronic-tailwind-react-starter-kit,
//                                  metronic-tailwind-react-demos and metronic-tailwind-react-concepts
//   pnpm metronic --check          are they all in place? (pnpm dev and pnpm build run this first)
//   pnpm metronic --record <dir>   after changing one of them, or adding one to the list as { "path", "from" }:
//                                  record the edits against Metronic's file
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const listFile = join(root, "scripts", "metronic.json");
const list = JSON.parse(readFileSync(listFile, "utf8"));
const sha1 = (buf) => createHash("sha1").update(buf).digest("hex");
const inRepo = (p) => join(root, ...p.split("/"));
const inMetronic = (dir, p) => join(dir, ...p.split("/"));
const lines = (buf) => buf.toString("utf8").split("\n");

/** Sobek's changes to a file as [line, lines removed, lines added] against Metronic's lines: none of Metronic's text. */
function edits(a, b) {
	const n = a.length;
	const m = b.length;
	const w = m + 1;
	const lcs = new Uint32Array((n + 1) * w);
	for (let i = n - 1; i >= 0; i--) {
		for (let j = m - 1; j >= 0; j--) lcs[i * w + j] = a[i] === b[j] ? lcs[(i + 1) * w + j + 1] + 1 : Math.max(lcs[(i + 1) * w + j], lcs[i * w + j + 1]);
	}
	const out = [];
	let i = 0;
	let j = 0;
	let op = null;
	while (i < n || j < m) {
		if (i < n && j < m && a[i] === b[j]) {
			if (op) out.push(op);
			op = null;
			i++;
			j++;
		} else if (j < m && (i === n || lcs[i * w + j + 1] >= lcs[(i + 1) * w + j])) {
			op ??= [i, 0, []];
			op[2].push(b[j]);
			j++;
		} else {
			op ??= [i, 0, []];
			op[1]++;
			i++;
		}
	}
	if (op) out.push(op);
	return out;
}

function apply(buf, ops) {
	const l = lines(buf);
	for (const [at, del, add] of [...ops].reverse()) l.splice(at, del, ...add);
	return Buffer.from(l.join("\n"), "utf8");
}

const [flag, dirArg] = process.argv.slice(2);
const mode = flag === "--record" ? "record" : flag && flag !== "--check" ? "copy" : "check";
const dir = mode === "copy" ? flag : dirArg;

if (mode === "check") {
	const off = list.files.filter((f) => !existsSync(inRepo(f.path)) || sha1(readFileSync(inRepo(f.path))) !== f.sha1);
	if (off.length) {
		console.error(`Metronic: ${off.length} of the ${list.files.length} files the screens use are missing or changed, ${off[0].path} first.`);
		console.error("Put them in place from your Metronic 9.5 download: pnpm metronic /path/to/metronic (see the README).");
		process.exit(1);
	}
} else {
	if (!dir || !existsSync(dir)) {
		console.error("Usage: pnpm metronic /path/to/metronic (the folder that holds metronic-tailwind-react-starter-kit)");
		process.exit(1);
	}
	let plain = 0;
	let edited = 0;
	for (const f of list.files) {
		if (mode === "record") {
			const src = f.from.map((p) => inMetronic(dir, p)).find((p) => existsSync(p));
			if (!src) throw new Error(`${f.path}: none of its Metronic files is in ${dir}`);
			const theirs = readFileSync(src);
			const ours = readFileSync(inRepo(f.path));
			delete f.fromSha1;
			delete f.edits;
			f.sha1 = sha1(ours);
			if (!theirs.equals(ours)) {
				f.from = [f.from.find((p) => inMetronic(dir, p) === src)];
				f.fromSha1 = sha1(theirs);
				f.edits = edits(lines(theirs), lines(ours));
				if (!apply(theirs, f.edits).equals(ours)) throw new Error(`${f.path}: its edits don't reproduce it`);
			}
		} else {
			const want = f.edits ? f.fromSha1 : f.sha1;
			const src = f.from.map((p) => inMetronic(dir, p)).find((p) => existsSync(p) && sha1(readFileSync(p)) === want);
			if (!src) throw new Error(`${f.path}: ${f.from[0]} is missing from ${dir}, or isn't Metronic 9.5's`);
			const out = f.edits ? apply(readFileSync(src), f.edits) : readFileSync(src);
			if (sha1(out) !== f.sha1) throw new Error(`${f.path}: Sobek's edits don't apply to this copy of Metronic`);
			mkdirSync(dirname(inRepo(f.path)), { recursive: true });
			writeFileSync(inRepo(f.path), out);
		}
		if (f.edits) edited++;
		else plain++;
	}
	if (mode === "record") writeFileSync(listFile, `${JSON.stringify(list, null, "\t")}\n`);
	console.log(`Metronic: ${plain} files as Metronic ships them and ${edited} with Sobek's edits, ${mode === "record" ? "recorded" : "in place"}.`);
}
