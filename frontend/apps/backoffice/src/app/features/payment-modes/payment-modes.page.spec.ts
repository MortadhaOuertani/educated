import { PaymentPeriod, byPayOrder, periodText } from './payment-modes.page';

const period = (p: Partial<PaymentPeriod>): PaymentPeriod => ({
  id: p.label ?? 'x',
  recordNumber: 1,
  label: 'x',
  afterStudies: false,
  startMonth: null,
  startDay: null,
  endMonth: null,
  endDay: null,
  startMonthsAfter: null,
  endMonthsAfter: null,
  ...p,
});

describe('payment periods', () => {
  it('orders tranches as they are paid: September first, after the studies last', () => {
    const list = [
      period({ label: 'after', afterStudies: true, startMonthsAfter: 1, endMonthsAfter: 6 }),
      period({ label: 'feb', startMonth: 2, startDay: 1 }),
      period({ label: 'sep', startMonth: 9, startDay: 1 }),
    ].sort(byPayOrder);
    expect(list.map((p) => p.label)).toEqual(['sep', 'feb', 'after']);
  });

  it('describes the dates of a tranche', () => {
    expect(periodText(period({ startMonth: 9, startDay: 1, endMonth: 3, endDay: 31 }))).toBe('Du 1 septembre au 31 mars');
    expect(periodText(period({ afterStudies: true, startMonthsAfter: 1, endMonthsAfter: 6 }))).toBe(
      'Du mois 1 au mois 6 après les études',
    );
  });
});
