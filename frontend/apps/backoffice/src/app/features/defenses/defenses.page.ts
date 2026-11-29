import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ApiService, JURY_ROLE, SessionService, errorMessage, shortTime, activeOnly } from '@edu/core';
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
  optionsOf,
  EmptyStateComponent,
} from '@edu/ui';
import { CurrentYearService } from '../../core/current-year.service';

type Dialog = 'session' | 'jury' | 'defense' | 'grade' | 'company';
/** A defense with the jury it is in, for the one table of the session's defenses. */
type DefenseRow = Defense & { juryCode: string; juryDate: string };
import {
  Company,
  DEFENSE_STATUS,
  Defense,
  DefenseSession,
  Jury,
  ReadyInternship,
  RoomOption,
  TeacherOption,
  gradeIsValid,
} from './defenses.model';
import { day, hour } from '../../shared/record-text';
import { RecordActions } from '../../shared/record-actions.service';

type Tab = 'sessions' | 'companies';

/** The title of each list (its menu entry). */
const TITLES: Record<Tab, string> = {
  sessions: 'Sessions et jurys',
  companies: "Entreprises d'accueil",
};

/** Soutenances: defense sessions and their juries, scheduling the defenses, grades and publication; host companies. */
@Component({
  selector: 'edu-defenses-page',
  imports: [
    EmptyStateComponent,
    RowActionsComponent,
    NgTemplateOutlet,
    RecordActionsDirective,
    RecordViewsComponent,
    ComboboxComponent,
    DatePipe,
    DecimalPipe,
    FormsModule,
    IconComponent,
    ModalComponent,
    FilterBarComponent,
  ],
  templateUrl: './defenses.page.html',
})
export class DefensesPage {
  protected readonly session = inject(SessionService);
  private readonly api = inject(ApiService);
  protected readonly act = inject(RecordActions);
  private readonly year = inject(CurrentYearService);

  protected readonly juryRoles = JURY_ROLE;
  protected readonly defenseStatus = DEFENSE_STATUS;
  protected readonly time = shortTime;
  /** The list shown: one menu entry each (route data `tab`). */
  protected readonly tab = signal<Tab>(inject(ActivatedRoute).snapshot.data['tab'] ?? 'sessions');
  protected readonly title = TITLES[this.tab()];
  protected readonly sessions = signal<DefenseSession[]>([]);
  protected readonly selected = signal<DefenseSession | null>(null);
  protected readonly juries = signal<Jury[]>([]);
  protected readonly ready = signal<ReadyInternship[]>([]);
  protected readonly companies = signal<Company[]>([]);
  protected readonly teachers = signal<TeacherOption[]>([]);
  protected readonly rooms = signal<RoomOption[]>([]);
  protected readonly grades = signal<Record<string, number | null>>({});
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly dialog = signal<Dialog | null>(null);
  /** The defense whose grade is open in the "Noter" pop-up. */
  protected readonly grading = signal<DefenseRow | null>(null);

  protected readonly sessionFields: FilterField[] = [
    { key: 'name', label: 'Session' },
    { key: 'startDate', label: 'Premier jour', type: 'date' },
    { key: 'endDate', label: 'Dernier jour', type: 'date' },
  ];
  protected readonly sessionFilters = signal<FilterValues>({});
  protected readonly shownSessions = computed(() =>
    applyFilters(this.sessions(), this.sessionFields, this.sessionFilters()),
  );
  protected readonly juryFields: FilterField[] = [
    { key: 'code', label: 'Jury' },
    { key: 'juryDate', label: 'Date', type: 'date' },
    { key: 'members', label: 'Membre' },
  ];
  protected readonly juryFilters = signal<FilterValues>({});
  protected readonly shownJuries = computed(() =>
    applyFilters(this.juries(), this.juryFields, this.juryFilters(), (jury, key) =>
      key === 'members' ? jury.members.map((m) => m.name).join(', ') : jury[key as keyof Jury],
    ),
  );
  protected readonly juryCard = (j: ReturnType<typeof this.shownJuries>[number]): RecordCard => ({
    title: j.code,
    subtitle: day(j.juryDate),
    facts: [
      ['Membres', this.members(j)],
      ['Soutenances', j.defenses.length],
    ],
  });
  protected readonly defenses = computed<DefenseRow[]>(() =>
    this.juries().flatMap((j) => j.defenses.map((d) => ({ ...d, juryCode: j.code, juryDate: j.juryDate }))),
  );
  protected readonly defenseFields: FilterField[] = [
    { key: 'juryCode', label: 'Jury' },
    { key: 'juryDate', label: 'Date', type: 'date' },
    { key: 'studentName', label: 'Apprenant' },
    { key: 'internshipTitle', label: 'Sujet' },
    { key: 'status', label: 'État', type: 'select', options: optionsOf(DEFENSE_STATUS) },
    {
      key: 'published',
      label: 'Note publiée',
      type: 'select',
      options: [
        { value: 'true', label: 'Oui' },
        { value: 'false', label: 'Non' },
      ],
    },
  ];
  protected readonly defenseFilters = signal<FilterValues>({});
  protected readonly shownDefenses = computed(() =>
    applyFilters(this.defenses(), this.defenseFields, this.defenseFilters()),
  );
  protected readonly defenseCard = (d: ReturnType<typeof this.shownDefenses>[number]): RecordCard => ({
    title: d.studentName ?? d.internshipTitle,
    subtitle: `${hour(d.startTime)} à ${hour(d.endTime)}`,
    group: d.juryCode,
    span: { start: d.juryDate, end: d.juryDate },
    status: d.published
      ? { label: 'Publiée', tone: 'success' }
      : { label: DEFENSE_STATUS[d.status] ?? d.status, tone: 'info' },
    facts: [
      ['Sujet', d.internshipTitle],
      ['Le', day(d.juryDate)],
      ['Note', d.grade === null ? null : `${d.grade} / 20`],
      ['Mention', d.mention],
    ],
  });
  protected readonly companyFields: FilterField[] = [
    { key: 'name', label: 'Entreprise' },
    { key: 'sector', label: 'Secteur' },
    { key: 'email', label: 'Contact' },
    {
      key: 'partner',
      label: 'Partenaire',
      type: 'select',
      options: [
        { value: 'true', label: 'Oui' },
        { value: 'false', label: 'Non' },
      ],
    },
  ];
  protected readonly companyFilters = signal<FilterValues>({});
  protected readonly shownCompanies = computed(() =>
    applyFilters(this.companies(), this.companyFields, this.companyFilters()),
  );
  protected readonly companyCard = (c: ReturnType<typeof this.shownCompanies>[number]): RecordCard => ({
    title: c.name,
    subtitle: c.sector,
    group: c.sector ?? 'Autre secteur',
    status: c.partner ? { label: 'Partenaire', tone: 'success' } : null,
    facts: [
      ['Secteur', c.sector],
      ['E-mail', c.email],
    ],
  });

  protected newSession = { name: '', startDate: '', endDate: '', requestsOpenFrom: '', requestsOpenTo: '' };
  protected newJury = { code: '', juryDate: '', roomId: '', presidentId: '', reporterId: '', externalName: '' };
  protected newDefense = { internshipId: '', juryId: '', startTime: '09:00', endTime: '10:00' };
  protected newCompany = { name: '', sector: '', email: '', phone: '', partner: true };
  protected editId: string | null = null;
  private sessionYear: string | undefined;
  private companyAddress: unknown = null;
  private otherMembers: Jury['members'] = [];

  constructor() {
    this.year.load();
    this.loadSessions();
    this.loadCompanies();
    this.api.get<TeacherOption[]>('/pedagogie/teachers').subscribe({
      next: (list) => this.teachers.set(activeOnly(list)),
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.api.get<RoomOption[]>('/parametrage/rooms').subscribe({
      next: (list) => this.rooms.set(activeOnly(list)),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected teacherLabel(t: TeacherOption): string {
    return `${(t.person.lastName ?? '').toUpperCase()} ${t.person.firstName ?? ''}`.trim();
  }

  protected isOpen(dialog: Dialog): boolean {
    return this.dialog() === dialog;
  }

  protected closeDialog(open: boolean): void {
    if (!open) {
      this.dialog.set(null);
    }
  }

  protected members(jury: Jury): string {
    return jury.members.map((m) => `${m.name} (${this.juryRoles[m.role] ?? m.role})`).join(' · ');
  }

  protected startGrade(defense: DefenseRow): void {
    this.grading.set(defense);
    this.grades.update((all) => ({ ...all, [defense.id]: defense.grade }));
    this.dialog.set('grade');
  }

  protected open(defenseSession: DefenseSession): void {
    this.selected.set(defenseSession);
    this.notice.set(null);
    this.loadJuries(defenseSession.id);
    this.loadReady();
  }

  protected openSession(d?: DefenseSession): void {
    this.editId = d?.id ?? null;
    this.newSession = {
      name: d?.name ?? '',
      startDate: d?.startDate ?? '',
      endDate: d?.endDate ?? '',
      requestsOpenFrom: d?.requestsOpenFrom ?? '',
      requestsOpenTo: d?.requestsOpenTo ?? '',
    };
    this.sessionYear = d?.academicYearId ?? this.year.year()?.id;
    this.dialog.set('session');
  }

  protected createSession(): void {
    const s = this.newSession;
    const body = {
      ...s,
      academicYearId: this.sessionYear,
      requestsOpenFrom: s.requestsOpenFrom || null,
      requestsOpenTo: s.requestsOpenTo || null,
    };
    this.save<DefenseSession>('/stages/defense-sessions', body, 'Session enregistrée.', (saved) => {
      this.loadSessions();
      this.open(saved);
    });
  }

  protected openJury(j?: Jury): void {
    const teacher = (role: string) => j?.members.find((m) => m.role === role && m.teacherId)?.teacherId ?? '';
    this.editId = j?.id ?? null;
    this.newJury = {
      code: j?.code ?? '',
      juryDate: j?.juryDate ?? '',
      roomId: j?.roomId ?? '',
      presidentId: teacher('PRESIDENT'),
      reporterId: teacher('REPORTER'),
      externalName: j?.members.find((m) => !m.teacherId)?.name ?? '',
    };
    // The members the form has no field for stay in the jury.
    const external = j?.members.find((m) => !m.teacherId);
    this.otherMembers = (j?.members ?? []).filter(
      (m) => m !== external && m.teacherId !== this.newJury.presidentId && m.teacherId !== this.newJury.reporterId,
    );
    this.dialog.set('jury');
  }

  protected createJury(defenseSession: DefenseSession): void {
    const j = this.newJury;
    const members = [{ teacherId: j.presidentId, role: 'PRESIDENT' }];
    if (j.reporterId) {
      members.push({ teacherId: j.reporterId, role: 'REPORTER' });
    }
    const external = j.externalName.trim() ? [{ externalName: j.externalName.trim(), role: 'MEMBER' }] : [];
    const others = this.otherMembers.map((m) =>
      m.teacherId ? { teacherId: m.teacherId, role: m.role } : { externalName: m.name, role: m.role },
    );
    const body = {
      defenseSessionId: defenseSession.id,
      code: j.code.trim(),
      juryDate: j.juryDate,
      roomId: j.roomId || null,
      members: [...members, ...external, ...others],
    };
    this.save('/stages/juries', body, 'Jury enregistré.', () => this.loadJuries(defenseSession.id));
  }

  protected openDefense(d?: DefenseRow): void {
    this.editId = d?.id ?? null;
    this.newDefense = {
      internshipId: d?.internshipId ?? '',
      juryId: d?.juryId ?? '',
      startTime: d ? shortTime(d.startTime) : '09:00',
      endTime: d ? shortTime(d.endTime) : '10:00',
    };
    this.dialog.set('defense');
  }

  protected schedule(defenseSession: DefenseSession): void {
    this.save('/stages/defenses', this.newDefense, "Enregistré : l'apprenant voit la date, l'heure et le jury.", () => {
      this.loadJuries(defenseSession.id);
      this.loadReady();
    });
  }

  /** Creates, or saves the record being edited. */
  private save<T>(path: string, body: object, message: string, reload: (saved: T) => void): void {
    const request = this.editId ? this.api.put<T>(`${path}/${this.editId}`, body) : this.api.post<T>(path, body);
    request.subscribe({
      next: (saved) => {
        this.dialog.set(null);
        this.done(message);
        reload(saved);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected setGrade(defense: Defense, value: string): void {
    this.grades.update((all) => ({ ...all, [defense.id]: value === '' ? null : Number(value) }));
  }

  protected saveGrade(defense: Defense, defenseSession: DefenseSession): void {
    const grade = this.grades()[defense.id] ?? null;
    if (!gradeIsValid(grade)) {
      this.error.set('La note doit être comprise entre 0 et 20.');
      return;
    }
    this.api.patch(`/stages/defenses/${defense.id}/grade`, { grade }).subscribe({
      next: () => {
        this.dialog.set(null);
        this.done('Note enregistrée.');
        this.loadJuries(defenseSession.id);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected openCompany(c?: Company): void {
    this.editId = c?.id ?? null;
    this.companyAddress = c?.address ?? null;
    this.newCompany = {
      name: c?.name ?? '',
      sector: c?.sector ?? '',
      email: c?.email ?? '',
      phone: c?.phone ?? '',
      partner: c?.partner ?? true,
    };
    this.dialog.set('company');
  }

  protected createCompany(): void {
    const c = this.newCompany;
    const body = {
      name: c.name.trim(),
      sector: c.sector || null,
      email: c.email || null,
      phone: c.phone || null,
      address: this.companyAddress,
      partner: c.partner,
    };
    this.save('/stages/companies', body, 'Entreprise enregistrée.', () => this.loadCompanies());
  }

  private done(message: string): void {
    this.error.set(null);
    this.notice.set(message);
  }

  private loadSessions(): void {
    this.api.get<DefenseSession[]>('/stages/defense-sessions').subscribe({
      next: (list) => this.sessions.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadJuries(sessionId: string): void {
    this.api.get<Jury[]>('/stages/juries', { defenseSessionId: sessionId }).subscribe({
      next: (list) => this.juries.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadReady(): void {
    this.api.get<ReadyInternship[]>('/stages/internships', { status: 'AUTHORIZED_TO_DEFEND' }).subscribe({
      next: (list) => this.ready.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadCompanies(): void {
    this.api.get<Company[]>('/stages/companies', { all: true }).subscribe({
      next: (list) => this.companies.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected sessionActions(s: DefenseSession): (RowAction | null)[] {
    const ref = { type: 'DefenseSession', id: s.id, what: `la session « ${s.name} »` };
    return [
      { kind: 'view', label: 'Voir les jurys et soutenances', run: () => this.open(s) },
      this.act.edit(ref, () => this.openSession(s)),
      this.act.remove(ref, () => {
        this.selected.set(null);
        this.loadSessions();
      }),
    ];
  }

  protected companyActions(c: Company): (RowAction | null)[] {
    const ref = { type: 'Company', id: c.id, what: `l’entreprise « ${c.name} »` };
    const done = () => this.loadCompanies();
    return [
      this.act.edit(ref, () => this.openCompany(c)),
      this.act.activation(ref, c.active, done),
      this.act.remove(ref, done),
    ];
  }

  protected juryActions(j: Jury): (RowAction | null)[] {
    const ref = { type: 'Jury', id: j.id, what: `le jury « ${j.code} »` };
    return [this.act.edit(ref, () => this.openJury(j)), this.act.remove(ref, () => this.reloadJuries())];
  }

  protected defenseActions(d: DefenseRow): (RowAction | null)[] {
    const ref = { type: 'Defense', id: d.id, what: `la soutenance de ${d.studentName ?? 'cet apprenant'}` };
    const done = () => this.reloadJuries();
    const locked = d.published ? 'note publiée' : null;
    return [
      this.act.edit(ref, () => this.openDefense(d), locked),
      this.session.can('Defense', 'WRITE') ? { kind: 'grade', run: () => this.startGrade(d), off: locked } : null,
      d.published
        ? this.act.state(ref, 'unpublish', 'UNPUBLISH', done, { label: 'Dépublier la note' })
        : this.act.call(ref, 'publish', () => this.api.post(`/stages/defenses/${d.id}/publish`, {}), done, {
            label: 'Publier la note',
            confirm: `Publier la note de ${d.studentName} ? L'apprenant la verra.`,
            off: d.grade === null ? 'pas encore notée' : null,
          }),
      this.act.remove(ref, done, locked),
    ];
  }

  private reloadJuries(): void {
    const opened = this.selected();
    if (opened) {
      this.loadJuries(opened.id);
    }
  }
}
