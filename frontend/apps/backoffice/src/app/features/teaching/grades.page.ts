import { Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService, SessionService, errorMessage } from '@edu/core';
import {
  RowAction,
  RowActionsComponent,
  RecordActionsDirective,
  RecordViewsComponent,
  RecordCard,
  FilterBarComponent,
  FilterField,
  FilterValues,
  IconComponent,
  ModalComponent,
  applyFilters,
} from '@edu/ui';
import { RecordActions } from '../../shared/record-actions.service';
import { Teacher, TeacherGrade } from './teaching.model';
import { money } from '../../shared/record-text';

/**
 * Grades des enseignants: each grade's prices, used for the monthly teacher fees (hours by day and evening,
 * invigilation, PFE supervision, jury and rapporteur), and the hours and PFE students included in a permanent salary.
 */
@Component({
  selector: 'edu-grades-page',
  imports: [
    RowActionsComponent,
    NgTemplateOutlet,
    RecordActionsDirective,
    RecordViewsComponent,
    FilterBarComponent,
    FormsModule,
    IconComponent,
    ModalComponent,
  ],
  templateUrl: './grades.page.html',
})
export class GradesPage {
  protected readonly session = inject(SessionService);
  protected readonly act = inject(RecordActions);
  private readonly api = inject(ApiService);

  protected readonly grades = signal<TeacherGrade[] | null>(null);
  private readonly teachers = signal<Teacher[]>([]);
  protected readonly filters = signal<FilterValues>({});
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly fields: FilterField[] = [
    { key: 'code', label: 'Code' },
    { key: 'label.fr', label: 'Grade' },
    { key: 'hourlyRate', label: 'Tarif jour' },
    { key: 'eveningHourlyRate', label: 'Tarif soir' },
    { key: 'supervisionRate', label: 'Tarif encadrement' },
    { key: 'studentsToSupervise', label: 'Étudiants à encadrer' },
    { key: 'semesterHours', label: 'Charge par semestre' },
  ];
  /** How many teachers have each grade. */
  protected readonly teacherCount = computed(() => {
    const counts: Record<string, number> = {};
    this.teachers().forEach((t) => (counts[t.gradeCode] = (counts[t.gradeCode] ?? 0) + 1));
    return counts;
  });
  protected readonly shown = computed(() => applyFilters(this.grades() ?? [], this.fields, this.filters()));
  protected readonly card = (g: ReturnType<typeof this.shown>[number]): RecordCard => ({
    title: g.label.fr ?? g.code,
    subtitle: g.code,
    measure: { value: this.teacherCount()[g.code] ?? 0, text: `${this.teacherCount()[g.code] ?? 0} enseignants` },
    facts: [
      ['Taux horaire', money(g.hourlyRate)],
      ['Heures par semestre', g.semesterHours],
    ],
  });

  protected readonly editing = signal<'new' | TeacherGrade | null>(null);
  protected form = emptyForm();

  constructor() {
    this.load();
    if (this.session.can('Teacher', 'READ')) {
      this.api.get<Teacher[]>('/pedagogie/teachers').subscribe({ next: (list) => this.teachers.set(list) });
    }
  }

  /** A price (TND, said in the column title), or a dash when the grade has none. */
  protected price(value: number | null): string {
    return value === null ? '—' : value.toLocaleString('fr-FR', { maximumFractionDigits: 3 });
  }

  protected isEditing(): boolean {
    return this.editing() !== null && this.editing() !== 'new';
  }

  protected open(grade?: TeacherGrade): void {
    this.form = grade
      ? {
          code: grade.code,
          label: grade.label.fr ?? '',
          hourlyRate: grade.hourlyRate,
          eveningHourlyRate: grade.eveningHourlyRate,
          supervisionRate: grade.supervisionRate,
          studentsToSupervise: grade.studentsToSupervise,
          semesterHours: grade.semesterHours,
          invigilationRate: grade.invigilationRate,
          eveningInvigilationRate: grade.eveningInvigilationRate,
          juryRate: grade.juryRate,
          reporterRate: grade.reporterRate,
        }
      : emptyForm();
    this.editing.set(grade ?? 'new');
  }

  protected close(open: boolean): void {
    if (!open) {
      this.editing.set(null);
    }
  }

  protected save(): void {
    const f = this.form;
    const body = { ...f, code: f.code.trim(), label: { fr: f.label.trim(), en: null, ar: null } };
    const current = this.editing();
    const request =
      current && current !== 'new'
        ? this.api.put(`/pedagogie/teacher-grades/${current.id}`, body)
        : this.api.post('/pedagogie/teacher-grades', body);
    request.subscribe({
      next: () => {
        this.editing.set(null);
        this.error.set(null);
        this.notice.set(current === 'new' ? 'Grade ajouté.' : 'Grade modifié.');
        this.load();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private load(): void {
    this.api.get<TeacherGrade[]>('/pedagogie/teacher-grades').subscribe({
      next: (list) => this.grades.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected gradeActions(g: TeacherGrade): (RowAction | null)[] {
    const ref = { type: 'TeacherGrade', id: g.id, what: `le grade « ${g.label.fr ?? g.code} »` };
    const done = () => this.load();
    return [
      this.act.edit(ref, () => this.open(g)),
      this.act.activation(ref, g.active, done),
      this.act.remove(ref, done, this.teacherCount()[g.code] ? 'des enseignants ont ce grade' : null),
    ];
  }
}

function emptyForm() {
  return {
    code: '',
    label: '',
    hourlyRate: null as number | null,
    eveningHourlyRate: null as number | null,
    supervisionRate: null as number | null,
    studentsToSupervise: null as number | null,
    semesterHours: null as number | null,
    invigilationRate: null as number | null,
    eveningInvigilationRate: null as number | null,
    juryRate: null as number | null,
    reporterRate: null as number | null,
  };
}
