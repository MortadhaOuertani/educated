import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  ApiService,
  ENROLLMENT_STATUS,
  LocalizedText,
  SchoolClass,
  SessionService,
  errorMessage,
  isoDate,
} from '@edu/core';
import {
  ComboboxComponent,
  FilterBarComponent,
  FilterField,
  FilterValues,
  IconComponent,
  ModalComponent,
  applyFilters,
  optionsOf,
  toneOf,
  RowAction,
  RowActionsComponent,
  EmptyStateComponent,
} from '@edu/ui';
import { CurrentYearService } from '../../core/current-year.service';
import { RecordActions } from '../../shared/record-actions.service';

/** GET /api/scolarite/enrollments: one enrollment with its student and current class. */
interface EnrollmentRow {
  id: string;
  studentId: string;
  matricule: string;
  studentName: string;
  studyLevelId: string;
  schoolClassId: string | null;
  enrollmentDate: string;
  enrollmentType: string;
  status: string;
  repeating: boolean;
}

interface Level {
  id: string;
  code: string;
  name: LocalizedText;
  programId: string;
  specializationId: string | null;
}

interface PathOption {
  id: string;
  code: string;
  name: LocalizedText | string;
  diplomaId?: string | null;
  diplomaTitle?: string | null;
}

const ENROLLMENT_TYPE: Record<string, string> = {
  NEW: 'Nouvelle inscription',
  RE_ENROLLMENT: 'Réinscription',
  TRANSFER: 'Transfert',
};
const STATUS_TONE: Record<string, string> = {
  ENROLLED: 'badge-success',
  PENDING: 'badge-warning',
  CANCELLED: 'badge-danger',
  TRANSFERRED_OUT: 'badge-info',
};
const YES_NO = { true: 'Oui', false: 'Non' };
const PAGE_SIZE = 20;

/** Inscriptions of a year: student, level (and its diploma), class and state, filtered on all of them. */
@Component({
  selector: 'edu-enrollments-page',
  imports: [
    EmptyStateComponent,
    RowActionsComponent,
    ComboboxComponent,
    FilterBarComponent,
    FormsModule,
    IconComponent,
    ModalComponent,
    RouterLink,
  ],
  templateUrl: './enrollments.page.html',
})
export class EnrollmentsPage {
  private readonly api = inject(ApiService);
  protected readonly act = inject(RecordActions);
  private readonly session = inject(SessionService);

  protected readonly statuses = ENROLLMENT_STATUS;
  protected readonly statusTone = STATUS_TONE;
  protected readonly tone = toneOf;
  protected readonly pageSize = PAGE_SIZE;

  private readonly workingYear = inject(CurrentYearService);
  protected readonly years = this.workingYear.years;
  protected readonly yearId = signal('');
  protected readonly enrollments = signal<EnrollmentRow[] | null>(null);
  protected readonly classes = signal<SchoolClass[]>([]);
  private readonly levels = signal<Level[]>([]);
  private readonly programs = signal<PathOption[]>([]);
  private readonly specializations = signal<PathOption[]>([]);
  private readonly diplomas = signal<PathOption[]>([]);
  protected readonly filters = signal<FilterValues>({});
  protected readonly pageIndex = signal(0);
  /** The enrollment whose class is being changed. */
  protected readonly moving = signal<{ id: string; studentName: string; matricule: string; classCode: string } | null>(
    null,
  );
  protected moveClassId = '';
  protected moveDate = isoDate(new Date());
  protected readonly error = signal<string | null>(null);

  protected readonly fields = computed<FilterField[]>(() => [
    { key: 'matricule', label: 'Matricule' },
    { key: 'studentName', label: 'Étudiant' },
    { key: 'diplomaId', label: 'Diplôme', type: 'select', options: this.diplomas().map((d) => opt(d.id, nameOf(d))) },
    { key: 'programId', label: 'Filière', type: 'select', options: this.programs().map((p) => opt(p.id, nameOf(p))) },
    {
      key: 'specializationId',
      label: 'Spécialité',
      type: 'select',
      options: this.specializations().map((s) => opt(s.id, nameOf(s))),
    },
    { key: 'studyLevelId', label: 'Niveau', type: 'select', options: this.levels().map((l) => opt(l.id, nameOf(l))) },
    {
      key: 'schoolClassId',
      label: 'Classe',
      type: 'select',
      options: this.classes().map((c) => opt(c.id, c.code)),
    },
    { key: 'status', label: "État d'inscription", type: 'select', options: optionsOf(ENROLLMENT_STATUS) },
    { key: 'enrollmentType', label: "Type d'inscription", type: 'select', options: optionsOf(ENROLLMENT_TYPE) },
    { key: 'repeating', label: 'Redoublant', type: 'select', options: optionsOf(YES_NO) },
  ]);

  /** Each enrollment with its level's name, diploma and path, and its class code. */
  protected readonly rows = computed(() => {
    const levels = new Map(this.levels().map((l) => [l.id, l]));
    const programs = new Map(this.programs().map((p) => [p.id, p]));
    const classes = new Map(this.classes().map((c) => [c.id, c.code]));
    return (this.enrollments() ?? []).map((e) => {
      const level = levels.get(e.studyLevelId);
      const program = level ? programs.get(level.programId) : undefined;
      return {
        ...e,
        level: level ? nameOf(level) : '—',
        programId: level?.programId ?? '',
        specializationId: level?.specializationId ?? '',
        diplomaId: program?.diplomaId ?? '',
        diploma: program?.diplomaTitle ?? '',
        classCode: e.schoolClassId ? (classes.get(e.schoolClassId) ?? '—') : '—',
      };
    });
  });
  protected readonly shown = computed(() => applyFilters(this.rows(), this.fields(), this.filters()));
  protected readonly pageCount = computed(() => Math.max(1, Math.ceil(this.shown().length / PAGE_SIZE)));
  protected readonly pageRows = computed(() =>
    this.shown().slice(this.pageIndex() * PAGE_SIZE, (this.pageIndex() + 1) * PAGE_SIZE),
  );

  constructor() {
    this.load<Level[]>('/parametrage/study-levels', this.levels);
    this.load<PathOption[]>('/parametrage/programs', this.programs);
    this.load<PathOption[]>('/parametrage/specializations', this.specializations);
    this.load<PathOption[]>('/parametrage/diplomas', this.diplomas);
    // Opens on the year chosen in the top bar, and follows it.
    this.workingYear.load();
    effect(() => {
      const id = this.workingYear.year()?.id;
      if (id) {
        untracked(() => this.selectYear(id));
      }
    });
  }

  protected setFilters(values: FilterValues): void {
    this.filters.set(values);
    this.pageIndex.set(0);
  }

  protected selectYear(yearId: string): void {
    this.yearId.set(yearId);
    this.pageIndex.set(0);
    this.enrollments.set(null);
    this.load<SchoolClass[]>('/parametrage/school-classes', this.classes, { academicYearId: yearId });
    this.load<EnrollmentRow[]>('/scolarite/enrollments', this.enrollments, { academicYearId: yearId });
  }

  /** Two letters for the circle from "NOM Prénom": the first name is the last word ("BEN ALI Yasmine" gives YB). */
  protected initials(name: string): string {
    const words = name.split(/\s+/).filter(Boolean);
    return ((words[words.length - 1]?.[0] ?? '') + (words.length > 1 ? words[0][0] : '')).toUpperCase();
  }

  private load<T>(path: string, target: { set(value: T): void }, params?: Record<string, string>): void {
    this.api.get<T>(path, params).subscribe({
      next: (value) => target.set(value),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected move(id: string): void {
    const body = { schoolClassId: this.moveClassId, date: this.moveDate };
    this.api.post(`/scolarite/enrollments/${id}/change-class`, body).subscribe({
      next: () => {
        this.moving.set(null);
        this.act.say('Classe changée.');
        this.selectYear(this.yearId());
      },
      error: (e) => this.act.say(errorMessage(e), true),
    });
  }

  protected enrollmentActions(e: ReturnType<typeof this.shown>[number]): (RowAction | null)[] {
    const ref = { type: 'Enrollment', id: e.id, what: `l’inscription de ${e.studentName}` };
    const done = () => this.selectYear(this.yearId());
    const cancelled = e.status === 'CANCELLED';
    return [
      { kind: 'view', label: 'Ouvrir la fiche', link: ['/apprenants', e.studentId] },
      this.session.can('ClassAssignment', 'CREATE')
        ? {
            kind: 'move',
            run: () => {
              this.moveClassId = '';
              this.moving.set(e);
            },
            off: cancelled ? 'inscription annulée' : null,
          }
        : null,
      cancelled
        ? this.act.state(ref, 'activate', 'RESTORE', done, { label: "Rétablir l'inscription" })
        : this.act.state(ref, 'deactivate', 'CANCEL', done, {
            label: "Annuler l'inscription",
            confirm: `Annuler ${ref.what} ? L'étudiant quitte sa classe dès aujourd'hui.`,
          }),
    ];
  }
}

const opt = (value: string, label: string) => ({ value, label });
const nameOf = (o: { code: string; name: LocalizedText | string }): string =>
  typeof o.name === 'string' ? o.name : (o.name.fr ?? o.code);
