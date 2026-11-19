// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { faFacebook, faInstagram, faLinkedin, faTiktok, faXTwitter, faYoutube } from "@fortawesome/free-brands-svg-icons";

const BRANDS = { linkedin: faLinkedin, instagram: faInstagram, facebook: faFacebook, tiktok: faTiktok, x: faXTwitter, youtube: faYoutube };

/** A Material Symbols Outlined glyph, or a brand logo ("brand:linkedin") from Font Awesome. Sized by font-size like text. */
export function Icon({ name, className = "", style, title }: { name: string; className?: string; style?: React.CSSProperties; title?: string }) {
	if (name.startsWith("brand:")) {
		const icon = BRANDS[name.slice(6) as keyof typeof BRANDS];
		if (icon) {
			const [w, h, , , path] = icon.icon;
			return (
				<i className={`ic brand ${className}`} style={style} title={title} aria-hidden="true">
					<svg viewBox={`0 0 ${w} ${h}`} width="1em" height="1em" fill="currentColor">
						<path d={String(path)} />
					</svg>
				</i>
			);
		}
	}
	return (
		<i className={`ic material-symbols-outlined ${className}`} style={style} title={title} aria-hidden="true">
			{name}
		</i>
	);
}
