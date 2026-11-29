import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApiService, SessionService } from '@edu/core';
import { CurrentYearService } from './current-year.service';

const years = [
  { id: 'y1', code: '2025-2026', current: true },
  { id: 'y2', code: '2026-2027', current: false },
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
});
