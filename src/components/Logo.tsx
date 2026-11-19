// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { BRAND } from "@/brand";

// The Sobek logo: SOBEK set in Inter SemiBold, tracked, with "Agentic CRM" in small grey caps under it.
// Approved 2026-11-19. A licensed white-label install (NEXT_PUBLIC_BRAND_NAME set to another name) shows its name.

export const isSobek = () => BRAND.name.trim().toLowerCase() === "sobek";

/** The logo. `size` is the wordmark's cap height in px; the subtitle scales with it. */
export function Logo({ size = 16, className = "" }: { size?: number; className?: string }) {
	if (!isSobek()) return <span className={`logo logo-text ${className}`}>{BRAND.name}</span>;
	return (
		<span className={`logo ${className}`} role="img" aria-label={`${BRAND.name}, Agentic CRM`} style={{ gap: Math.max(3, Math.round(size * 0.32)) }}>
			{/* Inter's cap height is about 0.73 of its size. */}
			<span className="logo-word" style={{ fontSize: Math.round((size / 0.73) * 10) / 10 }}>
				SOBEK
			</span>
			<span className="logo-sub" style={{ fontSize: Math.max(8.5, Math.round(size * 0.5 * 10) / 10) }}>
				Agentic CRM
			</span>
		</span>
	);
}
