// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import type { CrmRecord } from "@/lib/crmTypes";
import { Icon } from "@/components/Icon";

const OUT = ["Sent", "No answer", "Replied", "Approved", "Rejected"];
const ANSWERED = ["Replied", "Approved", "Rejected"];

const tally = (rows: CrmRecord[]) => {
	const of = (s: string) => rows.filter((r) => r.data.status === s).length;
	const sent = rows.filter((r) => OUT.includes(String(r.data.status))).length;
	const answered = rows.filter((r) => ANSWERED.includes(String(r.data.status))).length;
	return { sent, noAnswer: of("No answer"), replied: of("Replied"), approved: of("Approved"), rejected: of("Rejected"), answerRate: sent ? Math.round((answered / sent) * 100) : null, winRate: sent ? Math.round((of("Approved") / sent) * 100) : null };
};
const pct = (v: number | null) => (v === null ? "–" : `${v}%`);

function Breakdown({ title, rows, by }: { title: string; rows: CrmRecord[]; by: string }) {
	const groups = new Map<string, CrmRecord[]>();
	for (const r of rows) {
		const k = String(r.data[by] ?? "").trim() || "None";
		groups.set(k, [...(groups.get(k) ?? []), r]);
	}
	const list = [...groups.entries()].map(([k, g]) => ({ k, total: g.length, ...tally(g) })).sort((a, b) => b.sent - a.sent || b.total - a.total);
	return (
		<div className="os-t">
			<table>
				<thead>
					<tr>
						<th>{title}</th>
						<th>Made</th>
						<th>Sent</th>
						<th>No answer</th>
						<th>Replied</th>
						<th>Approved</th>
						<th>Rejected</th>
						<th>Answer rate</th>
						<th>Approval rate</th>
					</tr>
				</thead>
				<tbody>
					{list.map((x) => (
						<tr key={x.k}>
							<td>{x.k}</td>
							<td className="num">{x.total}</td>
							<td className="num">{x.sent}</td>
							<td className="num">{x.noAnswer}</td>
							<td className="num">{x.replied}</td>
							<td className="num">{x.approved}</td>
							<td className="num">{x.rejected}</td>
							<td className="num">{pct(x.answerRate)}</td>
							<td className="num">{pct(x.winRate)}</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

/** What is working: how the offerings that went out did, overall and by type and niche. */
export function OfferingStats({ records }: { records: CrmRecord[] }) {
	const t = tally(records);
	const tiles: [string, string | number][] = [
		["Sent", t.sent],
		["No answer", t.noAnswer],
		["Replied", t.replied],
		["Approved", t.approved],
		["Rejected", t.rejected],
		["Answer rate", pct(t.answerRate)],
		["Approval rate", pct(t.winRate)],
	];
	return (
		<div className="os">
			<div className="os-tiles">
				{tiles.map(([l, v]) => (
					<div key={l}>
						<b className="num">{v}</b>
						<span>{l}</span>
					</div>
				))}
			</div>
			{records.length ? (
				<details className="os-more">
					<summary>
						<Icon name="chevron_right" />
						What&apos;s working
					</summary>
					<Breakdown title="Type" rows={records} by="type" />
					<Breakdown title="Niche" rows={records} by="industry" />
				</details>
			) : null}
		</div>
	);
}
