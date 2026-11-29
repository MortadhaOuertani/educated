import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ApiService, PageResponse, SessionService, errorMessage, isoDate } from '@edu/core';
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
} from '@edu/ui';
import {
  ACCESS_METHOD,
  AccessEvent,
  AccessPoint,
  StudentOption,
  TICKET_REASON,
  Ticket,
  Visit,
  studentNames,
} from './campus-services.model';
import { RecordActions } from '../../shared/record-actions.service';
import { day, dayTime, hour } from '../../shared/record-text';

type Tab = 'tickets' | 'infirmary' | 'access';

/** The title of each list (its menu entry). */
const TITLES: Record<Tab, string> = {
  tickets: "Billets d'entrée",
  infirmary: 'Infirmerie',
  access: "Contrôle d'accès",
};

/** Billets d'entrée, infirmerie et contrôle d'accès: the services of the campus that concern one student at a time. */
@Component({
  selector: 'edu-campus-services-page',
  imports: [
    RowActionsComponent,
    NgTemplateOutlet,
    RecordActionsDirective,
    RecordViewsComponent,
    ComboboxComponent,
    DatePipe,
    FormsModule,
    IconComponent,
    ModalComponent,
    FilterBarComponent,
  ],
  templateUrl: './campus-services.page.html',
})
export class CampusServicesPage {
  private readonly api = inject(ApiService);
  protected readonly act = inject(RecordActions);
  protected readonly session = inject(SessionService);

  protected readonly ticketReasons = TICKET_REASON;
  protected readonly methods = ACCESS_METHOD;
  /** The list shown: one menu entry each (route data `tab`). */
  protected readonly tab = signal<Tab>(inject(ActivatedRoute).snapshot.data['tab'] ?? 'tickets');
  protected readonly title = TITLES[this.tab()];
  protected readonly students = signal<StudentOption[]>([]);
  protected readonly tickets = signal<Ticket[]>([]);
  protected readonly visits = signal<Visit[]>([]);
  protected readonly points = signal<AccessPoint[]>([]);
  protected readonly events = signal<AccessEvent[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly names = computed(() => studentNames(this.students()));

  protected readonly dialog = signal<'ticket' | 'visit' | 'point' | null>(null);
  private readonly yesNo = [
    { value: 'true', label: 'Oui' },
    { value: 'false', label: 'Non' },
  ];
  /** The student's name for the filters (the lists only carry the id). */
  private readonly withName = <T extends { studentId?: string; personId?: string }>(row: T, key: string): unknown =>
    key === 'name' ? this.names()[row.studentId ?? row.personId ?? ''] : row[key as keyof T];

  protected readonly ticketFields: FilterField[] = [
    { key: 'name', label: 'Apprenant' },
    { key: 'reason', label: 'Motif', type: 'select', options: optionsOf(TICKET_REASON) },
    { key: 'note', label: 'Note' },
  ];
  protected readonly ticketFilters = signal<FilterValues>({});
  protected readonly shownTickets = computed(() =>
    applyFilters(this.tickets(), this.ticketFields, this.ticketFilters(), this.withName),
  );
  protected readonly ticketCard = (t: ReturnType<typeof this.shownTickets>[number]): RecordCard => ({
    title: this.names()[t.studentId] ?? 'Apprenant',
    group: TICKET_REASON[t.reason] ?? t.reason,
    time: day(t.validForDate),
    facts: [
      ['Motif', TICKET_REASON[t.reason] ?? t.reason],
      ['Note', t.note],
    ],
  });
  protected readonly visitFields: FilterField[] = [
    { key: 'visitedAt', label: 'Date', type: 'date' },
    { key: 'name', label: 'Apprenant' },
    { key: 'reason', label: 'Motif' },
    { key: 'careGiven', label: 'Soins' },
    { key: 'guardiansNotified', label: 'Responsables prévenus', type: 'select', options: this.yesNo },
  ];
  protected readonly visitFilters = signal<FilterValues>({});
  protected readonly shownVisits = computed(() =>
    applyFilters(this.visits(), this.visitFields, this.visitFilters(), this.withName),
  );
  protected readonly visitCard = (v: ReturnType<typeof this.shownVisits>[number]): RecordCard => ({
    title: this.names()[v.studentId] ?? 'Apprenant',
    subtitle: v.reason,
    time: hour(v.visitedAt),
    status: v.guardiansNotified
      ? { label: 'Responsables prévenus', tone: 'success' }
      : { label: 'Responsables non prévenus', tone: '' },
    facts: [
      ['Le', dayTime(v.visitedAt)],
      ['Soins', v.careGiven],
      ['Suite', v.followUp],
    ],
  });
  protected readonly eventFields: FilterField[] = [
    { key: 'accessPointCode', label: 'Point' },
    { key: 'name', label: 'Personne' },
    { key: 'direction', label: 'Sens', type: 'select', options: optionsOf({ IN: 'Entrée', OUT: 'Sortie' }) },
    { key: 'method', label: 'Moyen', type: 'select', options: optionsOf(ACCESS_METHOD) },
    {
      key: 'granted',
      label: 'Résultat',
      type: 'select',
      options: [
        { value: 'true', label: 'Autorisé' },
        { value: 'false', label: 'Refusé' },
      ],
    },
  ];
  protected readonly eventFilters = signal<FilterValues>({});
  protected readonly shownEvents = computed(() =>
    applyFilters(this.events(), this.eventFields, this.eventFilters(), this.withName),
  );
  protected readonly eventCard = (e: ReturnType<typeof this.shownEvents>[number]): RecordCard => ({
    title: this.names()[e.personId] ?? (e.personType === 'TEACHER' ? 'Enseignant' : 'Personne'),
    subtitle: e.accessPointCode,
    time: hour(e.occurredAt),
    status: e.granted ? { label: 'Autorisé', tone: 'success' } : { label: 'Refusé', tone: 'danger' },
    facts: [
      ['Sens', e.direction === 'IN' ? 'Entrée' : 'Sortie'],
      ['Moyen', ACCESS_METHOD[e.method] ?? e.method],
    ],
  });
  protected readonly pointFields: FilterField[] = [
    { key: 'code', label: 'Code' },
    { key: 'name', label: 'Nom' },
  ];
  protected readonly pointFilters = signal<FilterValues>({});
  protected readonly shownPoints = computed(() => applyFilters(this.points(), this.pointFields, this.pointFilters()));
  protected readonly pointCard = (p: ReturnType<typeof this.shownPoints>[number]): RecordCard => ({
    title: p.name,
    subtitle: p.code,
    group: "Points d'accès",
  });

  protected day = isoDate(new Date());
  protected newTicket = { studentId: '', reason: 'LATE_ARRIVAL', validForDate: isoDate(new Date()), note: '' };
  protected newVisit = { studentId: '', reason: '', careGiven: '', guardiansNotified: false, followUp: '' };
  protected newPoint = { code: '', name: '', siteId: null as string | null };
  protected editId: string | null = null;
  private visitedAt: string | null = null;

  constructor() {
    this.api.get<PageResponse<StudentOption>>('/scolarite/students', { size: 100 }).subscribe({
      next: (page) => this.students.set(page.content),
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.loadDay();
    this.loadVisits();
    this.loadPoints();
  }

  protected closeDialog(open: boolean): void {
    if (!open) {
      this.dialog.set(null);
    }
  }

  protected loadDay(): void {
    if (this.session.can('EntryTicket', 'READ')) {
      this.api.get<Ticket[]>('/vie-etablissement/entry-tickets', { validForDate: this.day }).subscribe({
        next: (list) => this.tickets.set(list),
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
    if (this.session.can('AccessEvent', 'READ')) {
      this.api
        .get<AccessEvent[]>('/vie-etablissement/access-events', { occurredAtFrom: this.day, occurredAtTo: this.day })
        .subscribe({
          next: (list) => this.events.set(list),
          error: (e) => this.error.set(errorMessage(e)),
        });
    }
  }

  protected openTicket(t?: Ticket): void {
    this.editId = t?.id ?? null;
    this.newTicket = t
      ? { studentId: t.studentId, reason: t.reason, validForDate: t.validForDate, note: t.note ?? '' }
      : { studentId: '', reason: 'LATE_ARRIVAL', validForDate: this.day, note: '' };
    this.dialog.set('ticket');
  }

  protected issueTicket(): void {
    const t = this.newTicket;
    this.save('/vie-etablissement/entry-tickets', { ...t, note: t.note || null }, () => this.loadDay());
  }

  protected openVisit(v?: Visit): void {
    this.editId = v?.id ?? null;
    this.visitedAt = v?.visitedAt ?? null;
    this.newVisit = {
      studentId: v?.studentId ?? '',
      reason: v?.reason ?? '',
      careGiven: v?.careGiven ?? '',
      guardiansNotified: v?.guardiansNotified ?? false,
      followUp: v?.followUp ?? '',
    };
    this.dialog.set('visit');
  }

  protected recordVisit(): void {
    const v = this.newVisit;
    const body = {
      ...v,
      visitedAt: this.visitedAt,
      careGiven: v.careGiven || null,
      followUp: v.followUp || null,
    };
    this.save('/vie-etablissement/infirmary-visits', body, () => this.loadVisits());
  }

  protected openPoint(p?: AccessPoint): void {
    this.editId = p?.id ?? null;
    this.newPoint = { code: p?.code ?? '', name: p?.name ?? '', siteId: p?.siteId ?? null };
    this.dialog.set('point');
  }

  protected createPoint(): void {
    this.save('/vie-etablissement/access-points', this.newPoint, () => this.loadPoints());
  }

  /** Creates, or saves the record being edited. */
  private save(path: string, body: object, reload: () => void): void {
    const request = this.editId ? this.api.put(`${path}/${this.editId}`, body) : this.api.post(path, body);
    request.subscribe({
      next: () => {
        this.dialog.set(null);
        this.done('Enregistré.');
        reload();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private done(message: string): void {
    this.error.set(null);
    this.notice.set(message);
  }

  private loadVisits(): void {
    if (this.session.can('InfirmaryVisit', 'READ')) {
      this.api.get<Visit[]>('/vie-etablissement/infirmary-visits').subscribe({
        next: (list) => this.visits.set(list),
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
  }

  private loadPoints(): void {
    if (this.session.can('AccessPoint', 'READ')) {
      this.api.get<AccessPoint[]>('/vie-etablissement/access-points').subscribe({
        next: (list) => this.points.set(list),
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
  }

  protected ticketActions(t: Ticket): (RowAction | null)[] {
    const ref = { type: 'EntryTicket', id: t.id, what: 'ce billet d’entrée' };
    return [this.act.edit(ref, () => this.openTicket(t)), this.act.remove(ref, () => this.loadDay())];
  }

  protected visitActions(v: Visit): (RowAction | null)[] {
    const ref = { type: 'InfirmaryVisit', id: v.id, what: 'ce passage à l’infirmerie' };
    return [this.act.edit(ref, () => this.openVisit(v)), this.act.remove(ref, () => this.loadVisits())];
  }

  protected pointActions(p: AccessPoint): (RowAction | null)[] {
    const ref = { type: 'AccessPoint', id: p.id, what: `le point d’accès « ${p.name} »` };
    const done = () => this.loadPoints();
    return [
      this.act.edit(ref, () => this.openPoint(p)),
      this.act.activation(ref, p.active, done),
      this.act.remove(ref, done),
    ];
  }
}
