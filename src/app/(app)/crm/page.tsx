// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { title as pageTitle } from "@/brand";
import Link from "next/link";
import { labelsFor, listRecords, nicheIds } from "@/lib/crm";
import { currentNiche } from "@/lib/crmScope";
import { fieldOf, fmtDate, fmtMoney, isClosed, MODULES, subtitle, type CrmRecord, type ModuleKey } from "@/lib/crmTypes";
import { dayKey } from "@/lib/day";
import { Icon } from "@/components/Icon";

export const dynamic = "force-dynamic";
export const metadata = { title: pageTitle("CRM") };

const DAY = 864e5;

function Bars({ module, field, rows, money }: { module: ModuleKey; field: string; rows: CrmRecord[]; money?: boolean }) {
	const f = fieldOf(module, field)!;
	const data = f.options!.map((o) => {
		const list = rows.filter((r) => r.data[field] === o.v);
		return { o, n: list.length, sum: list.reduce((a, r) => a + (Number(r.data.amount) || 0), 0) };
	});
	const max = Math.max(1, ...data.map((d) => (money ? d.sum : d.n)));
	return (
		<div className="bars">
			{data.map(({ o, n, sum }) => (
				<Link key={o.v} href={`/crm/${module}`} className={`bar ${n ? "" : "muted"}`}>
					<span className="n">{o.v}</span>
					<span className="t">
						<div style={{ width: `${((money ? sum : n) / max) * 100}%`, background: o.c }} />
					</span>
					<span className="val num">
						{money ? (
							<>
								<small>{n}</small>
								{fmtMoney(sum) || "$0"}
							</>
						) : (
							n
						)}
					</span>
				</Link>
			))}
		</div>
	);
}

function List({ rows, labels, right, empty }: { rows: CrmRecord[]; labels: ReturnType<typeof labelsFor>; right: (r: CrmRecord) => React.ReactNode; empty: string }) {
	if (!rows.length) return <div className="empty-note">{empty}</div>;
	return (
		<div className="mini">
			{rows.map((r) => (
				<Link key={r.id} href={`/crm/${r.module}/${r.id}`} className="mt">
					<Icon name={MODULES[r.module].icon} className="plogo" />
					<span className="t">
						{r.name}
						{subtitle(r, labels) ? <span className="msub"> {subtitle(r, labels)}</span> : null}
					</span>
					{right(r)}
				</Link>
			))}
		</div>
	);
}

export default async function CrmHome() {
	const niche = await currentNiche();
	const ids = niche ? nicheIds(niche) : null;
	const all = listRecords().filter((r) => !ids || ids.has(r.id));
	const labels = labelsFor(all);
	const by = (m: ModuleKey) => all.filter((r) => r.module === m);
	const now = Date.now();
	const today = dayKey();
	const leads = by("leads");
	const deals = by("deals");
	const messages = by("messages");
	const openDeals = deals.filter((d) => d.data.stage !== "Closed won" && d.data.stage !== "Closed lost");
	const monthStart = today.slice(0, 8) + "01";
	const won = deals.filter((d) => d.data.stage === "Closed won" && String(d.data.closingDate ?? dayKey(new Date(d.updatedAt))) >= monthStart);
	const sent30 = messages.filter((m) => (m.data.status === "Sent" || m.data.status === "Replied" || m.data.status === "No reply") && String(m.data.sentOn ?? "") >= dayKey(new Date(now - 30 * DAY)));
	const replied30 = sent30.filter((m) => m.data.status === "Replied");
	const tasks = by("tasks")
		.filter((t) => !isClosed(t))
		.sort((a, b) => String(a.data.due ?? "9999").localeCompare(String(b.data.due ?? "9999")));
	const meetings = by("meetings")
		.filter((m) => !isClosed(m))
		.sort((a, b) => String(a.data.from ?? "").localeCompare(String(b.data.from ?? "")));
	const drafts = messages.filter((m) => m.data.status === "Draft" || m.data.status === "Ready");
	const sum = (rs: CrmRecord[]) => rs.reduce((a, r) => a + (Number(r.data.amount) || 0), 0);

	const kpis = [
		{ l: "Leads", v: leads.length, d: `${leads.filter((r) => r.createdAt >= now - 7 * DAY).length} new this week` },
		{ l: "Ready to pitch", v: leads.filter((r) => r.data.status === "Ready to pitch").length, d: `${drafts.length} ${drafts.length === 1 ? "message" : "messages"} to send` },
		{ l: "Sent, 30 days", v: sent30.length, d: sent30.length ? `${Math.round((replied30.length / sent30.length) * 100)}% replied` : "No messages sent" },
		{ l: "Open pipeline", v: fmtMoney(sum(openDeals)) || "$0", d: `${openDeals.length} open ${openDeals.length === 1 ? "deal" : "deals"}` },
		{ l: "Won this month", v: fmtMoney(sum(won)) || "$0", d: `${won.length} ${won.length === 1 ? "deal" : "deals"}` },
	];

	return (
		<div className="scroll">
			<div className="kpis">
				{kpis.map((k) => (
					<div key={k.l} className="kpi">
						<div className="kpi-text">
							<div className="l">{k.l}</div>
							<div className="v num">{k.v}</div>
							<div className="d">{k.d}</div>
						</div>
					</div>
				))}
			</div>
			<div className="grid3 crm-home">
				<div>
					<div className="sec-h">
						<h2>Open tasks</h2>
						<div className="grow" />
						<Link className="linkbtn" href="/crm/tasks">
							All tasks <Icon name="chevron_right" />
						</Link>
					</div>
					<List
						rows={tasks.slice(0, 12)}
						labels={labels}
						empty="No open tasks"
						right={(r) => <span className={`due ${r.data.due && String(r.data.due) < today ? "late" : ""}`}>{r.data.due ? fmtDate(r.data.due) : "—"}</span>}
					/>
				</div>
				<div>
					<div className="sec-h">
						<h2>Messages to send</h2>
						<div className="grow" />
						<Link className="linkbtn" href="/crm/messages">
							All messages <Icon name="chevron_right" />
						</Link>
					</div>
					<List rows={drafts.slice(0, 12)} labels={labels} empty="Nothing waiting to send" right={(r) => <span className="tstat">{String(r.data.status)}</span>} />
				</div>
				<div>
					<div className="sec-h">
						<h2>Pipeline by stage</h2>
					</div>
					<Bars module="deals" field="stage" rows={deals} money />
				</div>
				<div>
					<div className="sec-h">
						<h2>Leads by status</h2>
					</div>
					<Bars module="leads" field="status" rows={leads} />
				</div>
				<div>
					<div className="sec-h">
						<h2>Recent leads</h2>
						<div className="grow" />
						<Link className="linkbtn" href="/crm/leads">
							All leads <Icon name="chevron_right" />
						</Link>
					</div>
					<List rows={leads.slice(0, 12)} labels={labels} empty="No leads yet" right={(r) => <span className="due">{fmtDate(r.createdAt)}</span>} />
				</div>
				<div>
					<div className="sec-h">
						<h2>Upcoming meetings</h2>
					</div>
					<List rows={meetings.slice(0, 12)} labels={labels} empty="No upcoming meetings" right={(r) => <span className="due wide">{fmtDate(r.data.from, true)}</span>} />
				</div>
			</div>
		</div>
	);
}
