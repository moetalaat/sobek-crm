// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { BRAND } from "@/brand";
import { Logo } from "@/components/Logo";

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string; wait?: string }> }) {
	const { error, wait } = await searchParams;
	return (
		<form className="login" method="post" action="/api/login">
			<h1 aria-label={BRAND.name}>
				<Logo size={24} />
			</h1>
			<input type="password" name="password" placeholder="Password" autoFocus autoComplete="current-password" />
			{error ? <span className="e">{wait ? `Too many attempts. Try again in ${Math.ceil(Number(wait) / 60)} min.` : "Wrong password"}</span> : null}
			<button className="btn primary" type="submit">
				Sign in
			</button>
		</form>
	);
}
