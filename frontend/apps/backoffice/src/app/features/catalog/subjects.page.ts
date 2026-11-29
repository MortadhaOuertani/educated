import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, SessionService, errorMessage } from '@edu/core';
import {
  FilterBarComponent,
  FilterField,
  FilterValues,
  IconComponent,
  ModalComponent,
  applyFilters,
  optionsOf,
  RowAction,
  RowActionsComponent,
  EmptyStateComponent,
} from '@edu/ui';
import { LineRowComponent } from '../../shared/line-row.component';
import { RecordActions } from '../../shared/record-actions.service';
import { SUBJECT_NATURE, Subject } from './catalog.model';

const YES_NO = { true: 'Oui', false: 'Non' };

/** Matières: the subjects that units are made of, with their report-card label, nature and usual hours. */
@Component({
  selector: 'edu-subjects-page',
  imports: [
    EmptyStateComponent,
    RowActionsComponent,
    LineRowComponent,
    FilterBarComponent,
    FormsModule,
    IconComponent,
    ModalComponent,
  ],
  templateUrl: './subjects.page.html',
})
export class SubjectsPage {
  protected readonly session = inject(SessionService);
  protected readonly act = inject(RecordActions);
  private readonly api = inject(ApiService);

  protected readonly natures = SUBJECT_NATURE;
  protected readonly natureKeys = Object.keys(SUBJECT_NATURE);
  protected readonly subjects = signal<Subject[] | null>(null);
  protected readonly filters = signal<FilterValues>({});
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly fields: FilterField[] = [
    { key: 'code', label: 'Code' },
    { key: 'name.fr', label: 'Libellé matière' },
    { key: 'reportLabel', label: 'Libellé bulletin' },
    { key: 'name.ar', label: 'Deuxième langue' },
    { key: 'nature', label: 'Nature', type: 'select', options: optionsOf(SUBJECT_NATURE) },
    { key: 'defaultCoefficient', label: 'Coefficient' },
    { key: 'defaultHours', label: 'Nb. heures' },
    { key: 'active', label: 'Active', type: 'select', options: optionsOf(YES_NO) },
  ];
  protected readonly shown = computed(() => applyFilters(this.subjects() ?? [], this.fields, this.filters()));

  protected cells(s: Subject): [string, string | number | null | undefined][] {
    return [
      ['Nature', s.nature ? (SUBJECT_NATURE[s.nature] ?? s.nature) : null],
      ['Coef.', s.defaultCoefficient],
      ['Crédits', s.defaultCredits],
      ['Nb. heures', s.defaultHours],
    ];
  }

  protected readonly editing = signal<'new' | Subject | null>(null);
  protected form = emptyForm();

  constructor() {
    this.load();
  }

  protected isEditing(): boolean {
    return this.editing() !== null && this.editing() !== 'new';
  }

  protected open(subject?: Subject): void {
    this.form = subject
      ? {
          code: subject.code,
          name: subject.name.fr ?? '',
          secondName: subject.name.ar ?? '',
          reportLabel: subject.reportLabel ?? '',
          nature: subject.nature ?? '',
          defaultHours: subject.defaultHours ?? null,
          defaultCoefficient: subject.defaultCoefficient,
          defaultCredits: subject.defaultCredits,
          description: subject.description ?? '',
          active: subject.active,
        }
      : emptyForm();
    this.editing.set(subject ?? 'new');
  }

  protected close(open: boolean): void {
    if (!open) {
      this.editing.set(null);
    }
  }

  protected save(): void {
    const f = this.form;
    const body = {
      code: f.code.trim(),
      name: { fr: f.name.trim(), en: null, ar: f.secondName.trim() || null },
      reportLabel: f.reportLabel.trim() || null,
      nature: f.nature || null,
      defaultHours: f.defaultHours,
      defaultCoefficient: f.defaultCoefficient,
      defaultCredits: f.defaultCredits,
      description: f.description.trim() || null,
      active: f.active,
    };
    const current = this.editing();
    const request =
      current && current !== 'new'
        ? this.api.put(`/pedagogie/subjects/${current.id}`, body)
        : this.api.post('/pedagogie/subjects', body);
    request.subscribe({
      next: () => {
        this.editing.set(null);
        this.error.set(null);
        this.notice.set(current === 'new' ? 'Matière ajoutée.' : 'Matière modifiée.');
        this.load();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private load(): void {
    this.api.get<Subject[]>('/pedagogie/subjects').subscribe({
      next: (list) => this.subjects.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected subjectActions(s: Subject): (RowAction | null)[] {
    const ref = { type: 'Subject', id: s.id, what: `la matière « ${s.name.fr ?? s.code} »` };
    const done = () => this.load();
    return [
      this.act.edit(ref, () => this.open(s)),
      this.act.activation(ref, s.active, done),
      this.act.remove(ref, done),
    ];
  }
}

function emptyForm() {
  return {
    code: '',
    name: '',
    secondName: '',
    reportLabel: '',
    nature: '',
    defaultHours: null as number | null,
    defaultCoefficient: null as number | null,
    defaultCredits: null as number | null,
    description: '',
    active: true,
  };
}
