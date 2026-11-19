// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
/** A Material Symbols Outlined icon. fill is only for marks where filled is the meaning, such as rating stars. */
export function Ms({ name, fill, className = "" }: { name: string; fill?: boolean; className?: string }) {
	return (
		<span className={`material-symbols-outlined msi ${fill ? "fl" : ""} ${className}`} aria-hidden="true">
			{name}
		</span>
	);
}
