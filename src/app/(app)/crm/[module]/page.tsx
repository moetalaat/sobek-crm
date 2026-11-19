// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { title as pageTitle } from "@/brand";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CrmList } from "@/components/crm/CrmList";
import { labelsFor, listRecords, nicheIds, touchedIds } from "@/lib/crm";
import { currentNiche } from "@/lib/crmScope";
import { isModule, MODULES } from "@/lib/crmTypes";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ module: string }> }) {
	const { module: m } = await params;
	return { title: pageTitle(isModule(m) ? MODULES[m].name : "CRM") };
}

export default async function CrmModulePage({ params }: { params: Promise<{ module: string }> }) {
	const { module } = await params;
	if (!isModule(module)) notFound();
	const niche = await currentNiche();
	const ids = niche ? nicheIds(niche) : null;
	const records = listRecords(module).filter((r) => !ids || ids.has(r.id));
	return (
		<Suspense>
			<CrmList key={module} module={module} records={records} labels={labelsFor(records)} touched={[...touchedIds()]} />
		</Suspense>
	);
}
