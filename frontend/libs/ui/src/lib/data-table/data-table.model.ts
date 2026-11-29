import { FilterValues } from '../filter-bar/filter-bar.model';

/** One column of an edu-data-table. */
export interface TableColumn {
  /** The row's field (a path like "person.lastName" works; a translated text gives its French version). Also the sort key sent to the server. */
  key: string;
  label: string;
  /** number: right-aligned; date: dd/MM/yyyy; badge: a status pill (see `labels` and `tones`). Text by default. */
  type?: 'text' | 'number' | 'date' | 'badge';
  sortable?: boolean;
  /** A CSS width for the column ("8rem", "20%"). */
  width?: string;
  /** For a badge: the label of each code (the enums' labels in @edu/core). The code itself otherwise. */
  labels?: Record<string, string>;
  /** For a badge: the colour of each code; grey otherwise. */
  tones?: Record<string, 'info' | 'success' | 'warning' | 'danger'>;
}

export interface TableSort {
  key: string;
  dir: 'asc' | 'desc';
}

/** What the table asks the server for: the page (from 0), its size and the sort. */
export interface TableQuery {
  page: number;
  size: number;
  sort: TableSort | null;
}

export const PAGE_SIZES = [25, 50, 100] as const;

/** The sort key of the built-in `#` column (the backend's record number). */
export const RECORD_NUMBER = 'recordNumber';

/** The next sort when a header is clicked: ascending, then descending, then none. */
export function nextSort(sort: TableSort | null, key: string): TableSort | null {
  if (sort?.key !== key) {
    return { key, dir: 'asc' };
  }
  return sort.dir === 'asc' ? { key, dir: 'desc' } : null;
}

/** « 1–25 sur 132 », or « 0 sur 0 ». */
export function pageRange(page: number, total: number, size: number): string {
  if (total === 0) {
    return '0 sur 0';
  }
  const from = page * size + 1;
  return `${from}–${Math.min(from + size - 1, total)} sur ${total}`;
}

/**
 * The query params of a list endpoint: `page`, `size`, `sort=key,asc|desc`, `q` and one param per filter in use
 * (named like the FilterField keys). Pass them to ApiService.get():
 *
 *   this.api.get<PageResponse<Row>>('/scolarite/classes', listParams(query(), filters()))
 */
export function listParams(query: TableQuery, filters: FilterValues = {}): Record<string, string | number> {
  const params: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(filters)) {
    if (value?.trim()) {
      params[key] = value.trim();
    }
  }
  params['page'] = query.page;
  params['size'] = query.size;
  if (query.sort) {
    params['sort'] = `${query.sort.key},${query.sort.dir}`;
  }
  return params;
}
