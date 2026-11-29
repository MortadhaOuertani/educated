/** One column a table can be filtered on. */
export interface FilterField {
  key: string;
  label: string;
  /** text (contains), select (equals one of `options`), date (that day, ISO "2026-11-22"). Text by default. */
  type?: 'text' | 'select' | 'date';
  options?: FilterOption[];
}

export interface FilterOption {
  value: string;
  label: string;
}

/** What is typed in each filter, by field key; `q` is the search over every field. */
export type FilterValues = Record<string, string>;

/** Lower case and without accents, so "creneau" finds "Créneau". */
function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

/** The options of a select filter, from a code → label map (the enums' labels in @edu/core). */
export function optionsOf(labels: Record<string, string>): FilterOption[] {
  return Object.entries(labels).map(([value, label]) => ({ value, label }));
}

/** The number of filters in use (the search included). */
export function activeFilters(values: FilterValues): number {
  return Object.values(values).filter((value) => value?.trim()).length;
}

/**
 * A row's value for a field key: "person.lastName" follows the path, and a translated text ({ fr, en, ar }) gives
 * its French version.
 */
export function valueAt(row: unknown, key: string): unknown {
  let value: unknown = row;
  for (const part of key.split('.')) {
    value = value === null || value === undefined ? undefined : (value as Record<string, unknown>)[part];
  }
  if (value && typeof value === 'object' && 'fr' in value) {
    return (value as { fr: unknown }).fr;
  }
  return value;
}

/**
 * The rows that match every filter. `valueOf` gives a row's value for a field key (a code for a select field);
 * by default valueAt().
 * The search `q` matches a row when one of its fields contains every typed word, select fields by their label.
 */
export function applyFilters<T>(
  rows: T[],
  fields: FilterField[],
  values: FilterValues,
  valueOf: (row: T, key: string) => unknown = valueAt,
): T[] {
  const words = plain(values['q'] ?? '')
    .split(/\s+/)
    .filter(Boolean);
  const used = fields.filter((field) => values[field.key]?.trim());
  return rows.filter((row) => {
    const text = (field: FilterField): string => {
      const value = valueOf(row, field.key);
      const raw = value === null || value === undefined ? '' : String(value);
      return field.type === 'select' ? (field.options?.find((o) => o.value === raw)?.label ?? raw) : raw;
    };
    const fieldsMatch = used.every((field) => {
      const wanted = values[field.key].trim();
      const raw = String(valueOf(row, field.key) ?? '');
      if (field.type === 'select') {
        return raw === wanted;
      }
      if (field.type === 'date') {
        return raw.startsWith(wanted);
      }
      return plain(raw).includes(plain(wanted));
    });
    const all = plain(fields.map(text).join(' '));
    return fieldsMatch && words.every((word) => all.includes(word));
  });
}
