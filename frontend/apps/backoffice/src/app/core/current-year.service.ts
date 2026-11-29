import { Injectable, computed, inject, signal } from '@angular/core';
import { AcademicYear, ApiService, SchoolClass, SessionService, errorMessage } from '@edu/core';

/**
 * The academic year the person works in, its semesters and its classes. Every year can be chosen from the top bar;
 * the choice is this person's working view only (the establishment's current year does not change) and is kept in
 * this browser, per person. Without a choice, the current year.
 */
// shortcut: the choice lives in localStorage, so it does not follow the person to another browser; move it to
// /me/preferences if they ask for that.
@Injectable({ providedIn: 'root' })
export class CurrentYearService {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);

  readonly years = signal<AcademicYear[]>([]);
  private readonly chosenId = signal<string | null>(null);
  readonly year = computed<AcademicYear | null>(() => {
    const years = this.years();
    return years.find((y) => y.id === this.chosenId()) ?? years.find((y) => y.current) ?? years[0] ?? null;
  });
  readonly classes = signal<SchoolClass[]>([]);
  readonly error = signal<string | null>(null);
  private loading = false;

  load(): void {
    if (this.loading || this.years().length) {
      return;
    }
    this.loading = true;
    this.chosenId.set(this.read());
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

  choose(yearId: string): void {
    if (yearId === this.year()?.id) {
      return;
    }
    this.chosenId.set(yearId);
    this.write(yearId);
    this.loadClasses();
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

  private read(): string | null {
    try {
      return localStorage.getItem(this.key());
    } catch {
      return null;
    }
  }

  private write(yearId: string): void {
    try {
      localStorage.setItem(this.key(), yearId);
    } catch {
      // No storage (private window): the choice lasts until the page is reloaded.
    }
  }
}
