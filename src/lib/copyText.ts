// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// Over plain http on a LAN browsers don't provide navigator.clipboard; fall back to execCommand.
export async function copyText(text: string): Promise<boolean> {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		const t = document.createElement("textarea");
		t.value = text;
		t.setAttribute("readonly", "");
		t.style.position = "fixed";
		t.style.opacity = "0";
		document.body.appendChild(t);
		t.focus();
		t.select();
		const ok = document.execCommand("copy");
		t.remove();
		return ok;
	}
}
