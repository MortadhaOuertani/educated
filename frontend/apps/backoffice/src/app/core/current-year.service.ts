import { Injectable, computed, inject, signal } from '@angular/core';
import { AcademicYear, ApiService, SchoolClass, SessionService, errorMessage } from '@edu/core';

/**
 * The academic years the person works in, their semesters and the classes of the newest one. One or several years
 * can be ticked in the top bar (2026-2027 and 2024-2025, say): pages that go through semesters (États de réalisation)
 * then move only between the ticked years; the other pages work in the newest ticked year. The choice is this
 * person's working view only (the establishment's current year does not change) and is kept in this browser, per
 * person. Without a choice, the current year.
 */
// shortcut: the choice lives in localStorage, so it does not follow the person to another browser; move it to
// /me/preferences if they ask for that.
@Injectable({ providedIn: 'root' })
export class CurrentYearService {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);

  readonly years = signal<AcademicYear[]>([]);
  private readonly chosenIds = signal<string[]>([]);
  /** The ticked years, newest first; the current year when none is ticked. */
  readonly selected = computed<AcademicYear[]>(() => {
    const years = this.years();
    const chosen = years
      .filter((y) => this.chosenIds().includes(y.id))
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
    if (chosen.length) {
      return chosen;
    }
    const fallback = years.find((y) => y.current) ?? years[0];
    return fallback ? [fallback] : [];
  });
  /**
   * The pay months of the ticked years (September to August of each), up to this month, oldest first: what the
   * month and semester arrows go through, skipping the years not ticked.
   */
  readonly months = computed<string[]>(() => {
    const now = new Date();
    return payMonthsOf(this.selected(), `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`);
  });

  /** The year most pages work in: the newest ticked one. */
  readonly year = computed<AcademicYear | null>(() => this.selected()[0] ?? null);
  readonly classes = signal<SchoolClass[]>([]);
  readonly error = signal<string | null>(null);
  private loading = false;

  load(): void {
    if (this.loading || this.years().length) {
      return;
    }
    this.loading = true;
    this.chosenIds.set(this.read());
    this.reload();
  }

  /** Reads the years again (after one is created or opened), keeping the choice. */
  reload(): void {
    this.api.get<AcademicYear[]>('/parametrage/academic-years').subscribe({
      next: (years) => {
        this.loading = false;
        const before = this.year()?.id;
        this.years.set(years);
        if (this.year()?.id !== before || !this.classes().length) {
          this.loadClasses();
        }
      },
      error: (e) => {
        this.loading = false;
        this.error.set(errorMessage(e));
      },
    });
  }

  isSelected(yearId: string): boolean {
    return this.selected().some((y) => y.id === yearId);
  }

  /** Works in this year only. */
  choose(yearId: string): void {
    this.apply([yearId]);
  }

  /** Ticks or unticks a year; the last ticked year stays. */
  toggle(yearId: string): void {
    const ids = this.selected().map((y) => y.id);
    if (ids.includes(yearId)) {
      if (ids.length > 1) {
        this.apply(ids.filter((id) => id !== yearId));
      }
    } else {
      this.apply([...ids, yearId]);
    }
  }

  private apply(ids: string[]): void {
    const before = this.year()?.id;
    this.chosenIds.set(ids);
    this.write(ids);
    if (this.year()?.id !== before) {
      this.loadClasses();
    }
  }

  private loadClasses(): void {
    const year = this.year();
    this.classes.set([]);
    if (!year) {
      return;
    }
    this.api.get<SchoolClass[]>('/parametrage/school-classes', { academicYearId: year.id }).subscribe({
      // A late answer for a year the person has left is dropped.
      next: (classes) => this.year()?.id === year.id && this.classes.set(classes),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private key(): string {
    return `edu.backoffice.year.${this.session.me()?.userId ?? ''}`;
  }

  /** The ticked years kept in this browser (one id, as kept before, or a list). */
  private read(): string[] {
    try {
      const value = localStorage.getItem(this.key());
      if (!value) {
        return [];
      }
      if (value.startsWith('[')) {
        const ids: unknown = JSON.parse(value);
        return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
      }
      return [value];
    } catch {
      return [];
    }
  }

  private write(ids: string[]): void {
    try {
      localStorage.setItem(this.key(), JSON.stringify(ids));
    } catch {
      // No storage (private window): the choice lasts until the page is reloaded.
    }
  }
}

/** The pay months of some academic years (September to August of each), up to a month, oldest first. */
export function payMonthsOf(years: Pick<AcademicYear, 'startDate'>[], upTo: string): string[] {
  const months = new Set<string>();
  for (const y of years) {
    const start = Number(y.startDate.slice(0, 4));
    for (let i = 0; i < 12; i++) {
      const month = ((8 + i) % 12) + 1;
      const key = `${month >= 9 ? start : start + 1}-${String(month).padStart(2, '0')}`;
      if (key <= upTo) {
        months.add(key);
      }
    }
  }
  return [...months].sort();
}
