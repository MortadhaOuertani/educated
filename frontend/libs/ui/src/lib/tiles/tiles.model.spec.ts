import { tilesForCounts, tilesSummary } from './tiles.model';

describe('tiles', () => {
  const labels = { ok: 'Présent', warn: 'Retard', bad: 'Absent', info: 'Info', empty: 'À venir' };

  it('lays the bad tiles first, then the warnings, then the rest', () => {
    const tiles = tilesForCounts(5, 2, 1, labels);
    expect(tiles.map((t) => t.state)).toEqual(['bad', 'bad', 'warn', 'ok', 'ok']);
    expect(tiles[0].label).toBe('Absent');
  });

  it('says the row in words', () => {
    const tiles = tilesForCounts(4, 1, 0, labels);
    expect(tilesSummary(tiles, { bad: 'absence(s)', ok: 'présence(s)' })).toBe('1 absence(s), 3 présence(s)');
  });
});
