import { TUNISIA_GOVERNORATES, countryNames } from './reference-data';

describe('reference data', () => {
  it('has the 24 governorates, each with its délégations', () => {
    expect(Object.keys(TUNISIA_GOVERNORATES)).toHaveLength(24);
    Object.values(TUNISIA_GOVERNORATES).forEach((list) => expect(list.length).toBeGreaterThan(3));
  });

  it('puts Tunisie first in the countries', () => {
    expect(countryNames()[0]).toBe('Tunisie');
    expect(countryNames().length).toBeGreaterThan(190);
  });
});
