/** One choice of <edu-combobox>: what it stores, what it shows, and an optional second line. */
export interface ComboOption {
  value: string;
  label: string;
  hint?: string | null;
}

/** Lower case, without accents: "Éléonore" and "eleonore" match. */
export function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

/** The options whose label or hint holds every typed word, in any order ("moh alou" finds "Mohamed Alouani"). */
export function filterOptions(options: ComboOption[], query: string): ComboOption[] {
  const words = foldText(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return options;
  }
  return options.filter((o) => {
    const text = foldText(`${o.label} ${o.hint ?? ''}`);
    return words.every((w) => text.includes(w));
  });
}
