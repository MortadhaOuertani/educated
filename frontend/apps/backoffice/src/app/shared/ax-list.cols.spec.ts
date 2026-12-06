import { columnLayout, gridTracks } from './ax-list';

describe('columns of an ax table', () => {
  it('splits the tracks, minmax() kept whole', () => {
    expect(gridTracks('38px minmax(150px, 1.1fr) 96px')).toEqual(['38px', 'minmax(150px, 1.1fr)', '96px']);
  });

  it('drops the hidden columns and names their positions', () => {
    const layout = columnLayout('38px 52px minmax(150px, 1fr) 96px 150px', ['num', 'name', 'state'], ['name']);
    expect(layout.cols).toBe('38px minmax(150px, 1fr) 150px');
    expect(layout.hide).toBe('2 4');
  });
});
