// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

const config = [
	...compat.extends("next/core-web-vitals", "next/typescript"),
	{ ignores: [".next/**", "node_modules/**", "design-preview/**", "data/**", "next-env.d.ts"] },
	{ rules: { "@next/next/no-img-element": "off", "react/no-unescaped-entities": "off" } },
];

export default config;
