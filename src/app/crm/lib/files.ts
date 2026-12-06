// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import type { CrmFile } from '@/lib/crmTypes';

// The file rows of the Offering and Files cards (checklist C11): the kind of a file, its icon and its meta line.

export type FileKind = 'link' | 'pdf' | 'image' | 'doc' | 'sheet' | 'csv' | 'slides' | 'zip' | 'video' | 'other';

/** The server's limit per file (MAX_FILE in src/lib/crmFiles.ts). */
export const MAX_FILE = 25 * 1024 * 1024;

export const FILE_ICONS: Record<Exclude<FileKind, 'link'>, string> = {
  pdf: '/media/file-types/pdf.svg',
  image: '/media/file-types/image.svg',
  doc: '/media/file-types/doc.svg',
  sheet: '/media/file-types/excel.svg',
  csv: '/media/file-types/excel.svg',
  slides: '/media/file-types/ppt.svg',
  zip: '/media/file-types/iso.svg',
  video: '/media/file-types/video.svg',
  other: '/media/file-types/text.svg',
};

const BY_EXT: Record<string, Exclude<FileKind, 'link' | 'other'>> = {
  pdf: 'pdf',
  png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image', svg: 'image', avif: 'image', bmp: 'image',
  doc: 'doc', docx: 'doc', odt: 'doc', rtf: 'doc',
  xls: 'sheet', xlsx: 'sheet', ods: 'sheet',
  csv: 'csv',
  ppt: 'slides', pptx: 'slides', odp: 'slides', key: 'slides',
  zip: 'zip', rar: 'zip', '7z': 'zip', gz: 'zip', tar: 'zip',
  mp4: 'video', mov: 'video', webm: 'video', avi: 'video', mkv: 'video', m4v: 'video',
};

function byMime(mime: string): FileKind | null {
  const m = mime.toLowerCase();
  if (m === 'application/pdf') return 'pdf';
  if (m.startsWith('image/')) return 'image';
  if (m.startsWith('video/')) return 'video';
  if (m === 'text/csv') return 'csv';
  if (m.includes('spreadsheet') || m === 'application/vnd.ms-excel') return 'sheet';
  if (m.includes('presentation') || m === 'application/vnd.ms-powerpoint') return 'slides';
  if (m.includes('wordprocessing') || m === 'application/msword') return 'doc';
  if (m === 'application/zip' || m.includes('x-zip') || m.includes('x-rar') || m.includes('x-7z') || m === 'application/gzip') return 'zip';
  return null;
}

/** By the mime type, then by the extension. */
export function fileKind(f: Pick<CrmFile, 'kind' | 'name'> & { mime?: string | null }): FileKind {
  if (f.kind === 'link') return 'link';
  const mime = f.mime ? byMime(f.mime) : null;
  if (mime) return mime;
  const dot = f.name.lastIndexOf('.');
  return (dot >= 0 && BY_EXT[f.name.slice(dot + 1).toLowerCase()]) || 'other';
}

/** A link's host; otherwise the size as "n B", "n KB" or "n.n MB". */
export function fileMeta(f: Pick<CrmFile, 'kind'> & { url?: string | null; size?: number | null }): string {
  if (f.kind === 'link') {
    const url = f.url ?? '';
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch {
      return url;
    }
  }
  const n = f.size;
  if (n == null) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/** The files that fit the server's limit, and the message for those that don't ("<name> is over 25 MB", joined with ". "). */
export function oversize<T extends { name: string; size: number }>(files: T[]): { ok: T[]; message: string } {
  const ok: T[] = [];
  const refused: string[] = [];
  for (const f of files) {
    if (f.size > MAX_FILE) refused.push(`${f.name} is over 25 MB`);
    else ok.push(f);
  }
  return { ok, message: refused.join('. ') };
}
