// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { title as pageTitle } from "@/brand";
import { Suspense } from "react";
import { CrmActivity } from "@/components/crm/CrmActivity";
import { nicheIds } from "@/lib/crm";
import { activityActors, listActivity } from "@/lib/crmLog";
import { currentNiche } from "@/lib/crmScope";

export const dynamic = "force-dynamic";
export const metadata = { title: pageTitle("Activity") };

export default async function CrmActivityPage() {
	const niche = await currentNiche();
	const ids = niche ? nicheIds(niche) : undefined;
	return (
		<Suspense>
			<CrmActivity key={niche ?? "all"} initial={listActivity({ limit: 100, ids })} actors={activityActors()} />
		</Suspense>
	);
}
