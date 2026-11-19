// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { cookies } from "next/headers";
import { Suspense } from "react";
import { ChatDock } from "@/components/crm/ChatDock";
import { ComposeHost } from "@/components/crm/Compose";
import { assistantReady, assistantSettings, providerInfos } from "@/lib/settings";
import { CrmNav } from "@/components/crm/CrmNav";
import { NavTracker, Toaster } from "@/components/crm/ux";
import { TopBar } from "@/components/TopBar";
import { counts, niches } from "@/lib/crm";
import { currentNiche } from "@/lib/crmScope";
import "./crm.css";

export const dynamic = "force-dynamic";

export default async function CrmLayout({ children }: { children: React.ReactNode }) {
	const niche = await currentNiche();
	// The sidebar as the icon rail (Ctrl+B or its toggle), remembered in a cookie so it renders that way at once.
	const rail = (await cookies()).get("crm_rail")?.value === "1";
	return (
		<>
			<Suspense>
				<NavTracker />
			</Suspense>
			<Toaster />
			<ComposeHost />
			<ChatDock providers={providerInfos()} current={assistantSettings().provider} ready={assistantReady()} />
			<div className={`crm ${rail ? "rail" : ""}`}>
				<CrmNav counts={counts(niche)} niches={niches()} niche={niche} />
				<div className="crm-col">
					<TopBar />
					<div className="crm-main">{children}</div>
				</div>
			</div>
		</>
	);
}
