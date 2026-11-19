// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { title as pageTitle } from "@/brand";
import { Suspense } from "react";
import { CrmPipeline, type PipeCard } from "@/components/crm/CrmPipeline";
import { hasOffering, listRecords, nicheIds } from "@/lib/crm";
import { currentNiche } from "@/lib/crmScope";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: pageTitle("Pipeline") };

export default async function PipelinePage() {
	const niche = await currentNiche();
	const ids = niche ? nicheIds(niche) : null;
	const leads = listRecords("leads").filter((r) => !ids || ids.has(r.id));
	const msgs = listRecords("messages");
	const made = listRecords("offerings");
	const findings = new Map((db().prepare("SELECT record_id AS id, COUNT(*) AS n FROM crm_notes WHERE kind = 'finding' GROUP BY record_id").all() as { id: number; n: number }[]).map((r) => [r.id, r.n]));
	const cards: PipeCard[] = leads.map((l) => {
		const mine = msgs.filter((m) => m.data.related === l.id);
		return {
			id: l.id,
			name: l.name,
			status: (l.data.status as string) ?? "New",
			city: [l.data.city, l.data.country].filter(Boolean).join(", "),
			niche: (l.data.industry as string) ?? "",
			rating: (l.data.googleRating as number) ?? null,
			reviews: (l.data.googleReviews as number) ?? null,
			tags: (l.data.tags as string) ?? "",
			channels: l.data,
			offerings: [...new Set(made.filter((o) => o.data.related === l.id && o.data.status !== "Shelved").map((o) => String(o.data.type ?? "Offering")))],
			hasOffering: hasOffering(l.id),
			drafts: mine.filter((m) => m.data.status === "Draft" || m.data.status === "Ready").length,
			sent: mine.filter((m) => m.data.status === "Sent" || m.data.status === "No reply").length,
			replied: mine.some((m) => m.data.status === "Replied"),
			findings: findings.get(l.id) ?? 0,
			updatedAt: l.updatedAt,
		};
	});
	return (
		<Suspense>
			<CrmPipeline cards={cards} />
		</Suspense>
	);
}
