// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
"use client";
import { Icon } from "@/components/Icon";
import { CrmSearch, RailToggle } from "@/components/crm/CrmNav";

// Flip to the opposite of what's showing now and remember it (cookie, so the server renders it with no flash).
function toggleTheme() {
	const root = document.documentElement;
	const now = root.dataset.theme ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
	const next = now === "dark" ? "light" : "dark";
	root.dataset.theme = next;
	document.cookie = `crm_theme=${next}; path=/; max-age=31536000; samesite=lax`;
}

export function TopBar() {
	return (
		<div className="top">
			{/* While the sidebar is the icon rail, its toggle starts the top bar (CSS shows it then). */}
			<RailToggle className="top-tg" />
			<CrmSearch />
			<div className="grow" />
			<button className="ib theme-tg" onClick={toggleTheme} aria-label="Switch light or dark" title="Light / dark">
				<Icon name="dark_mode" className="tg-to-dark" />
				<Icon name="light_mode" className="tg-to-light" />
			</button>
			<form method="post" action="/api/logout">
				<button className="ib" type="submit" aria-label="Sign out" title="Sign out">
					<Icon name="logout" />
				</button>
			</form>
		</div>
	);
}
