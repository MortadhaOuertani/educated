import { linePath } from './line-chart.component';

describe('linePath', () => {
  it('draws through the points and starts again after a gap', () => {
    expect(linePath([[0, 10], [5, 20], null, [15, 30], [20, 40]])).toBe('M0.0 10.0 L5.0 20.0 M15.0 30.0 L20.0 40.0');
  });
});
