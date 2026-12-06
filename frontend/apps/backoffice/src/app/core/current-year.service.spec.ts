import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApiService, SessionService } from '@edu/core';
import { CurrentYearService, payMonthsOf } from './current-year.service';

const years = [
  { id: 'y1', code: '2025-2026', startDate: '2025-09-01', current: true },
  { id: 'y2', code: '2026-2027', startDate: '2026-09-01', current: false },
];

function service(): { years: CurrentYearService; get: ReturnType<typeof vi.fn> } {
  const get = vi.fn((path: string, params?: Record<string, string>) =>
    of(path.endsWith('academic-years') ? years : [{ id: `class-of-${params?.['academicYearId']}` }]),
  );
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      { provide: ApiService, useValue: { get } },
      { provide: SessionService, useValue: { me: signal({ userId: 'u1' }) } },
    ],
  });
  const s = TestBed.inject(CurrentYearService);
  s.load();
  return { years: s, get };
}

describe('CurrentYearService', () => {
  beforeEach(() => localStorage.clear());

  it('works in the current year by default', () => {
    const { years: s } = service();
    expect(s.years().length).toBe(2);
    expect(s.year()?.id).toBe('y1');
    expect(s.classes()).toEqual([{ id: 'class-of-y1' }]);
  });

  it('follows the chosen year and remembers it for the person', () => {
    const { years: s } = service();
    s.choose('y2');
    expect(s.year()?.id).toBe('y2');
    expect(s.classes()).toEqual([{ id: 'class-of-y2' }]);

    expect(service().years.year()?.id).toBe('y2');
  });

  it('falls back to the current year when the remembered one is gone', () => {
    localStorage.setItem('edu.backoffice.year.u1', 'deleted');
    expect(service().years.year()?.id).toBe('y1');
  });

  it('works in one year at a time', () => {
    const { years: s } = service();
    s.choose('y2');
    s.choose('y1');
    expect(s.selected().map((y) => y.id)).toEqual(['y1']);
    // Several years kept from before: only the newest stays.
    localStorage.setItem('edu.backoffice.year.u1', JSON.stringify(['y1', 'y2']));
    expect(service().years.selected().map((y) => y.id)).toEqual(['y2']);
  });

  it('goes through the months of the ticked years only, up to this month', () => {
    const months = payMonthsOf([{ startDate: '2026-09-01' }, { startDate: '2024-09-01' }], '2026-12');
    // 2024-2025: September 2024 to August 2025; 2026-2027: September to this month. 2025-2026 is skipped.
    expect(months[0]).toBe('2024-09');
    expect(months).toContain('2025-08');
    expect(months).not.toContain('2025-09');
    expect(months).not.toContain('2026-08');
    expect(months.slice(-4)).toEqual(['2026-09', '2026-10', '2026-11', '2026-12']);
    expect(months).toHaveLength(16);
  });
});
