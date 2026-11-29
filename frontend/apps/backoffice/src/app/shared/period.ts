import { AcademicPeriod, addDays, isoDate, mondayOf } from '@edu/core';

/** The period buttons of the control and overview screens. */
export type PeriodPreset = 'week' | 'nextWeek' | 'month' | 'semester' | 'custom';

export interface DateRange {
  from: string;
  to: string;
}

export const PERIOD_PRESETS: { value: PeriodPreset; label: string }[] = [
  { value: 'week', label: 'Cette semaine' },
  { value: 'nextWeek', label: 'Semaine prochaine' },
  { value: 'month', label: '30 derniers jours' },
  { value: 'semester', label: 'Semestre' },
  { value: 'custom', label: 'Dates' },
];

/**
 * The days of a preset, both included: this week or next (Monday to Sunday), the last 30 days, or the semester of
 * the current year that contains today (the first one when today is outside all of them). Null for "custom".
 */
export function rangeOf(preset: PeriodPreset, today: Date, periods: AcademicPeriod[] = []): DateRange | null {
  const monday = mondayOf(today);
  switch (preset) {
    case 'week':
      return { from: isoDate(monday), to: isoDate(addDays(monday, 6)) };
    case 'nextWeek':
      return { from: isoDate(addDays(monday, 7)), to: isoDate(addDays(monday, 13)) };
    case 'month':
      return { from: isoDate(addDays(today, -29)), to: isoDate(today) };
    case 'semester': {
      const day = isoDate(today);
      const period = periods.find((p) => p.startDate <= day && day <= p.endDate) ?? periods[0];
      return period ? { from: period.startDate, to: period.endDate } : null;
    }
    default:
      return null;
  }
}
