import { Component, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AcademicPeriod, ApiService, LocalizedText, SESSION_TYPE, SchoolClass, errorMessage } from '@edu/core';
import {
  ComboOption,
  ComboboxComponent,
  ConfirmService,
  IconComponent,
  ModalComponent,
  EmptyStateComponent,
} from '@edu/ui';
import { Assignment, BoardCard, Plan, boardCards, weeklyLoad, weeksIn } from './assignment-board.model';

export interface BoardTeacher {
  id: string;
  person: { firstName: string | null; lastName: string | null };
  grade?: LocalizedText | null;
  maxWeeklyHours?: number | null;
}

/**
 * "Affectation enseignants" of a class: a card per subject and kind of session of its level, with its teacher and
 * dates or "Aucun enseignant affecté"; "+" gives it a teacher (dates, group, and whether its sessions follow).
 */
@Component({
  selector: 'edu-assignment-board',
  imports: [EmptyStateComponent, ComboboxComponent, DatePipe, FormsModule, IconComponent, ModalComponent],
  templateUrl: './assignment-board.component.html',
})
export class AssignmentBoardComponent {
  readonly open = model(false);
  readonly schoolClass = input.required<SchoolClass>();
  readonly periods = input<AcademicPeriod[]>([]);
  readonly plans = input<Plan[]>([]);
  readonly assignments = input<Assignment[]>([]);
  readonly teachers = input<BoardTeacher[]>([]);
  readonly groups = input<string[]>([]);
  /** An assignment to open the teacher form on directly (the edit button of a line). */
  readonly startWith = input<Assignment | null>(null);
  readonly changed = output<void>();

  private readonly api = inject(ApiService);
  private readonly confirm = inject(ConfirmService);
  protected readonly sessionTypes = SESSION_TYPE;
  protected readonly sessionTypeKeys = Object.keys(SESSION_TYPE);
  protected readonly error = signal<string | null>(null);

  // ---- Filters ----
  protected readonly semester = signal('');
  protected readonly deferral = signal<'' | 'yes' | 'no'>('');
  protected readonly subjectCode = signal('');
  protected readonly sessionType = signal('');
  protected readonly teacherId = signal('');
  protected readonly given = signal<'all' | 'yes' | 'no'>('all');

  protected readonly cards = computed(() =>
    boardCards(this.plans(), this.schoolClass().studyLevelId, this.assignments(), this.periods()),
  );
  protected readonly semesters = computed(() => [...new Set(this.cards().map((c) => c.semester))].sort());
  protected readonly subjectOptions = computed<ComboOption[]>(() => [
    ...new Map(this.cards().map((c) => [c.subjectCode, { value: c.subjectCode, label: c.subject }])).values(),
  ]);
  protected readonly teacherOptions = computed<ComboOption[]>(() =>
    this.teachers().map((t) => ({ value: t.id, label: this.nameOf(t) })),
  );
  protected readonly shown = computed(() =>
    this.cards().filter(
      (c) =>
        (!this.semester() || c.semester === Number(this.semester())) &&
        (!this.deferral() || c.deferred === (this.deferral() === 'yes')) &&
        (!this.subjectCode() || c.subjectCode === this.subjectCode()) &&
        (!this.sessionType() || c.sessionType === this.sessionType()) &&
        (!this.teacherId() || c.assignment?.teacherId === this.teacherId()) &&
        (this.given() === 'all' || !!c.assignment?.teacherId === (this.given() === 'yes')),
    ),
  );

  // ---- "Ajouter enseignant" ----
  protected readonly card = signal<BoardCard | null>(null);
  /** Every assignment of the year, for each teacher's weekly load. */
  private readonly yearAssignments = signal<Assignment[]>([]);
  protected form = { teacherId: '', startDate: '', endDate: '', groupCode: '', allSessions: true };
  protected readonly formTeacher = signal('');
  /** The teachers with their grade and weekly load in the card's semester ("15h/sem, max 13h"). */
  protected readonly teacherChoices = computed<ComboOption[]>(() => {
    const card = this.card();
    const weeks = weeksIn(this.periods()[(card?.semester ?? 1) - 1]);
    return this.teachers().map((t) => {
      const load = weeklyLoad(this.yearAssignments(), t.id, card?.semester ?? 1, weeks);
      const max = t.maxWeeklyHours ? `, max ${t.maxWeeklyHours} h` : '';
      const grade = t.grade?.fr ? ` · ${t.grade.fr}` : '';
      return { value: t.id, label: `${this.nameOf(t)}${grade} · ${load} h/sem${max}` };
    });
  });
  /** The teacher the card's subject is already given to, when another one is chosen in the form. */
  protected readonly takenBy = computed(() => {
    const current = this.card()?.assignment;
    return current?.teacherId && current.teacherId !== this.formTeacher() ? (current.teacherName ?? '') : null;
  });

  /** The chosen teacher would teach more than their weekly maximum. */
  protected readonly overload = computed(() => {
    const card = this.card();
    const teacher = this.teachers().find((t) => t.id === this.formTeacher());
    if (!card || !teacher?.maxWeeklyHours) {
      return null;
    }
    const weeks = weeksIn(this.periods()[card.semester - 1]);
    const already = card.assignment?.teacherId === teacher.id ? 0 : card.perWeek;
    const load = weeklyLoad(this.yearAssignments(), teacher.id, card.semester, weeks) + already;
    return load > teacher.maxWeeklyHours ? { load: Math.round(load * 10) / 10, max: teacher.maxWeeklyHours } : null;
  });

  constructor() {
    effect(() => {
      if (this.open()) {
        untracked(() => this.loadYear());
        const start = this.startWith();
        const card = start && untracked(this.cards).find((c) => c.assignment?.id === start.id);
        if (card) {
          untracked(() => this.add(card));
        }
      }
    });
  }

  protected nameOf(t: BoardTeacher): string {
    return `${(t.person.lastName ?? '').toUpperCase()} ${t.person.firstName ?? ''}`.trim();
  }

  /** The card's assignment when it has a teacher. */
  protected assigned(card: BoardCard): Assignment | null {
    return card.assignment?.teacherId ? card.assignment : null;
  }

  protected period(card: BoardCard): AcademicPeriod | undefined {
    return this.periods()[card.semester - 1];
  }

  protected resetFilters(): void {
    this.semester.set('');
    this.deferral.set('');
    this.subjectCode.set('');
    this.sessionType.set('');
    this.teacherId.set('');
    this.given.set('all');
  }

  /** Opens "Ajouter enseignant" on a card, with its teacher, dates and group (the semester's dates by default). */
  protected add(card: BoardCard): void {
    const a = card.assignment;
    const period = this.period(card);
    this.form = {
      teacherId: a?.teacherId ?? '',
      startDate: a?.teacherFrom ?? period?.startDate ?? '',
      endDate: a?.teacherTo ?? period?.endDate ?? '',
      groupCode: a?.groupCode ?? '',
      allSessions: true,
    };
    this.formTeacher.set(this.form.teacherId);
    this.error.set(null);
    this.card.set(card);
  }

  protected closeAdd(open: boolean): void {
    if (!open) {
      this.card.set(null);
    }
  }

  /** Gives the card to the chosen teacher: a new assignment, or the existing one changed. */
  protected async apply(): Promise<void> {
    const card = this.card();
    if (!card) {
      return;
    }
    const f = this.form;
    const taken = this.takenBy();
    if (taken) {
      const next = this.teachers().find((t) => t.id === f.teacherId);
      const ok = await this.confirm.ask({
        title: 'Matière déjà affectée',
        message: `« ${card.subject} » (${this.sessionTypes[card.sessionType] ?? card.sessionType}) est déjà affectée à ${taken}. ${
          next ? `La donner à ${this.nameOf(next)} ?` : 'Lui retirer cette matière ?'
        }`,
        confirmLabel: next ? 'Remplacer' : 'Retirer',
        danger: true,
      });
      if (!ok) {
        return;
      }
    }
    const dates = { startDate: f.startDate || null, endDate: f.endDate || null, groupCode: f.groupCode || null };
    const request = card.assignment
      ? this.api.put(`/pedagogie/assignments/${card.assignment.id}/teacher`, {
          teacherId: f.teacherId || null,
          ...dates,
          allSessions: f.allSessions,
        })
      : this.api.post('/pedagogie/assignments', {
          studyPlanSubjectId: card.planSubjectId,
          schoolClassId: this.schoolClass().id,
          sessionType: card.sessionType,
          plannedHours: card.hours || null,
          teacherId: f.teacherId || null,
          ...dates,
        });
    this.send(request);
  }

  /** The trash of a card: the assignment keeps no teacher (its scheduled sessions neither). */
  protected unassign(card: BoardCard): void {
    if (card.assignment) {
      this.send(
        this.api.put(`/pedagogie/assignments/${card.assignment.id}/teacher`, { teacherId: null, allSessions: true }),
      );
    }
  }

  private send(request: ReturnType<ApiService['put']>): void {
    request.subscribe({
      next: () => {
        this.card.set(null);
        this.error.set(null);
        this.changed.emit();
        this.loadYear();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadYear(): void {
    this.api
      .get<Assignment[]>('/pedagogie/assignments', { academicYearId: this.schoolClass().academicYearId })
      .subscribe({ next: (list) => this.yearAssignments.set(list) });
  }
}
