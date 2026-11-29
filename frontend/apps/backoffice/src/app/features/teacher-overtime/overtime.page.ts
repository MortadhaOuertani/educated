import { Component, computed, inject, signal } from '@angular/core';
import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService, Overtime, errorMessage } from '@edu/core';
import {
  FilterBarComponent,
  FilterField,
  FilterValues,
  RecordActionsDirective,
  RecordCard,
  RecordViewsComponent,
  RowAction,
  RowActionsComponent,
  applyFilters,
} from '@edu/ui';
import { extraHours } from './overtime.model';

/**
 * Heures supplémentaires: every teacher's hours of the year against the hours due, and what the extra hours are
 * worth. A teacher opens his page (semester by semester, day and evening, PFE students).
 */
@Component({
  selector: 'edu-overtime-page',
  imports: [
    DecimalPipe,
    NgTemplateOutlet,
    RouterLink,
    FilterBarComponent,
    RecordActionsDirective,
    RecordViewsComponent,
    RowActionsComponent,
  ],
  templateUrl: './overtime.page.html',
})
export class OvertimePage {
  private readonly api = inject(ApiService);

  protected readonly rows = signal<Overtime[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly extra = extraHours;

  protected readonly fields: FilterField[] = [
    { key: 'teacherName', label: 'Enseignant' },
    { key: 'gradeLabel', label: 'Grade' },
  ];
  protected readonly filters = signal<FilterValues>({});
  protected readonly shown = computed(() => applyFilters(this.rows() ?? [], this.fields, this.filters()));
  /** The semesters of the year, from the first teacher (they are the same for all). */
  protected readonly semesters = computed(() => (this.rows() ?? [])[0]?.semesters.map((s) => s.name) ?? []);
  protected readonly total = computed(() => (this.rows() ?? []).reduce((sum, r) => sum + r.totalAmount, 0));

  protected readonly card = (r: Overtime): RecordCard => ({
    title: r.teacherName,
    subtitle: [r.gradeLabel, r.permanent ? 'Permanent' : 'Vacataire'].filter(Boolean).join(' · '),
    measure: { value: r.totalAmount, text: `${r.totalAmount.toFixed(3)} DT` },
    facts: [['Heures sup.', extraHours(r)]],
  });

  constructor() {
    this.api.get<Overtime[]>('/finances/overtime').subscribe({
      next: (rows) => this.rows.set(rows),
      error: (e) => {
        this.rows.set([]);
        this.error.set(errorMessage(e));
      },
    });
  }

  protected actions(r: Overtime): RowAction[] {
    return [{ kind: 'view', label: 'Voir les heures', link: ['/honoraires/heures-sup', r.teacherId] }];
  }
}
