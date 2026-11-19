// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { title as pageTitle } from "@/brand";
import { notFound } from "next/navigation";
import { CrmRecordView } from "@/components/crm/CrmRecordView";
import { clean, detail, getRecord } from "@/lib/crm";
import { fieldsOf, isModule, MODULES, type Labels } from "@/lib/crmTypes";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ module: string; id: string }> }) {
	const { module: m, id } = await params;
	if (!isModule(m)) return { title: pageTitle("CRM") };
	if (id === "new") return { title: pageTitle(`New ${MODULES[m].single.toLowerCase()}`) };
	return { title: pageTitle(getRecord(Number(id))?.name ?? MODULES[m].single) };
}

type Props = { params: Promise<{ module: string; id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function CrmRecordPage({ params, searchParams }: Props) {
	const { module, id } = await params;
	if (!isModule(module)) notFound();
	if (id === "new") {
		// Query params prefill fields (?related=12&channel=Email, clone passes every field).
		const sp = await searchParams;
		const keys = new Set(fieldsOf(module).map((f) => f.key));
		const raw = Object.fromEntries(Object.entries(sp).filter(([k, v]) => keys.has(k) && typeof v === "string" && v !== "")) as Record<string, string>;
		const { data } = clean(module, raw);
		const valid = Object.fromEntries(Object.entries(data).filter(([k]) => !clean(module, { [k]: raw[k] }).errors.length));
		const labels: Labels = {};
		for (const v of Object.values(valid)) {
			if (typeof v !== "number") continue;
			const r = getRecord(v);
			if (r) labels[v] = { name: r.name, module: r.module };
		}
		return <CrmRecordView key="new" module={module} detail={null} prefill={valid} prefillLabels={labels} />;
	}
	const d = detail(Number(id));
	if (!d || d.record.module !== module) notFound();
	return <CrmRecordView key={id} module={module} detail={d} />;
}
