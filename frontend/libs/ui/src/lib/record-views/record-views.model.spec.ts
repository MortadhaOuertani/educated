import { RecordCard, recordLanes, recordTimeline, recordTree } from './record-views.model';

const items = (cards: RecordCard[]) => cards.map((card) => ({ row: card.title, card }));

describe('record views', () => {
  it('groups by the group given, by status otherwise', () => {
    const lanes = recordLanes(
      items([
        { title: 'a', status: { label: 'Publié', tone: 'success' } },
        { title: 'b', group: 'G1', status: { label: 'Publié', tone: 'success' } },
        { title: 'c', status: { label: 'Publié', tone: 'success' } },
        { title: 'd' },
      ]),
    );
    expect(lanes.map((l) => [l.label, l.tone, l.items.length])).toEqual([
      ['Publié', 'success', 2],
      ['G1', '', 1],
      ['Autres', '', 1],
    ]);
  });

  it('places the bars in percent of the whole span, the last day included', () => {
    const { tracks, ticks } = recordTimeline(
      items([
        { title: 'S1', group: 'A', span: { start: '2026-01-01', end: '2026-01-05' } },
        { title: 'S2', group: 'B', span: { start: '2026-01-06', end: '2026-01-10' } },
        { title: 'sans date' },
      ]),
    );
    expect(tracks.map((t) => t.bars.map((b) => [b.left, b.width]))).toEqual([[[0, 50]], [[50, 50]]]);
    expect(ticks.length).toBe(1);
  });

  it('shows at most twelve months, and nothing without dates', () => {
    const long = recordTimeline(items([{ title: 'x', span: { start: '2024-01-15', end: '2028-06-30' } }]));
    expect(long.ticks.length).toBeLessThanOrEqual(12);
    expect(recordTimeline(items([{ title: 'x' }]))).toEqual({ tracks: [], ticks: [] });
  });

  it('lists in each column the children of the entry chosen before it, the first by default', () => {
    const levels = [
      {
        label: 'Diplômes',
        nodes: [
          { id: 'd1', title: 'D1' },
          { id: 'd2', title: 'D2' },
        ],
      },
      {
        label: 'Filières',
        nodes: [
          { id: 'f1', parentId: 'd1', title: 'F1' },
          { id: 'f2', parentId: 'd2', title: 'F2' },
        ],
      },
    ];
    const ids = (chosen: Record<number, string>) => recordTree(levels, chosen).map((c) => c.nodes.map((n) => n.id));
    expect(ids({})).toEqual([['d1', 'd2'], ['f1']]);
    expect(ids({ 0: 'd2' })).toEqual([['d1', 'd2'], ['f2']]);
  });
});
