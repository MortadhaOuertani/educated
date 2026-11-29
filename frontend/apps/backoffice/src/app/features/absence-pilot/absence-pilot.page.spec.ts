import { levelOf } from './absence-pilot.page';

describe('levelOf', () => {
  it('compares a rate with the thresholds', () => {
    expect(levelOf(10, 25, 40)).toBe('ok');
    expect(levelOf(25, 25, 40)).toBe('risk');
    expect(levelOf(41.5, 25, 40)).toBe('critical');
  });
});
