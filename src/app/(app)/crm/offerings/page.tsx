// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { title as pageTitle } from "@/brand";
import { Suspense } from "react";
import { CrmList } from "@/components/crm/CrmList";
import { OfferingStats } from "@/components/crm/OfferingStats";
import { labelsFor, listRecords, nicheIds, touchedIds } from "@/lib/crm";
import { currentNiche } from "@/lib/crmScope";

export const dynamic = "force-dynamic";
export const metadata = { title: pageTitle("Offerings") };

export default async function OfferingsPage() {
	const niche = await currentNiche();
	const ids = niche ? nicheIds(niche) : null;
	const records = listRecords("offerings").filter((r) => !ids || ids.has(r.id));
	return (
		<Suspense>
			<CrmList module="offerings" records={records} labels={labelsFor(records)} touched={[...touchedIds()]} top={<OfferingStats records={records} />} />
		</Suspense>
	);
}
