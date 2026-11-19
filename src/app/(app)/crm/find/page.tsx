// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { title as pageTitle } from "@/brand";
import { Suspense } from "react";
import { CrmFind } from "@/components/crm/CrmFind";
import { inCrm, listSearches } from "@/lib/intel/searches";
import { queueSize } from "@/lib/intel/store";

export const dynamic = "force-dynamic";
export const metadata = { title: pageTitle("Find businesses") };

export default function FindPage() {
	const searches = listSearches().map((s) => ({ ...s, inCrm: inCrm(s) }));
	return (
		<Suspense>
			<CrmFind initial={searches} queue={queueSize()} />
		</Suspense>
	);
}
