// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { BRAND } from "@/brand";
import { cn } from "@/lib/utils";

// The Sobek logo: SOBEK set in Inter SemiBold, tracked, with "Agentic CRM" in small grey caps under it.
// Approved 2026-11-19. A licensed white-label install (NEXT_PUBLIC_BRAND_NAME set to another name) shows its name.

export const isSobek = () => BRAND.name.trim().toLowerCase() === "sobek";

/** The logo. `size` is the wordmark's cap height in px; the subtitle scales with it. */
export function Logo({ size = 16, className = "" }: { size?: number; className?: string }) {
	if (!isSobek()) return <span className={cn("inline-flex flex-col items-start leading-none text-[15px] font-semibold tracking-[-0.01em]", className)}>{BRAND.name}</span>;
	return (
		<span className={cn("inline-flex flex-col items-start leading-none", className)} role="img" aria-label={`${BRAND.name}, Agentic CRM`} style={{ gap: Math.max(3, Math.round(size * 0.32)) }}>
			{/* Inter's cap height is about 0.73 of its size. */}
			<span className="font-semibold tracking-[0.07em] leading-[0.73] pt-[0.01em] whitespace-nowrap" style={{ fontSize: Math.round((size / 0.73) * 10) / 10 }}>
				SOBEK
			</span>
			<span className="font-semibold tracking-[0.16em] uppercase leading-none whitespace-nowrap text-muted-foreground" style={{ fontSize: Math.max(8.5, Math.round(size * 0.5 * 10) / 10) }}>
				Agentic CRM
			</span>
		</span>
	);
}
