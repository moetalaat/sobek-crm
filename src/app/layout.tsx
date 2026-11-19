// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { cookies } from "next/headers";
import "material-symbols/outlined.css";
import "./globals.css";
import { BRAND } from "@/brand";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = { title: BRAND.name };

// Full-bleed on phones with a notch; edge-pinned bars pad themselves with env(safe-area-inset-*).
export const viewport: Viewport = {
	width: "device-width",
	initialScale: 1,
	viewportFit: "cover",
	themeColor: [
		{ media: "(prefers-color-scheme: light)", color: "#ffffff" },
		{ media: "(prefers-color-scheme: dark)", color: "#111111" },
	],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
	// The light/dark choice from the top bar toggle; no cookie means follow the system setting.
	const t = (await cookies()).get("crm_theme")?.value;
	const theme = t === "light" || t === "dark" ? t : undefined;
	return (
		<html lang="en" className={inter.variable} data-theme={theme}>
			<body suppressHydrationWarning>{children}</body>
		</html>
	);
}
