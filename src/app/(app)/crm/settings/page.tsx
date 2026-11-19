// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { headers } from "next/headers";
import { BRAND, title } from "@/brand";
import { Settings, type SettingsData } from "@/components/crm/Settings";
import { queueSize } from "@/lib/intel/store";
import { baseUrl, connections } from "@/lib/oauth";
import { assistantSettings, EFFORTS, GUIDE_KEYS, guideText, profileBlank, providerInfos } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata = { title: title("Settings") };

const TABS = ["connect", "profile", "playbook", "pitch", "assistant", "brand"] as const;

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
	const { tab } = await searchParams;
	const base = baseUrl(await headers());
	const q = queueSize();
	const s = assistantSettings();
	const data: SettingsData = {
		tab: TABS.includes(tab as (typeof TABS)[number]) ? (tab as SettingsData["tab"]) : "connect",
		publicUrl: process.env.PUBLIC_URL ? process.env.PUBLIC_URL.replace(/\/+$/, "") : null,
		base,
		local: /^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(base),
		apiToken: process.env.API_TOKEN && process.env.API_TOKEN.length >= 32 ? process.env.API_TOKEN : null,
		connections: connections(),
		worker: { seen: q.workerSeen, queued: q.queued },
		guide: Object.fromEntries(GUIDE_KEYS.map((k) => [k, guideText(k)])) as SettingsData["guide"],
		profileBlank: profileBlank(),
		assistant: { provider: s.provider, effort: s.effort, web: s.web, providers: providerInfos(), efforts: [...EFFORTS] },
		brand: [
			["Product name", "NEXT_PUBLIC_BRAND_NAME", BRAND.name],
			["Owner name", "NEXT_PUBLIC_OWNER_NAME", BRAND.owner],
			["Assistant name", "NEXT_PUBLIC_AGENT_NAME", BRAND.agent],
			["Currency", "NEXT_PUBLIC_CURRENCY", BRAND.currency],
			["Report name", "REPORT_BRAND", process.env.REPORT_BRAND || BRAND.name],
			["Public address", "PUBLIC_URL", process.env.PUBLIC_URL || ""],
		],
	};
	return <Settings key={data.tab} d={data} />;
}
