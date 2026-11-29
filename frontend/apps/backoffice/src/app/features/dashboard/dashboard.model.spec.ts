import { Point, moduleStates, sortPoints } from './dashboard.model';

const point = (key: string, module: string, severity: Point['severity'], count: number): Point => ({
  key,
  module,
  severity,
  title: key,
  detail: '',
  count,
  link: '/',
});

describe('home points', () => {
  it('drops empty points and puts the critical ones first', () => {
    const sorted = sortPoints([
      point('docs', 'Scolarité', 'watch', 3),
      point('calls', 'Scolarité', 'critical', 12),
      point('none', 'Stages', 'watch', 0),
      point('rooms', 'Emplois du temps', 'info', 9),
      point('conflicts', 'Emplois du temps', 'critical', 40),
    ]);
    expect(sorted.map((p) => p.key)).toEqual(['conflicts', 'calls', 'docs', 'rooms']);
  });

  it('counts the points of each module', () => {
    const states = moduleStates(
      [point('calls', 'Scolarité', 'critical', 1), point('docs', 'Scolarité', 'watch', 2)],
      ['Scolarité', 'Stages'],
    );
    expect(states).toEqual([
      { module: 'Scolarité', critical: 1, watch: 1, info: 0 },
      { module: 'Stages', critical: 0, watch: 0, info: 0 },
    ]);
  });
});
