/** The state of one tile; each has its colour in the tile palette. */
export type TileState = 'ok' | 'warn' | 'bad' | 'info' | 'empty';

/** One fact drawn as a tile, with the words a screen reader and a tooltip give for it. */
export interface Tile {
  state: TileState;
  label: string;
}

/** Tiles for a count: `bad` tiles first, then `warn`, then `ok`, up to `total` tiles in all. */
export function tilesForCounts(total: number, bad: number, warn: number, labels: Record<TileState, string>): Tile[] {
  const tiles: Tile[] = [];
  for (let i = 0; i < total; i++) {
    const state: TileState = i < bad ? 'bad' : i < bad + warn ? 'warn' : 'ok';
    tiles.push({ state, label: labels[state] });
  }
  return tiles;
}

/** "3 absences, 9 présences" style summary of a row of tiles, in the order of the labels given. */
export function tilesSummary(tiles: Tile[], names: Partial<Record<TileState, string>>): string {
  const parts: string[] = [];
  for (const state of Object.keys(names) as TileState[]) {
    const count = tiles.filter((t) => t.state === state).length;
    if (count > 0) {
      parts.push(`${count} ${names[state]}`);
    }
  }
  return parts.join(', ');
}
