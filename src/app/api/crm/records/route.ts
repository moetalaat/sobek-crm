// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { NextResponse, type NextRequest } from "next/server";
import { createRecord, deleteRecords, duplicates, labelsFor, listRecords, updateRecord } from "@/lib/crm";
import { isModule } from "@/lib/crmTypes";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
	const m = req.nextUrl.searchParams.get("module");
	const records = listRecords(isModule(m) ? m : undefined);
	return NextResponse.json({ records, labels: labelsFor(records) });
}

/** { module, data } creates a record. */
export async function POST(req: NextRequest) {
	const body = (await req.json().catch(() => ({}))) as { module?: string; data?: Record<string, unknown> };
	if (!isModule(body.module)) return NextResponse.json({ errors: ["Unknown module"] }, { status: 400 });
	const r = createRecord(body.module, body.data ?? {});
	if (!r.record) return NextResponse.json({ errors: r.errors }, { status: 400 });
	return NextResponse.json({ record: r.record, duplicates: duplicates(body.module, r.record.data, r.record.id).map((d) => ({ id: d.id, name: d.name, module: d.module })) });
}

/** Bulk: { ids, patch } updates, { ids, delete: true } deletes. */
export async function PATCH(req: NextRequest) {
	const body = (await req.json().catch(() => ({}))) as { ids?: number[]; patch?: Record<string, unknown>; delete?: boolean };
	const ids = (body.ids ?? []).map(Number).filter(Number.isFinite);
	const errors: string[] = [];
	if (body.delete) deleteRecords(ids);
	else if (body.patch) for (const id of ids) errors.push(...updateRecord(id, body.patch).errors);
	return NextResponse.json({ ok: !errors.length, errors: [...new Set(errors)] });
}
