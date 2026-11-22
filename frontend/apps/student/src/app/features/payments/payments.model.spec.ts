import { installmentTiles } from './payments.model';

describe('payments', () => {
  it('draws one tile per installment, coloured by its status', () => {
    const installments = [
      { number: 1, status: 'PAID' },
      { number: 2, status: 'OVERDUE' },
      { number: 3, status: 'PARTIALLY_PAID' },
      { number: 4, status: 'DUE' },
    ];
    expect(installmentTiles(installments).map((t) => t.state)).toEqual(['ok', 'bad', 'warn', 'empty']);
  });
});
