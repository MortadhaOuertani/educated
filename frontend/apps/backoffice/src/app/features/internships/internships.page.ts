import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ApiService, errorMessage, INTERNSHIP_STATUS, SessionService, LiveService, activeOnly } from '@edu/core';
import {
  RowAction,
  RowActionsComponent,
  RecordActionsDirective,
  RecordViewsComponent,
  RecordCard,
  ComboboxComponent,
  FilterBarComponent,
  FilterField,
  FilterValues,
  IconComponent,
  ModalComponent,
  applyFilters,
  initialsOf,
  optionsOf,
  toneOf,
} from '@edu/ui';
import { Internship, InternshipNature, Teacher } from './internships.model';
import { day } from '../../shared/record-text';
import { RecordActions } from '../../shared/record-actions.service';

const TABS = [
  { value: 'PENDING_APPROVAL', label: 'À valider', empty: 'à valider' },
  { value: 'AUTHORIZED_BY_SUPERVISOR', label: "Autorisés par l'encadrant", empty: "autorisé par l'encadrant" },
  { value: 'VALIDATED', label: 'Validés', empty: 'validé' },
  { value: '', label: 'Tous', empty: '' },
];

/** Colour of the status badge. */
const STATUS_TONE: Record<string, string> = {
  PENDING_APPROVAL: 'badge-info',
  APPROVED: 'badge-success',
  REFUSED: 'badge-danger',
  DEFENSE_REQUESTED: 'badge-warning',
  AUTHORIZED_BY_SUPERVISOR: 'badge-warning',
  AUTHORIZED_TO_DEFEND: 'badge-success',
  DEFENDED: 'badge-success',
  VALIDATED: 'badge-success',
};

/**
 * Stages: approve or refuse declared internships, name the supervisor, give the final defense authorization.
 * The kinds of internship (natures) are listed for reference.
 */
@Component({
  selector: 'edu-internships-page',
  imports: [IconComponent, 
    RowActionsComponent,
    NgTemplateOutlet,
    RecordActionsDirective,
    RecordViewsComponent,
    ComboboxComponent,
    DatePipe,
    FormsModule,
    ModalComponent,
    FilterBarComponent,
  ],
  templateUrl: './internships.page.html',
})
export class InternshipsPage {
  protected readonly statuses = INTERNSHIP_STATUS;
  private readonly api = inject(ApiService);
  protected readonly act = inject(RecordActions);
  protected readonly session = inject(SessionService);

  protected readonly canWrite = this.session.can('Internship', 'WRITE');
  protected readonly natures = signal<InternshipNature[]>([]);
  protected readonly tabs = TABS;
  protected readonly tones = STATUS_TONE;
  protected readonly tone = toneOf;
  protected readonly initials = initialsOf;
  /** Null while loading, so the table shows grey rows. */
  protected readonly internships = signal<Internship[] | null>(null);
  protected readonly emptyLabel = signal(TABS[0].empty);
  protected readonly teachers = signal<Teacher[]>([]);
  protected readonly error = signal<string | null>(null);
  protected status = 'PENDING_APPROVAL';
  protected readonly filterFields: FilterField[] = [
    { key: 'studentName', label: 'Apprenant' },
    { key: 'matricule', label: 'Matricule' },
    { key: 'title', label: 'Sujet' },
    { key: 'companyName', label: 'Entreprise' },
    { key: 'referenceNumber', label: 'Référence' },
    { key: 'academicSupervisorName', label: 'Encadrant' },
    { key: 'startDate', label: 'Début', type: 'date' },
    { key: 'endDate', label: 'Fin', type: 'date' },
    { key: 'status', label: 'Statut', type: 'select', options: optionsOf(INTERNSHIP_STATUS) },
  ];
  protected readonly filters = signal<FilterValues>({});
  protected readonly shown = computed(() => applyFilters(this.internships() ?? [], this.filterFields, this.filters()));
  protected readonly card = (i: ReturnType<typeof this.shown>[number]): RecordCard => ({
    title: i.studentName ?? '—',
    subtitle: i.title,
    status: { label: this.statuses[i.status] ?? i.status, tone: i.status === 'PENDING_APPROVAL' ? 'warning' : 'info' },
    facts: [
      ['Entreprise', i.companyName],
      ['Du', day(i.startDate)],
      ['Au', day(i.endDate)],
      ['Référence', i.referenceNumber],
      ['Encadrant', i.academicSupervisorName],
    ],
  });
  protected readonly natureFields: FilterField[] = [
    { key: 'code', label: 'Code' },
    { key: 'label', label: 'Nature' },
    {
      key: 'requiresDefense',
      label: 'Soutenance',
      type: 'select',
      options: [
        { value: 'true', label: 'Oui' },
        { value: 'false', label: 'Non' },
      ],
    },
    { key: 'minWeeks', label: 'Durée minimale (semaines)' },
  ];
  protected readonly natureFilters = signal<FilterValues>({});
  protected readonly shownNatures = computed(() =>
    applyFilters(this.natures(), this.natureFields, this.natureFilters()),
  );
  protected readonly natureCard = (n: ReturnType<typeof this.shownNatures>[number]): RecordCard => ({
    title: n.label.fr ?? n.code,
    subtitle: n.code,
    measure: n.minWeeks ? { value: n.minWeeks, text: `${n.minWeeks} semaines` } : null,
    status: n.requiresDefense ? { label: 'Avec soutenance', tone: 'info' } : { label: 'Sans soutenance', tone: '' },
  });
  /** The internship being validated (pop-up with the supervisor) or refused (pop-up with the reason). */
  protected readonly current = signal<Internship | null>(null);
  protected readonly approveOpen = signal(false);
  protected readonly refuseOpen = signal(false);
  protected supervisorId = '';
  protected refusalReason = '';

  constructor() {
    // A new Internship sent while the page is open appears without reloading.
    inject(LiveService)
      .work.pipe(takeUntilDestroyed())
      .subscribe((work) => {
        if (work.kind === 'Internship') {
          this.load();
        }
      });
    this.load();
    this.loadNatures();
    if (this.canWrite) {
      this.api.get<Teacher[]>('/pedagogie/teachers').subscribe({
        next: (list) => this.teachers.set(activeOnly(list)),
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
  }

  protected show(status: string): void {
    this.status = status;
    this.emptyLabel.set(TABS.find((tab) => tab.value === status)?.empty ?? '');
    this.internships.set(null);
    this.load();
  }

  protected load(): void {
    this.api.get<Internship[]>('/stages/internships', { status: this.status }).subscribe({
      next: (list) => this.internships.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected startApprove(internship: Internship): void {
    this.current.set(internship);
    this.supervisorId = '';
    this.approveOpen.set(true);
  }

  protected approve(): void {
    const internship = this.current();
    if (internship && this.supervisorId) {
      this.approveOpen.set(false);
      this.send(`/stages/internships/${internship.id}/approve`, { academicSupervisorId: this.supervisorId });
    }
  }

  protected startRefuse(internship: Internship): void {
    this.current.set(internship);
    this.refusalReason = '';
    this.refuseOpen.set(true);
  }

  protected refuse(): void {
    const internship = this.current();
    const reason = this.refusalReason.trim();
    if (internship && reason) {
      this.refuseOpen.set(false);
      this.send(`/stages/internships/${internship.id}/refuse`, { reason });
    }
  }

  private send(path: string, body: unknown): void {
    this.api.post(path, body).subscribe({
      next: () => {
        this.error.set(null);
        this.load();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected internshipActions(i: Internship): (RowAction | null)[] {
    const ref = { type: 'Internship', id: i.id, what: `le stage de ${i.studentName ?? 'cet apprenant'}` };
    const done = () => this.load();
    const pending = i.status === 'PENDING_APPROVAL' ? null : 'déjà traité';
    return [
      this.canWrite ? { kind: 'approve', run: () => this.startApprove(i), off: pending } : null,
      this.canWrite ? { kind: 'refuse', run: () => this.startRefuse(i), off: pending } : null,
      this.act.call(ref, 'open', () => this.api.post(`/stages/internships/${i.id}/authorize-defense`, {}), done, {
        label: 'Autoriser à soutenir',
        off: i.status === 'AUTHORIZED_BY_SUPERVISOR' ? null : "l'encadrant n'a pas encore autorisé",
      }),
      this.act.remove(ref, done),
    ];
  }

  protected natureId: string | null = null;
  protected natureForm = { code: '', label: '', requiresDefense: false, minWeeks: null as number | null };
  protected readonly natureOpen = signal(false);

  protected openNature(n?: InternshipNature): void {
    this.natureId = n?.id ?? null;
    this.natureForm = {
      code: n?.code ?? '',
      label: n?.label.fr ?? '',
      requiresDefense: n?.requiresDefense ?? false,
      minWeeks: n?.minWeeks ?? null,
    };
    this.natureOpen.set(true);
  }

  protected saveNature(): void {
    const path = '/stages/natures';
    const request = this.natureId
      ? this.api.put(`${path}/${this.natureId}`, this.natureForm)
      : this.api.post(path, this.natureForm);
    request.subscribe({
      next: () => {
        this.natureOpen.set(false);
        this.act.say('Nature de stage enregistrée.');
        this.loadNatures();
      },
      error: (e) => this.act.say(errorMessage(e), true),
    });
  }

  protected natureActions(n: InternshipNature): (RowAction | null)[] {
    const ref = { type: 'InternshipNature', id: n.id, what: `la nature « ${n.label.fr ?? n.code} »` };
    return [this.act.edit(ref, () => this.openNature(n)), this.act.remove(ref, () => this.loadNatures())];
  }

  private loadNatures(): void {
    if (this.session.can('InternshipNature', 'READ')) {
      this.api.get<InternshipNature[]>('/stages/natures').subscribe({
        next: (list) => this.natures.set(list),
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
  }
}
