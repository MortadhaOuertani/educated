/** How a list can be shown; a screen offers the ones that fit its records, the first by default. */
export type RecordView = 'table' | 'tiles' | 'ladder' | 'feed' | 'time' | 'tree';

export const RECORD_VIEW_LABEL: Record<RecordView, string> = {
  table: 'Tableau',
  tiles: 'Plan',
  ladder: 'Échelle',
  feed: 'Fil horaire',
  time: 'Frise',
  tree: 'Navigateur',
};

/** The same tones as the badges; '' is the neutral grey. */
export type RecordTone = 'success' | 'warning' | 'danger' | 'info' | '';

/** A record as the views show it, whatever its type. */
export interface RecordCard {
  title: string;
  subtitle?: string | null;
  status?: { label: string; tone: RecordTone } | null;
  /** Label and value pairs; empty values are left out. */
  facts?: [string, string | number | null | undefined][];
  /** Router link of the record's own page. */
  link?: string | unknown[] | null;
  /** The column (board), section (tiles) or line (timeline) it goes in; its status by default. */
  group?: string | null;
  /** The bar of the ladder and the size of the tile; `max` is a full bar (the largest value of the list by default). */
  measure?: { value: number; text: string; max?: number } | null;
  /** What leads the line in the feed ("08:30"). */
  time?: string | null;
  /** The dates it covers in the timeline (ISO days). */
  span?: { start: string; end: string } | null;
}

/** One column of the navigator; its entries hang from an entry of the column before. */
export interface RecordTreeLevel {
  label: string;
  nodes: { id: string; parentId?: string | null; title: string; subtitle?: string | null }[];
}

/** The navigator's columns for the entries chosen (the first one by default): each lists the children of the last. */
export function recordTree(levels: RecordTreeLevel[], chosen: Record<number, string>) {
  let parent: string | null = null;
  return levels.map((level, depth) => {
    const nodes = depth === 0 ? level.nodes : level.nodes.filter((n) => parent !== null && n.parentId === parent);
    const selected: string | null = (nodes.find((n) => n.id === chosen[depth]) ?? nodes[0])?.id ?? null;
    parent = selected;
    return { label: level.label, nodes, selected };
  });
}

/** A card with the row it comes from. */
export interface RecordItem<T> {
  row: T;
  card: RecordCard;
}

export interface RecordLane<T> {
  label: string;
  tone: RecordTone;
  items: RecordItem<T>[];
}

/** The cards gathered by group (their status when they have none), in the order the groups first appear. */
export function recordLanes<T>(items: RecordItem<T>[]): RecordLane<T>[] {
  const lanes = new Map<string, RecordLane<T>>();
  for (const item of items) {
    const label = item.card.group ?? item.card.status?.label ?? 'Autres';
    const tone = item.card.group ? '' : (item.card.status?.tone ?? '');
    const lane = lanes.get(label) ?? { label, tone, items: [] };
    lane.items.push(item);
    lanes.set(label, lane);
  }
  return [...lanes.values()];
}

const DAY = 86_400_000;
const days = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / DAY;

export interface RecordTrack<T> {
  label: string;
  bars: { item: RecordItem<T>; left: number; width: number }[];
}

/** The timeline: one track per group, bars in percent of the whole span, and the start of each month (at most 12). */
export function recordTimeline<T>(items: RecordItem<T>[]): {
  tracks: RecordTrack<T>[];
  ticks: { label: string; left: number }[];
} {
  const dated = items.flatMap((item) => (item.card.span ? [{ item, span: item.card.span }] : []));
  if (dated.length === 0) {
    return { tracks: [], ticks: [] };
  }
  const from = Math.min(...dated.map((d) => days(d.span.start)));
  const to = Math.max(...dated.map((d) => days(d.span.end) + 1));
  const percent = (day: number) => ((day - from) / (to - from)) * 100;
  const tracks = recordLanes(dated.map((d) => d.item)).map((lane) => ({
    label: lane.label,
    bars: lane.items.flatMap((item) => {
      const span = item.card.span;
      return span
        ? [{ item, left: percent(days(span.start)), width: percent(days(span.end) + 1) - percent(days(span.start)) }]
        : [];
    }),
  }));
  const first = new Date(from * DAY);
  const months = [{ label: monthLabel(first), left: 0 }];
  const month = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 1));
  while (month.getTime() / DAY < to) {
    months.push({ label: monthLabel(month), left: percent(month.getTime() / DAY) });
    month.setUTCMonth(month.getUTCMonth() + 1);
  }
  const step = Math.ceil(months.length / 12);
  return { tracks, ticks: months.filter((_, i) => i % step === 0) };
}

function monthLabel(date: Date): string {
  return date.toLocaleDateString('fr-FR', { month: 'short', year: '2-digit', timeZone: 'UTC' });
}
