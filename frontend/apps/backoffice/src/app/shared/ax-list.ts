/**
 * Helpers of the lists drawn in the « États de réalisation » design (class "ax"): Préinscriptions, Étudiants,
 * Inscriptions. Selection, pages and CSV work the same on each.
 */

/** "3 étudiants", "1 étudiant". */
export const plural = (n: number, word: string, many = word + 's'): string => `${n} ${n > 1 ? many : word}`;

/** Two letters for the circle: first letter of the first name and of the last name. */
export function initialsOf(firstName: string | null | undefined, lastName: string | null | undefined): string {
  return ((firstName?.trim()[0] ?? '') + (lastName?.trim()[0] ?? '')).toUpperCase() || '?';
}

/** One of the five avatar colours, always the same for the same text. */
export function avatarOf(text: string): string {
  let hash = 0;
  for (const c of text) {
    hash = (hash * 31 + c.charCodeAt(0)) | 0;
  }
  return `av-${Math.abs(hash) % 5}`;
}

/** The page buttons around the current one (1 … 4 5 6 … 20), 0 standing for a gap. */
export function pageWindow(current: number, count: number): number[] {
  if (count <= 7) {
    return Array.from({ length: count }, (_, i) => i + 1);
  }
  const pages = new Set([1, count, current - 1, current, current + 1]);
  const list = [...pages].filter((p) => p >= 1 && p <= count).sort((a, b) => a - b);
  const out: number[] = [];
  list.forEach((p, i) => {
    if (i > 0 && p - list[i - 1] > 1) {
      out.push(0);
    }
    out.push(p);
  });
  return out;
}

/** Downloads rows as a CSV file Excel opens in French (semicolons, BOM, decimal comma). */
export function downloadCsv(fileName: string, head: string[], rows: (string | number | null | undefined)[][]): void {
  const cell = (v: string | number | null | undefined): string => {
    const text = typeof v === 'number' ? String(v).replace('.', ',') : (v ?? '');
    return /[;"\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const csv = [head, ...rows].map((r) => r.map(cell).join(';')).join('\r\n');
  const blob = new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

/** "2 déc. 2026" from an ISO date or instant. */
export function shortDate(value: string | null | undefined): string {
  if (!value) {
    return '—';
  }
  const date = new Date(value.length === 10 ? value + 'T00:00:00' : value);
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Today as YYYY-MM-DD, for date fields and file names. */
export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** SVG paths of the few icons the ax lists draw themselves. */
export const AX_ICON = {
  check: 'M20 6 9 17l-5-5',
  dash: 'M7 12h10',
  close: 'M18 6 6 18M6 6l12 12',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  filter: 'M3 5h18l-7 8v6l-4 2v-8z',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  chevron: 'm6 9 6 6 6-6',
  left: 'm15 18-6-6 6-6',
  right: 'm9 18 6-6-6-6',
  inbox: 'M4 13h4l2 3h4l2-3h4M4 13l2-8h12l2 8v6H4z',
  clock: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  approve: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM8 12l3 3 5-6',
  refuse: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM9 9l6 6M15 9l-6 6',
  users:
    'M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 20v-2a4 4 0 0 0-3-3.9M16 2.1a4 4 0 0 1 0 7.8',
  lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',
  unlock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 7.5-2',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  wallet: 'M3 7h15a3 3 0 0 1 3 3v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 7l12-3v3M16 14h2',
  move: 'M4 12h16M14 6l6 6-6 6',
  plus: 'M12 5v14M5 12h14',
  undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
};

/** The tracks of a grid-template-columns value, the spaces inside minmax() kept. */
export function gridTracks(cols: string): string[] {
  const tracks: string[] = [];
  let depth = 0;
  let current = '';
  for (const ch of cols.trim()) {
    depth += ch === '(' ? 1 : ch === ')' ? -1 : 0;
    if (ch === ' ' && depth === 0) {
      if (current) {
        tracks.push(current);
      }
      current = '';
    } else {
      current += ch;
    }
  }
  if (current) {
    tracks.push(current);
  }
  return tracks;
}

/**
 * The columns chosen in an « ax » table (a grid: check box, one track per column key, actions): its tracks without
 * the hidden columns, and their positions among the grid's children (for `data-hide`, styled in shadcn-theme.scss).
 */
export function columnLayout(cols: string, keys: string[], visible: string[]): { cols: string; hide: string } {
  const tracks = gridTracks(cols);
  const kept = [tracks[0], ...keys.flatMap((k, i) => (visible.includes(k) ? [tracks[i + 1]] : [])), tracks[tracks.length - 1]];
  const hide = keys.flatMap((k, i) => (visible.includes(k) ? [] : [String(i + 2)])).join(' ');
  return { cols: kept.join(' '), hide };
}
