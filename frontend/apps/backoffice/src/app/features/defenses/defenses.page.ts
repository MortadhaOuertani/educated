import { DatePipe, DecimalPipe, KeyValuePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService, JURY_ROLE, SessionService, errorMessage, shortTime, activeOnly } from '@edu/core';
import { RowAction, RowActionsComponent, RecordActionsDirective, RecordViewsComponent, RecordCard, ComboboxComponent, FilterBarComponent, FilterField, FilterValues, IconComponent, ModalComponent, applyFilters, optionsOf, EmptyStateComponent, toastSignal } from '@edu/ui';
import { CurrentYearService } from '../../core/current-year.service';

type Dialog = 'session' | 'jury' | 'defense' | 'grade' | 'company' | 'mention';

/** One member line of the jury form. */
export interface JuryMemberRow {
  role: string;
  teacherId: string;
  externalName: string;
}

/** The rows of a new jury: a president, a reporter, then members. */
export function juryRows(count: number): JuryMemberRow[] {
  return Array.from({ length: count }, (_, i) => ({
    role: i === 0 ? 'PRESIDENT' : i === 1 ? 'REPORTER' : 'MEMBER',
    teacherId: '',
    externalName: '',
  }));
}
/** A defense with its jury, the jury's president and its session, for the table of defenses. */
type DefenseRow = Defense & {
  juryCode: string;
  juryDate: string;
  president: string | null;
  defenseSessionId: string;
  sessionName: string;
};
import {
  Company,
  DEFENSE_STATUS,
  Defense,
  DefenseSession,
  Jury,
  Mention,
  ReadyInternship,
  RoomOption,
  TeacherOption,
  gradeIsValid,
  presidentOf,
  suggestMention,
} from './defenses.model';
import { day, hour } from '../../shared/record-text';
import { RecordActions } from '../../shared/record-actions.service';

type Tab = 'sessions' | 'juries' | 'defenses' | 'companies' | 'mentions';

/** The title of each list (its menu entry). */
const TITLES: Record<Tab, string> = {
  sessions: 'Sessions de soutenance',
  juries: 'Jurys',
  defenses: 'Soutenances',
  companies: "Entreprises d'accueil",
  mentions: 'Mentions',
};

/**
 * Stages, one menu entry per list: defense sessions, their juries, the defenses (planning, grade and mention,
 * publication), the mentions, and host companies.
 */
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
    KeyValuePipe,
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
  /** Keeps the roles in their written order (president first). */
  protected readonly keepOrder = () => 0;
  protected readonly defenseStatus = DEFENSE_STATUS;
  protected readonly presidentOf = presidentOf;
  protected readonly time = shortTime;
  /** The list shown: one menu entry each (route data `tab`). */
  protected readonly tab = signal<Tab>(inject(ActivatedRoute).snapshot.data['tab'] ?? 'sessions');
  protected readonly title = TITLES[this.tab()];
  protected readonly sessions = signal<DefenseSession[]>([]);
  protected readonly juries = signal<Jury[]>([]);
  protected readonly ready = signal<ReadyInternship[]>([]);
  protected readonly companies = signal<Company[]>([]);
  protected readonly mentions = signal<Mention[]>([]);
  protected readonly teachers = signal<TeacherOption[]>([]);
  protected readonly rooms = signal<RoomOption[]>([]);
  protected readonly grades = signal<Record<string, number | null>>({});
  /** The mention chosen in the « Noter » pop-up ('' = none). */
  protected gradeMentionId = '';
  /** The mention was picked by hand: a new grade no longer changes it. */
  private mentionPicked = false;
  protected readonly error = toastSignal('error');
  protected readonly notice = toastSignal('success');

  protected readonly dialog = signal<Dialog | null>(null);
  /** The defense whose grade is open in the "Noter" pop-up. */
  protected readonly grading = signal<DefenseRow | null>(null);

  protected readonly sessionFields: FilterField[] = [
    { key: 'name', label: 'Session' },
    { key: 'startDate', label: 'Premier jour', type: 'date' },
    { key: 'endDate', label: 'Dernier jour', type: 'date' },
  ];
  protected readonly sessionFilters = signal<FilterValues>({});
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  /** The session filter, as the defense sessions' names. */
  private readonly sessionOptions = computed(() => this.sessions().map((s) => ({ value: s.id, label: s.name })));
  protected sessionName(id: string): string {
    return this.sessions().find((s) => s.id === id)?.name ?? '';
  }
  protected readonly shownSessions = computed(() =>
    applyFilters(this.sessions(), this.sessionFields, this.sessionFilters()),
  );
  protected readonly juryFields = computed<FilterField[]>(() => [
    { key: 'defenseSessionId', label: 'Session', type: 'select', options: this.sessionOptions() },
    { key: 'code', label: 'Jury' },
    { key: 'juryDate', label: 'Date', type: 'date' },
    { key: 'members', label: 'Membre' },
  ]);
  protected readonly juryFilters = signal<FilterValues>(this.sessionFromLink());
  protected readonly shownJuries = computed(() =>
    applyFilters(this.juries(), this.juryFields(), this.juryFilters(), (jury, key) =>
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
    this.juries().flatMap((j) =>
      j.defenses.map((d) => ({
        ...d,
        juryCode: j.code,
        juryDate: j.juryDate,
        president: presidentOf(j),
        defenseSessionId: j.defenseSessionId,
        sessionName: this.sessionName(j.defenseSessionId),
      })),
    ),
  );
  protected readonly defenseFields = computed<FilterField[]>(() => [
    { key: 'defenseSessionId', label: 'Session', type: 'select', options: this.sessionOptions() },
    { key: 'juryCode', label: 'Jury' },
    { key: 'president', label: 'Président' },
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
    { key: 'mention', label: 'Mention', type: 'select', options: this.mentions().map((m) => ({ value: m.label, label: m.label })) },
  ]);
  protected readonly defenseFilters = signal<FilterValues>(this.sessionFromLink());
  protected readonly shownDefenses = computed(() =>
    applyFilters(this.defenses(), this.defenseFields(), this.defenseFilters()),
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
      ['Président', d.president],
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
  protected newJury = { defenseSessionId: '', code: '', juryDate: '', roomId: '' };
  protected newMention = { label: '', minGrade: null as number | null };
  /** The jury's members, one row each: a teacher, or an external member by name. Three by default. */
  protected juryMembers: JuryMemberRow[] = juryRows(3);
  protected newDefense = { internshipId: '', juryId: '', startTime: '09:00', endTime: '10:00' };
  protected newCompany = { name: '', sector: '', email: '', phone: '', partner: true };
  protected editId: string | null = null;
  private sessionYear: string | undefined;
  private companyAddress: unknown = null;

  constructor() {
    this.year.load();
    this.loadSessions();
    const tab = this.tab();
    if (tab === 'companies') {
      this.loadCompanies();
    }
    if (tab === 'juries' || tab === 'defenses') {
      this.loadJuries();
    }
    if (tab === 'defenses') {
      this.loadReady();
    }
    if (tab === 'defenses' || tab === 'mentions') {
      this.loadMentions();
    }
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

  /** `?session=` from « Voir les jurys / soutenances » of a session filters the list on it. */
  private sessionFromLink(): FilterValues {
    const id = this.route.snapshot.queryParamMap.get('session');
    return id ? { defenseSessionId: id } : {};
  }

  protected startGrade(defense: DefenseRow): void {
    this.grading.set(defense);
    this.grades.update((all) => ({ ...all, [defense.id]: defense.grade }));
    this.gradeMentionId = this.mentions().find((m) => m.label === defense.mention)?.id ?? '';
    this.mentionPicked = !!defense.mention;
    this.dialog.set('grade');
  }

  /** The defense session of a jury being created: its days bound the jury's date. */
  protected juryDays(): DefenseSession | null {
    return this.sessions().find((s) => s.id === this.newJury.defenseSessionId) ?? null;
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
    this.save<DefenseSession>('/stages/defense-sessions', body, 'Session enregistrée.', () => this.loadSessions());
  }

  protected openJury(j?: Jury): void {
    this.editId = j?.id ?? null;
    this.newJury = {
      defenseSessionId: j?.defenseSessionId ?? this.juryFilters()['defenseSessionId'] ?? this.sessions()[0]?.id ?? '',
      code: j?.code ?? '',
      juryDate: j?.juryDate ?? '',
      roomId: j?.roomId ?? '',
    };
    this.juryMembers = j
      ? j.members.map((m) => ({ role: m.role, teacherId: m.teacherId ?? '', externalName: m.teacherId ? '' : (m.name ?? '') }))
      : juryRows(3);
    this.dialog.set('jury');
  }

  /** The number of members changed: rows are added (as « Membre ») or removed from the end. */
  protected setMemberCount(value: number): void {
    const count = Math.min(9, Math.max(2, Math.round(value || 0)));
    const rows = this.juryMembers.slice(0, count);
    while (rows.length < count) {
      rows.push({ role: 'MEMBER', teacherId: '', externalName: '' });
    }
    this.juryMembers = rows;
  }

  /** A jury can be saved with one president and every member filled in. */
  protected juryReady(): boolean {
    return (
      this.juryMembers.filter((m) => m.role === 'PRESIDENT').length === 1 &&
      this.juryMembers.every((m) => m.teacherId || m.externalName.trim())
    );
  }

  protected createJury(): void {
    const j = this.newJury;
    const body = {
      defenseSessionId: j.defenseSessionId,
      code: j.code.trim(),
      juryDate: j.juryDate,
      roomId: j.roomId || null,
      members: this.juryMembers.map((m) =>
        m.teacherId ? { teacherId: m.teacherId, role: m.role } : { externalName: m.externalName.trim(), role: m.role },
      ),
    };
    this.save('/stages/juries', body, 'Jury enregistré.', () => this.loadJuries());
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

  protected schedule(): void {
    this.save('/stages/defenses', this.newDefense, "Enregistré : l'apprenant voit la date, l'heure et le jury.", () => {
      this.loadJuries();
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

  /** A new grade suggests its mention, until one is picked by hand. */
  protected setGrade(defense: Defense, value: string): void {
    const grade = value === '' ? null : Number(value);
    this.grades.update((all) => ({ ...all, [defense.id]: grade }));
    if (!this.mentionPicked) {
      this.gradeMentionId = suggestMention(grade, this.mentions())?.id ?? '';
    }
  }

  protected pickMention(id: string): void {
    this.gradeMentionId = id;
    this.mentionPicked = true;
  }

  protected saveGrade(defense: Defense): void {
    const grade = this.grades()[defense.id] ?? null;
    if (!gradeIsValid(grade)) {
      this.error.set('La note doit être comprise entre 0 et 20.');
      return;
    }
    this.api.patch(`/stages/defenses/${defense.id}/grade`, { grade, mentionId: this.gradeMentionId || null }).subscribe({
      next: () => {
        this.dialog.set(null);
        this.done('Note enregistrée.');
        this.loadJuries();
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

  protected openMention(m?: Mention): void {
    this.editId = m?.id ?? null;
    this.newMention = { label: m?.label ?? '', minGrade: m?.minGrade ?? null };
    this.dialog.set('mention');
  }

  protected saveMention(): void {
    const m = this.newMention;
    const body = { label: m.label.trim(), minGrade: m.minGrade === null || (m.minGrade as unknown) === '' ? null : m.minGrade };
    this.save('/stages/mentions', body, 'Mention enregistrée.', () => this.loadMentions());
  }

  protected mentionActions(m: Mention): (RowAction | null)[] {
    const ref = { type: 'DefenseMention', id: m.id, what: `la mention « ${m.label} »` };
    return [this.act.edit(ref, () => this.openMention(m)), this.act.remove(ref, () => this.loadMentions())];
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

  private loadMentions(): void {
    this.api.get<Mention[]>('/stages/mentions').subscribe({
      next: (list) => this.mentions.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadJuries(): void {
    this.api.get<Jury[]>('/stages/juries').subscribe({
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
      { kind: 'assign', label: 'Voir ses jurys', run: () => this.router.navigate(['/jurys'], { queryParams: { session: s.id } }) },
      {
        kind: 'view',
        label: 'Voir ses soutenances',
        run: () => this.router.navigate(['/soutenances'], { queryParams: { session: s.id } }),
      },
      this.act.edit(ref, () => this.openSession(s)),
      this.act.remove(ref, () => this.loadSessions()),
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
    return [this.act.edit(ref, () => this.openJury(j)), this.act.remove(ref, () => this.loadJuries())];
  }

  protected defenseActions(d: DefenseRow): (RowAction | null)[] {
    const ref = { type: 'Defense', id: d.id, what: `la soutenance de ${d.studentName ?? 'cet apprenant'}` };
    const done = () => this.loadJuries();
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
}
