import { AcademicPeriod, FeeSheet, FeeStatus, roundFee } from '@edu/core';

/** A month as "2026-11". */
export function monthOf(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

/** First and last day of a month ("2026-11" gives "2026-11-01" and "2026-11-30"). */
export function monthBounds(month: string): { from: string; to: string } {
  const [year, m] = month.split('-').map(Number);
  const last = new Date(year, m, 0).getDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` };
}

/** The months a semester covers, as "2026-09", "2026-10"... */
export function monthsOf(period: Pick<AcademicPeriod, 'startDate' | 'endDate'>): string[] {
  const months: string[] = [];
  let [year, month] = period.startDate.split('-').map(Number);
  const last = period.endDate.slice(0, 7);
  for (;;) {
    const value = `${year}-${String(month).padStart(2, '0')}`;
    months.push(value);
    if (value >= last) {
      return months;
    }
    month = month === 12 ? 1 : month + 1;
    year = month === 1 ? year + 1 : year;
  }
}

/** The semester running on a day, else the last one that started, else the first. */
export function semesterOf<T extends Pick<AcademicPeriod, 'startDate' | 'endDate'>>(
  periods: T[],
  day: string,
): T | null {
  const started = periods.filter((p) => p.startDate <= day);
  return (
    periods.find((p) => p.startDate <= day && day <= p.endDate) ?? started[started.length - 1] ?? periods[0] ?? null
  );
}

/** A week of a month: Monday to Sunday, cut at the month's first and last day. */
export interface MonthWeek {
  from: string;
  to: string;
  label: string;
}

/** The weeks of a month, Monday to Sunday, the first and last ones cut at the month's edges ("2–8", or "1" for one day). */
export function weeksOfMonth(month: string): MonthWeek[] {
  const { from, to } = monthBounds(month);
  const weeks: MonthWeek[] = [];
  let start = parseDay(from);
  const end = parseDay(to);
  while (start <= end) {
    const sunday = new Date(start);
    sunday.setDate(start.getDate() + ((7 - start.getDay()) % 7));
    const stop = sunday < end ? sunday : end;
    const days = start.getDate() === stop.getDate() ? `${start.getDate()}` : `${start.getDate()}–${stop.getDate()}`;
    weeks.push({ from: isoDay(start), to: isoDay(stop), label: days });
    start = new Date(stop);
    start.setDate(stop.getDate() + 1);
  }
  return weeks;
}

/** One teacher's amounts for each week of the month, and his month total. */
export interface WeeklyRow {
  teacherId: string;
  teacherName: string;
  weeks: number[];
  total: number;
}

/**
 * What each teacher earned week by week: the lines of the chosen sheets grouped by the week the work was done.
 * Teachers without work in the month are left out; the busiest come first.
 */
export function weeklyByTeacher(sheets: FeeSheet[], weeks: MonthWeek[], statuses: FeeStatus[]): WeeklyRow[] {
  const rows = new Map<string, WeeklyRow>();
  for (const sheet of sheets) {
    if (!statuses.includes(sheet.status)) {
      continue;
    }
    for (const line of sheet.lines) {
      const index = weeks.findIndex((w) => line.workDate >= w.from && line.workDate <= w.to);
      if (index === -1) {
        continue;
      }
      let row = rows.get(sheet.teacherId);
      if (!row) {
        row = {
          teacherId: sheet.teacherId,
          teacherName: sheet.teacherName ?? '—',
          weeks: weeks.map(() => 0),
          total: 0,
        };
        rows.set(sheet.teacherId, row);
      }
      row.weeks[index] = roundFee(row.weeks[index] + line.amount);
      row.total = roundFee(row.total + line.amount);
    }
  }
  return [...rows.values()].sort((a, b) => b.total - a.total || a.teacherName.localeCompare(b.teacherName));
}

/** The total of each week over all rows. */
export function weekTotals(rows: WeeklyRow[], weekCount: number): number[] {
  return Array.from({ length: weekCount }, (_, i) => roundFee(rows.reduce((sum, row) => sum + row.weeks[i], 0)));
}

/** Whether a sheet is for this semester (or, for an older sheet without one, covers part of it). */
export function inSemester(
  sheet: Pick<FeeSheet, 'academicPeriodId' | 'periodFrom' | 'periodTo'>,
  period: Pick<AcademicPeriod, 'id' | 'startDate' | 'endDate'>,
): boolean {
  return sheet.academicPeriodId
    ? sheet.academicPeriodId === period.id
    : sheet.periodFrom <= period.endDate && sheet.periodTo >= period.startDate;
}

function parseDay(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function isoDay(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
