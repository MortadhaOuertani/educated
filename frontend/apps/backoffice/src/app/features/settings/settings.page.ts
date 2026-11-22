import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AcademicYear, ApiService, SchoolClass, SessionService, errorMessage } from '@edu/core';
import { Cycle, Program, RHYTHM, ROOM_TYPE, Room, StudyLevel, YEAR_STATUS, defaultSemesters } from './settings.model';

type Tab = 'years' | 'structure' | 'classes' | 'rooms';

/** Paramétrage: academic years and semesters, cycles, programmes, levels, classes and rooms. */
@Component({
  selector: 'edu-settings-page',
  imports: [DatePipe, FormsModule],
  templateUrl: './settings.page.html',
})
export class SettingsPage {
  protected readonly session = inject(SessionService);
  private readonly api = inject(ApiService);

  protected readonly rhythms = RHYTHM;
  protected readonly roomTypes = ROOM_TYPE;
  protected readonly yearStatus = YEAR_STATUS;
  protected readonly tab = signal<Tab>('years');
  protected readonly years = signal<AcademicYear[]>([]);
  protected readonly cycles = signal<Cycle[]>([]);
  protected readonly programs = signal<Program[]>([]);
  protected readonly levels = signal<StudyLevel[]>([]);
  protected readonly classes = signal<SchoolClass[]>([]);
  protected readonly rooms = signal<Room[]>([]);
  protected readonly classYearId = signal('');
  protected readonly editing = signal<SchoolClass | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  /** Level codes by id, to show the level of each class. */
  protected readonly levelCode = computed(() => {
    const codes: Record<string, string> = {};
    this.levels().forEach((l) => (codes[l.id] = l.code));
    return codes;
  });

  protected newYear = { code: '', startDate: '', endDate: '' };
  protected newCycle = { code: '', name: '', durationYears: 3 };
  protected newProgram = { code: '', name: '', diplomaTitle: '' };
  protected newLevel = { code: '', name: '', yearOfStudy: 1, rhythm: 'DAY', programId: '', cycleId: '' };
  protected newClass = { code: '', name: '', capacity: 30, studyLevelId: '' };
  protected classEdit = { code: '', name: '', capacity: 30 };

  constructor() {
    this.loadYears();
    this.loadStructure();
    this.api.get<Room[]>('/parametrage/rooms').subscribe({
      next: (list) => this.rooms.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected createYear(): void {
    const periods = defaultSemesters(this.newYear.startDate, this.newYear.endDate);
    if (!periods) {
      this.error.set("L'année doit commencer avant le 1er février et finir après.");
      return;
    }
    const body = { ...this.newYear, code: this.newYear.code.trim(), periods };
    this.api.post('/parametrage/academic-years', body).subscribe({
      next: () => {
        this.newYear = { code: '', startDate: '', endDate: '' };
        this.done('Année universitaire créée avec ses deux semestres.');
        this.loadYears();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected openYear(year: AcademicYear): void {
    this.api.post(`/parametrage/academic-years/${year.id}/open`, {}).subscribe({
      next: () => {
        this.done(`L'année ${year.code} est maintenant l'année en cours.`);
        this.loadYears();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected createCycle(): void {
    this.api.post('/parametrage/cycles', this.newCycle).subscribe({
      next: () => {
        this.newCycle = { code: '', name: '', durationYears: 3 };
        this.done('Cycle ajouté.');
        this.loadStructure();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected createProgram(): void {
    this.api.post('/parametrage/programs', this.newProgram).subscribe({
      next: () => {
        this.newProgram = { code: '', name: '', diplomaTitle: '' };
        this.done('Filière ajoutée.');
        this.loadStructure();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected createLevel(): void {
    this.api.post('/parametrage/study-levels', this.newLevel).subscribe({
      next: () => {
        this.newLevel = { code: '', name: '', yearOfStudy: 1, rhythm: 'DAY', programId: '', cycleId: '' };
        this.done('Niveau ajouté.');
        this.loadStructure();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected selectClassYear(yearId: string): void {
    this.classYearId.set(yearId);
    this.loadClasses();
  }

  protected createClass(): void {
    const body = { ...this.newClass, academicYearId: this.classYearId() };
    this.api.post('/parametrage/school-classes', body).subscribe({
      next: () => {
        this.newClass = { code: '', name: '', capacity: 30, studyLevelId: '' };
        this.done('Classe créée.');
        this.loadClasses();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected startEdit(schoolClass: SchoolClass): void {
    this.editing.set(schoolClass);
    this.classEdit = { code: schoolClass.code, name: schoolClass.name ?? '', capacity: schoolClass.capacity ?? 30 };
  }

  protected saveClass(schoolClass: SchoolClass): void {
    this.api.put(`/parametrage/school-classes/${schoolClass.id}`, this.classEdit).subscribe({
      next: () => {
        this.editing.set(null);
        this.done('Classe modifiée.');
        this.loadClasses();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private done(message: string): void {
    this.error.set(null);
    this.notice.set(message);
  }

  private loadYears(): void {
    this.api.get<AcademicYear[]>('/parametrage/academic-years').subscribe({
      next: (years) => {
        this.years.set(years);
        if (!this.classYearId() && years.length > 0) {
          this.selectClassYear((years.find((y) => y.current) ?? years[0]).id);
        }
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadStructure(): void {
    this.api.get<Cycle[]>('/parametrage/cycles').subscribe({
      next: (list) => this.cycles.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.api.get<Program[]>('/parametrage/programs').subscribe({
      next: (list) => this.programs.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.api.get<StudyLevel[]>('/parametrage/study-levels').subscribe({
      next: (list) => this.levels.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadClasses(): void {
    this.api.get<SchoolClass[]>('/parametrage/school-classes', { academicYearId: this.classYearId() }).subscribe({
      next: (list) => this.classes.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
