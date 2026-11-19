// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { BRAND, title } from "@/brand";
import { Logo } from "@/components/Logo";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";
import { AUTH_PARAMS, backTo, checkAuthRequest, readAuthParams } from "@/lib/oauthRequest";

export const dynamic = "force-dynamic";
export const metadata = { title: title("Connect") };

// The owner approves a connector here: with the app password, or with one click when already signed in.
export default async function Authorize({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
	const sp = await searchParams;
	const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
	const p = readAuthParams(one);
	const r = checkAuthRequest(p);
	if ("error" in r)
		return (
			<div className="login">
				<h1 aria-label={BRAND.name}>
					<Logo size={18} />
				</h1>
				<span className="e">{r.error}</span>
			</div>
		);
	if (r.problem) redirect(backTo(r.redirectUri, { error: r.problem, state: p.state }));
	const signedIn = await isValidSession((await cookies()).get(SESSION_COOKIE)?.value);
	const wait = Number(one("wait") ?? 0);
	return (
		<form className="login" method="post" action="/oauth/approve">
			<div className="login-logo">
				<Logo size={18} />
			</div>
			<h1>{`Connect ${r.client.client_name || "this app"}`}</h1>
			{AUTH_PARAMS.map((k) => (p[k] ? <input key={k} type="hidden" name={k} value={p[k]} /> : null))}
			{signedIn ? null : <input type="password" name="password" placeholder={`${BRAND.name} password`} autoFocus autoComplete="current-password" />}
			{one("error") ? <span className="e">{wait ? `Too many attempts. Try again in ${Math.ceil(wait / 60)} min.` : "Wrong password"}</span> : null}
			<button className="btn primary" type="submit" name="decision" value="allow">
				Allow
			</button>
			<button className="btn" type="submit" name="decision" value="deny">
				Cancel
			</button>
		</form>
	);
}
