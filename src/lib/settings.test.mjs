// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// node --test src/lib/settings.test.mjs
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";

// A throwaway database, so the test never touches data/crm.db.
process.env.DB_PATH = path.join(mkdtempSync(path.join(tmpdir(), "sobek-settings-")), "crm.db");

const { modelFor } = await import("@/lib/settings");
const { provider } = await import("@/lib/agent/providers");

const names = ["OPENAI_MODEL", "ANTHROPIC_MODEL", "ASSISTANT_MODEL"];
const saved = Object.fromEntries(names.map((n) => [n, process.env[n]]));
const reset = () => names.forEach((n) => delete process.env[n]);
after(() => {
	for (const n of names) {
		if (saved[n] === undefined) delete process.env[n];
		else process.env[n] = saved[n];
	}
});

test("an empty or blank model line counts as unset", () => {
	reset();
	process.env.OPENAI_MODEL = "";
	assert.equal(modelFor("openai"), provider("openai").defaultModel);
	process.env.OPENAI_MODEL = "   ";
	assert.equal(modelFor("openai"), provider("openai").defaultModel);
	process.env.OPENAI_MODEL = "gpt-x";
	assert.equal(modelFor("openai"), "gpt-x");
});

test("for Anthropic an empty ANTHROPIC_MODEL falls through to ASSISTANT_MODEL, then the default", () => {
	reset();
	process.env.ANTHROPIC_MODEL = "";
	process.env.ASSISTANT_MODEL = "";
	assert.equal(modelFor("anthropic"), provider("anthropic").defaultModel);
	process.env.ASSISTANT_MODEL = "claude-x";
	assert.equal(modelFor("anthropic"), "claude-x");
});
