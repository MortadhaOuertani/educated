import { Overtime, OvertimeBalance } from '@edu/core';

/** The extra hours of the year (day and evening, every semester), shortfalls included. */
export function extraHours(o: Pick<Overtime, 'semesters'>): number {
  return round(o.semesters.reduce((sum, s) => sum + s.day.extra + s.evening.extra, 0));
}

/**
 * How a balance reads: "over" when more was done than due (extra hours, paid), "short" when less (shown, not
 * deducted), "even" otherwise.
 */
export function balanceTone(b: Pick<OvertimeBalance, 'extra'>): 'over' | 'short' | 'even' {
  return b.extra > 0 ? 'over' : b.extra < 0 ? 'short' : 'even';
}

/** Two letters for the avatar ("BEN SALAH Amira" gives "BA"). */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
