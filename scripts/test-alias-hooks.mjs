// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { statSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const src = fileURLToPath(new URL('../src/', import.meta.url));

function isFile(path) {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

const serverOnly = fileURLToPath(new URL('../node_modules/server-only/empty.js', import.meta.url));

export async function resolve(specifier, context, next) {
  // server-only throws outside React Server Components; the package ships this stub for them.
  if (specifier === 'server-only') return next(pathToFileURL(serverOnly).href, context);
  // Sobek's own files import siblings without an extension (`./db`).
  if (specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier) && context.parentURL?.startsWith(pathToFileURL(src).href)) {
    const base = fileURLToPath(new URL(specifier, context.parentURL));
    for (const candidate of [`${base}.ts`, `${base}/index.ts`]) {
      if (isFile(candidate)) return next(pathToFileURL(candidate).href, context);
    }
  }
  if (specifier.startsWith('@/')) {
    const rest = specifier.slice(2);
    for (const candidate of [`${rest}`, `${rest}.ts`, `${rest}/index.ts`]) {
      if (isFile(src + candidate)) return next(pathToFileURL(src + candidate).href, context);
    }
  }
  return next(specifier, context);
}
