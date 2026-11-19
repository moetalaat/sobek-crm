// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
"use client";
import { faFacebook, faInstagram, faLinkedin, faTiktok, faXTwitter, faYoutube } from "@fortawesome/free-brands-svg-icons";
import { Ms } from "@/components/Ms";
import { leadChannels, type Channel, type Values } from "@/lib/crmTypes";

const BRAND = {
	linkedin: { icon: faLinkedin, colour: "#0A66C2" },
	instagram: { icon: faInstagram, colour: "#E4405F" },
	facebook: { icon: faFacebook, colour: "#1877F2" },
	tiktok: { icon: faTiktok, colour: "var(--ink)" },
	x: { icon: faXTwitter, colour: "var(--ink)" },
	youtube: { icon: faYoutube, colour: "#FF0000" },
};

function Glyph({ c }: { c: Channel }) {
	if (c.key === "email") return <Ms name="mail" />;
	if (c.key === "phone") return <Ms name="call" />;
	const { icon, colour } = BRAND[c.key as keyof typeof BRAND];
	const [w, h, , , path] = icon.icon;
	return (
		<svg viewBox={`0 0 ${w} ${h}`} width="15" height="15" fill={c.quiet ? "var(--muted)" : colour} aria-hidden="true">
			<path d={String(path)} />
		</svg>
	);
}

const title = (c: Channel) => [c.label, c.activity ? `activity: ${c.activity.toLowerCase()}` : null, c.best ? "best channel" : null].filter(Boolean).join(", ");

/** How a lead can be reached, best channel first. links makes each one open; a card is already a link, so it stays plain there. */
export function Channels({ data, links }: { data: Values; links?: boolean }) {
	const list = leadChannels(data);
	if (!list.length) return null;
	return (
		<div className={`pch ${links ? "go" : ""}`}>
			{list.map((c) =>
				links ? (
					<a key={c.key} href={c.href} target={c.key === "email" || c.key === "phone" ? undefined : "_blank"} rel="noreferrer" title={title(c)} aria-label={title(c)} className={c.quiet ? "quiet" : ""}>
						<Glyph c={c} />
					</a>
				) : (
					<span key={c.key} title={title(c)} className={c.quiet ? "quiet" : ""}>
						<Glyph c={c} />
					</span>
				),
			)}
		</div>
	);
}
