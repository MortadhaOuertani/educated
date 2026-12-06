import { DatePipe, KeyValuePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService, errorMessage, INTERNSHIP_STATUS, SessionService, LiveService, activeOnly } from '@edu/core';
import {
  RowAction,
  RowActionsComponent,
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
import { CurrentYearService } from '../../core/current-year.service';
import { downloadCsv } from '../../shared/download-csv';
import { downloadXlsx } from '../../shared/download-xlsx';
import { RecordActions } from '../../shared/record-actions.service';
import {
  CAMPAIGN_STATE,
  Campaign,
  Company,
  Internship,
  InternshipNature,
  Teacher,
  YEAR_OPTIONS,
  csvCell,
  internshipSheet,
  requiredDocuments,
  documentRows,
  missingDocuments,
  DocumentRow,
  planByTeacher,
  roundRobin,
  yearLabel,
} from './internships.model';

type Tab = 'requests' | 'campaigns' | 'natures';

/** The title of each list (its menu entry). */
const TITLES: Record<Tab, string> = {
  requests: 'Demandes de stage',
  campaigns: 'Sessions de demande',
  natures: 'Types de stage',
};
type Dialog = 'view' | 'edit' | 'approve' | 'refuse' | 'assign' | 'status' | 'campaign' | 'nature' | 'export';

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

/** The empty edit form of an internship. */
function emptyForm() {
  return {
    natureId: '',
    title: '',
    objectives: '',
    startDate: '',
    endDate: '',
    companyId: '',
    newCompany: '',
    academicSupervisorId: '',
    supervisor: { firstName: '', lastName: '', position: '', email: '', phone: '' },
  };
}

/**
 * Stages, for the person in charge of internships:
 * - Demandes: every request with its filters; open, change, approve or refuse, change its status, delete; hand the
 *   selected requests to a permanent teacher or share them out between several (the teachers are notified);
 *   export the shown requests (Excel or CSV).
 * - Sessions de demande: when each niveau (1st to 5th year) declares which kind of internship.
 * - Types de stage: the kinds of internship, their minimum duration and whether they end with a defense.
 */
@Component({
  selector: 'edu-internships-page',
  imports: [IconComponent, RowActionsComponent, ComboboxComponent, DatePipe, KeyValuePipe, FormsModule, ModalComponent, FilterBarComponent],
  templateUrl: './internships.page.html',
})
export class InternshipsPage {
  private readonly api = inject(ApiService);
  protected readonly act = inject(RecordActions);
  protected readonly session = inject(SessionService);
  private readonly year = inject(CurrentYearService);

  protected readonly statuses = INTERNSHIP_STATUS;
  protected readonly tones = STATUS_TONE;
  protected readonly campaignStates = CAMPAIGN_STATE;
  protected readonly years = YEAR_OPTIONS;
  protected readonly yearLabel = yearLabel;
  protected readonly tone = toneOf;
  protected readonly initials = initialsOf;
  protected readonly canWrite = this.session.can('Internship', 'WRITE');
  protected readonly canCreate = this.session.can('Internship', 'CREATE');
  /** Keeps the statuses in their written order. */
  protected readonly keepOrder = () => 0;

  /** The list shown: one menu entry each (route data `tab`). */
  protected readonly tab = signal<Tab>(inject(ActivatedRoute).snapshot.data['tab'] ?? 'requests');
  protected readonly title = TITLES[this.tab()];
  private readonly router = inject(Router);
  protected readonly requiredDocuments = requiredDocuments;
  protected readonly dialog = signal<Dialog | null>(null);

  /** Null while loading, so the table shows grey rows. */
  protected readonly internships = signal<Internship[] | null>(null);
  protected readonly campaigns = signal<Campaign[]>([]);
  protected readonly natures = signal<InternshipNature[]>([]);
  protected readonly teachers = signal<Teacher[]>([]);
  protected readonly companies = signal<Company[]>([]);
  protected readonly permanentTeachers = computed(() =>
    this.teachers().filter((t) => t.employmentType === 'PERMANENT'),
  );

  // ---- Requests: filters
  protected readonly filterFields = computed<FilterField[]>(() => [
    { key: 'status', label: 'Statut', type: 'select', options: optionsOf(INTERNSHIP_STATUS) },
    { key: 'natureId', label: 'Type', type: 'select', options: this.natures().map((n) => ({ value: n.id, label: n.label.fr ?? n.code })) },
    { key: 'campaignId', label: 'Session', type: 'select', options: this.campaigns().map((c) => ({ value: c.id, label: c.name })) },
    { key: 'yearNumber', label: 'Niveau', type: 'select', options: YEAR_OPTIONS },
    { key: 'companyId', label: 'Entreprise', type: 'select', options: this.optionsFrom('companyId', 'companyName') },
    { key: 'academicSupervisorId', label: 'Encadrant académique', type: 'select', options: this.optionsFrom('academicSupervisorId', 'academicSupervisorName') },
    {
      key: 'followUpTeacherId',
      label: 'Enseignant affecté',
      type: 'select',
      options: [{ value: 'none', label: 'Non affectée' }, ...this.optionsFrom('followUpTeacherId', 'followUpTeacherName')],
    },
    { key: 'studentName', label: 'Apprenant' },
    { key: 'matricule', label: 'Matricule' },
    { key: 'title', label: 'Sujet' },
    { key: 'referenceNumber', label: 'Référence' },
    { key: 'startDate', label: 'Début', type: 'date' },
    { key: 'endDate', label: 'Fin', type: 'date' },
  ]);
  protected readonly filters = signal<FilterValues>({});
  protected readonly shown = computed(() =>
    applyFilters(this.internships() ?? [], this.filterFields(), this.filters(), (i, key) => {
      if (key === 'followUpTeacherId') {
        return i.followUpTeacherId ?? 'none';
      }
      return (i as unknown as Record<string, unknown>)[key];
    }),
  );

  // ---- Requests: selection
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  protected readonly selectedRows = computed(() => (this.internships() ?? []).filter((i) => this.selected().has(i.id)));
  protected readonly allChecked = computed(() => this.shown().length > 0 && this.shown().every((i) => this.selected().has(i.id)));

  // ---- Dialog state
  protected readonly current = signal<Internship | null>(null);
  protected supervisorId = '';
  protected refusalReason = '';
  protected newStatus = '';
  protected statusComment = '';
  protected assignTeachers: string[] = [];
  protected assignPick = '';
  protected form = emptyForm();
  protected campaignId: string | null = null;
  protected campaignForm = { name: '', yearNumber: '1', natureId: '', opensOn: '', closesOn: '' };
  protected natureId: string | null = null;
  protected natureForm = {
    code: '',
    label: '',
    requiresDefense: false,
    minWeeks: null as number | null,
    requiresReport: false,
    requiresCertificate: true,
  };

  /** How the selected requests would be shared out between the chosen teachers. */
  /** The hand-out being prepared: request id → teacher id. Requests can be moved before confirming. */
  protected readonly plan = signal<Record<string, string>>({});
  /** The teachers of the hand-out, with their requests (as the pop-up lists them). */
  protected readonly preview = computed(() => {
    const byId = new Map((this.internships() ?? []).map((i) => [i.id, i]));
    return [...planByTeacher(this.plan(), this.assignTeachers).entries()].map(([teacherId, ids]) => ({
      teacherId,
      name: this.teacherName(this.teacherById(teacherId) as Teacher),
      requests: ids.map((id) => byId.get(id)).filter((i): i is Internship => !!i),
    }));
  });

  constructor() {
    // A new request sent while the page is open appears without reloading.
    inject(LiveService)
      .work.pipe(takeUntilDestroyed())
      .subscribe((work) => {
        if (work.kind === 'Internship') {
          this.load();
        }
      });
    // « Voir ses demandes » of a request session opens the requests of that session.
    const campaignId = inject(ActivatedRoute).snapshot.queryParamMap.get('session');
    if (campaignId) {
      this.filters.set({ campaignId });
    }
    this.year.load();
    this.load();
    this.loadCampaigns();
    this.loadNatures();
    this.api.get<Teacher[]>('/pedagogie/teachers').subscribe({
      next: (list) => this.teachers.set(activeOnly(list)),
      error: (e) => this.act.say(errorMessage(e), true),
    });
    this.api.get<Company[]>('/stages/companies').subscribe({
      next: (list) => this.companies.set(list),
      error: () => undefined,
    });
  }

  protected teacherName(t: Teacher): string {
    return `${(t.person.lastName ?? '').toUpperCase()} ${t.person.firstName ?? ''}`.trim();
  }

  protected teacherById(id: string): Teacher | undefined {
    return this.teachers().find((t) => t.id === id);
  }

  protected isOpen(d: Dialog): boolean {
    return this.dialog() === d;
  }

  protected close(open: boolean): void {
    if (!open) {
      this.dialog.set(null);
    }
  }

  // ---- Loading

  protected load(): void {
    this.api.get<Internship[]>('/stages/internships').subscribe({
      next: (list) => {
        this.internships.set(list);
        const ids = new Set(list.map((i) => i.id));
        this.selected.update((s) => new Set([...s].filter((id) => ids.has(id))));
      },
      error: (e) => this.act.say(errorMessage(e), true),
    });
  }

  private loadCampaigns(): void {
    this.api.get<Campaign[]>('/stages/campaigns').subscribe({
      next: (list) => this.campaigns.set(list),
      error: (e) => this.act.say(errorMessage(e), true),
    });
  }

  private loadNatures(): void {
    this.api.get<InternshipNature[]>('/stages/natures').subscribe({
      next: (list) => this.natures.set(list),
      error: (e) => this.act.say(errorMessage(e), true),
    });
  }

  /** The distinct values of a column, for its filter. */
  private optionsFrom(idKey: keyof Internship, labelKey: keyof Internship): { value: string; label: string }[] {
    const seen = new Map<string, string>();
    for (const i of this.internships() ?? []) {
      const id = i[idKey] as string | null;
      if (id && !seen.has(id)) {
        seen.set(id, String(i[labelKey] ?? id));
      }
    }
    return [...seen].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  }

  // ---- Selection

  protected toggle(id: string): void {
    this.selected.update((s) => {
      const next = new Set(s);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  protected clearSelection(): void {
    this.selected.set(new Set());
  }

  protected toggleAll(): void {
    const all = this.allChecked();
    this.selected.set(all ? new Set() : new Set(this.shown().map((i) => i.id)));
  }

  // ---- Row actions

  protected internshipActions(i: Internship): (RowAction | null)[] {
    const ref = { type: 'Internship', id: i.id, what: `le stage de ${i.studentName ?? 'cet apprenant'}` };
    const done = () => this.load();
    const pending = i.status === 'PENDING_APPROVAL' ? null : 'déjà traité';
    return [
      { kind: 'view', label: 'Voir le détail', run: () => this.open('view', i) },
      this.act.edit(ref, () => this.openEdit(i), i.status === 'VALIDATED' ? 'stage validé' : null),
      this.canWrite ? { kind: 'approve', run: () => this.startApprove(i), off: pending } : null,
      this.canWrite ? { kind: 'refuse', run: () => this.startRefuse(i), off: pending } : null,
      this.canWrite ? { kind: 'assign', label: 'Affecter à un enseignant', run: () => this.startAssign([i]), off: pending } : null,
      i.followUpTeacherId
        ? this.act.call(ref, 'undo', () => this.api.post(`/stages/internships/${i.id}/unassign`, {}), done, {
            label: 'Retirer l’affectation',
            confirm: `Retirer la demande de ${i.studentName ?? 'cet apprenant'} à ${i.followUpTeacherName} ?`,
          })
        : null,
      this.act.call(ref, 'open', () => this.api.post(`/stages/internships/${i.id}/authorize-defense`, {}), done, {
        label: 'Autoriser à soutenir',
        off: i.status === 'DEFENSE_REQUESTED' ? null : 'la soutenance n’est pas demandée',
      }),
      i.requiresDefense
        ? null
        : this.act.call(ref, 'approve', () => this.api.post(`/stages/internships/${i.id}/validate`, {}), done, {
            label: 'Valider le stage',
            confirm: `Valider le stage de ${i.studentName ?? 'cet apprenant'} ? Il sera terminé.`,
            off: this.validateOff(i),
          }),
      this.canWrite ? { kind: 'status', run: () => this.startStatus(i) } : null,
      this.act.remove(ref, done),
    ];
  }

  /** Why an internship without defense cannot be validated yet (null when it can). */
  private validateOff(i: Internship): string | null {
    if (i.status !== 'APPROVED') {
      return i.status === 'VALIDATED' ? 'déjà validé' : 'stage non approuvé';
    }
    const missing = missingDocuments(this.documentsOf(i));
    return missing ? `il manque ${missing}` : null;
  }

  // ---- Documents (detail pop-up): the office opens, uploads, replaces or removes them

  protected documentsOf(i: Internship): DocumentRow[] {
    return documentRows(
      this.natures().find((n) => n.id === i.natureId),
      i.documents ?? [],
    );
  }

  protected missingOf(i: Internship): string {
    return missingDocuments(this.documentsOf(i));
  }

  protected openDocument(i: Internship, row: DocumentRow): void {
    if (!row.document) {
      return;
    }
    this.api.get<{ url: string }>(`/stages/internships/${i.id}/documents/${row.document.id}/link`).subscribe({
      next: (link) => window.open(link.url, '_blank', 'noopener'),
      error: (e) => this.act.say(errorMessage(e), true),
    });
  }

  protected uploadDocument(i: Internship, row: DocumentRow, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    const form = new FormData();
    form.append('documentType', row.type);
    form.append('file', file);
    this.api.postForm<Internship>(`/stages/internships/${i.id}/documents`, form).subscribe({
      next: (saved) => this.documentsChanged(saved, row.type === 'REPORT' ? 'Rapport déposé.' : `${row.label} déposée.`),
      error: (e) => this.act.say(errorMessage(e), true),
    });
  }

  protected removeDocument(i: Internship, row: DocumentRow): void {
    if (!row.document || !window.confirm(`Supprimer ${row.label.toLowerCase()} de ${i.studentName ?? 'cet apprenant'} ?`)) {
      return;
    }
    this.api.delete<Internship>(`/stages/internships/${i.id}/documents/${row.document.id}`).subscribe({
      next: (saved) => this.documentsChanged(saved, 'Document supprimé.'),
      error: (e) => this.act.say(errorMessage(e), true),
    });
  }

  private documentsChanged(saved: Internship, message: string): void {
    this.current.set(saved);
    this.act.say(message);
    this.load();
  }

  protected open(d: Dialog, i: Internship): void {
    this.current.set(i);
    this.dialog.set(d);
  }

  protected startApprove(i: Internship): void {
    this.supervisorId = i.academicSupervisorId ?? i.followUpTeacherId ?? '';
    this.open('approve', i);
  }

  protected approve(): void {
    const i = this.current();
    if (i) {
      this.send(`/stages/internships/${i.id}/approve`, { academicSupervisorId: this.supervisorId || null }, 'Stage validé.');
    }
  }

  protected startRefuse(i: Internship): void {
    this.refusalReason = '';
    this.open('refuse', i);
  }

  protected refuse(): void {
    const i = this.current();
    const reason = this.refusalReason.trim();
    if (i && reason) {
      this.send(`/stages/internships/${i.id}/refuse`, { reason }, 'Stage refusé : l’apprenant voit le motif.');
    }
  }

  protected startStatus(i: Internship): void {
    this.newStatus = i.status;
    this.statusComment = '';
    this.open('status', i);
  }

  protected changeStatus(): void {
    const i = this.current();
    if (i && this.newStatus) {
      this.send(`/stages/internships/${i.id}/status`, { status: this.newStatus, comment: this.statusComment.trim() || null }, 'Statut changé.');
    }
  }

  // ---- Edit

  protected openEdit(i: Internship): void {
    this.form = {
      natureId: i.natureId,
      title: i.title,
      objectives: i.objectives ?? '',
      startDate: i.startDate,
      endDate: i.endDate,
      companyId: i.companyId,
      newCompany: '',
      academicSupervisorId: i.academicSupervisorId ?? '',
      supervisor: {
        firstName: i.supervisor?.firstName ?? '',
        lastName: i.supervisor?.lastName ?? '',
        position: i.supervisor?.position ?? '',
        email: i.supervisor?.email ?? '',
        phone: i.supervisor?.phone ?? '',
      },
    };
    this.open('edit', i);
  }

  protected saveEdit(): void {
    const i = this.current();
    if (!i) {
      return;
    }
    const f = this.form;
    const body = {
      natureId: f.natureId,
      title: f.title,
      objectives: f.objectives || null,
      startDate: f.startDate,
      endDate: f.endDate,
      companyId: f.companyId || null,
      newCompany: f.companyId ? null : { name: f.newCompany.trim() },
      academicSupervisorId: f.academicSupervisorId || null,
      supervisor: f.supervisor.lastName.trim() ? f.supervisor : null,
    };
    this.api.put(`/stages/internships/${i.id}`, body).subscribe({
      next: () => {
        this.dialog.set(null);
        this.act.say('Stage enregistré.');
        this.load();
      },
      error: (e) => this.act.say(errorMessage(e), true),
    });
  }

  // ---- Hand-out to teachers

  protected startAssign(list: Internship[]): void {
    this.selected.set(new Set(list.map((i) => i.id)));
    this.assignTeachers = [];
    this.assignPick = '';
    this.plan.set({});
    this.dialog.set('assign');
  }

  protected addAssignTeacher(id: string): void {
    if (id && !this.assignTeachers.includes(id)) {
      this.assignTeachers = [...this.assignTeachers, id];
    }
    this.assignPick = '';
    this.updatePreview();
  }

  /** Every permanent teacher: the requests are shared out between all of them. */
  protected addAllPermanent(): void {
    this.assignTeachers = this.permanentTeachers().map((t) => t.id);
    this.updatePreview();
  }

  protected removeAssignTeacher(id: string): void {
    this.assignTeachers = this.assignTeachers.filter((t) => t !== id);
    this.updatePreview();
  }

  /** Teachers added or removed: the requests are shared out again in turn. */
  private updatePreview(): void {
    this.plan.set(roundRobin([...this.selected()], this.assignTeachers));
  }

  /** Moves one request to another teacher of the hand-out, without leaving the pop-up. */
  protected moveRequest(internshipId: string, teacherId: string): void {
    if (teacherId) {
      this.plan.update((plan) => ({ ...plan, [internshipId]: teacherId }));
    }
  }

  /** One call per teacher with their requests, so each gets exactly the ones planned. */
  protected assign(): void {
    const calls = this.preview()
      .filter((p) => p.requests.length > 0)
      .map((p) =>
        this.api.post<Internship[]>('/stages/internships/assign', {
          internshipIds: p.requests.map((i) => i.id),
          teacherIds: [p.teacherId],
        }),
      );
    forkJoin(calls).subscribe({
      next: (lists) => {
        const count = lists.reduce((n, list) => n + list.length, 0);
        this.dialog.set(null);
        this.act.say(`${count} demande${count > 1 ? 's' : ''} affectée${count > 1 ? 's' : ''} : les enseignants sont notifiés.`);
        this.selected.set(new Set());
        this.load();
      },
      error: (e) => this.act.say(errorMessage(e), true),
    });
  }

  // ---- Export

  protected exportRows(): Internship[] {
    return this.selected().size ? this.selectedRows() : this.shown();
  }

  protected export(format: 'xlsx' | 'csv'): void {
    const sheet = internshipSheet(this.exportRows(), (s) => this.statuses[s] ?? s);
    const day = new Date().toISOString().slice(0, 10);
    if (format === 'xlsx') {
      downloadXlsx(`stages-${day}.xlsx`, [{ name: 'Stages', ...sheet }]);
    } else {
      const lines = [sheet.header, ...sheet.rows].map((row) => row.map(csvCell).join(';'));
      downloadCsv(`stages-${day}.csv`, lines.join('\r\n'));
    }
    this.dialog.set(null);
  }

  // ---- Request sessions

  protected openCampaign(c?: Campaign): void {
    this.campaignId = c?.id ?? null;
    this.campaignForm = {
      name: c?.name ?? '',
      yearNumber: String(c?.yearNumber ?? 1),
      natureId: c?.natureId ?? '',
      opensOn: c?.opensOn ?? '',
      closesOn: c?.closesOn ?? '',
    };
    this.dialog.set('campaign');
  }

  protected saveCampaign(): void {
    const f = this.campaignForm;
    const academicYearId = this.campaigns().find((c) => c.id === this.campaignId)?.academicYearId ?? this.year.year()?.id;
    const body = { ...f, yearNumber: Number(f.yearNumber), academicYearId };
    const request = this.campaignId
      ? this.api.put(`/stages/campaigns/${this.campaignId}`, body)
      : this.api.post('/stages/campaigns', body);
    request.subscribe({
      next: () => {
        this.dialog.set(null);
        this.act.say('Session de demande enregistrée.');
        this.loadCampaigns();
      },
      error: (e) => this.act.say(errorMessage(e), true),
    });
  }

  protected campaignActions(c: Campaign): (RowAction | null)[] {
    const ref = { type: 'Internship', id: c.id, what: `la session « ${c.name} »` };
    return [
      {
        kind: 'view',
        label: 'Voir ses demandes',
        run: () => this.router.navigate(['/stages'], { queryParams: { session: c.id } }),
      },
      this.act.edit(ref, () => this.openCampaign(c)),
      this.act.remove({ ...ref, type: 'InternshipCampaign' }, () => this.loadCampaigns(), c.requests > 0 ? 'des demandes y sont déposées' : null),
    ];
  }

  // ---- Kinds of internship

  protected openNature(n?: InternshipNature): void {
    this.natureId = n?.id ?? null;
    this.natureForm = {
      code: n?.code ?? '',
      label: n?.label.fr ?? '',
      requiresDefense: n?.requiresDefense ?? false,
      minWeeks: n?.minWeeks ?? null,
      requiresReport: n?.requiresReport ?? false,
      requiresCertificate: n?.requiresCertificate ?? true,
    };
    this.dialog.set('nature');
  }

  protected saveNature(): void {
    const path = '/stages/natures';
    const request = this.natureId ? this.api.put(`${path}/${this.natureId}`, this.natureForm) : this.api.post(path, this.natureForm);
    request.subscribe({
      next: () => {
        this.dialog.set(null);
        this.act.say('Type de stage enregistré.');
        this.loadNatures();
      },
      error: (e) => this.act.say(errorMessage(e), true),
    });
  }

  protected natureActions(n: InternshipNature): (RowAction | null)[] {
    const ref = { type: 'InternshipNature', id: n.id, what: `le type « ${n.label.fr ?? n.code} »` };
    return [this.act.edit(ref, () => this.openNature(n)), this.act.remove(ref, () => this.loadNatures())];
  }

  private send(path: string, body: unknown, done: string): void {
    this.api.post(path, body).subscribe({
      next: () => {
        this.dialog.set(null);
        this.act.say(done);
        this.load();
      },
      error: (e) => this.act.say(errorMessage(e), true),
    });
  }
}
