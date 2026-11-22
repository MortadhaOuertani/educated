import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, PageResponse, SessionService, errorMessage, isoDate } from '@edu/core';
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

type Tab = 'tickets' | 'infirmary' | 'access';

/** Billets d'entrée, infirmerie et contrôle d'accès: the services of the campus that concern one student at a time. */
@Component({
  selector: 'edu-campus-services-page',
  imports: [DatePipe, FormsModule],
  templateUrl: './campus-services.page.html',
})
export class CampusServicesPage {
  private readonly api = inject(ApiService);
  protected readonly session = inject(SessionService);

  protected readonly ticketReasons = TICKET_REASON;
  protected readonly methods = ACCESS_METHOD;
  protected readonly tab = signal<Tab>('tickets');
  protected readonly students = signal<StudentOption[]>([]);
  protected readonly tickets = signal<Ticket[]>([]);
  protected readonly visits = signal<Visit[]>([]);
  protected readonly points = signal<AccessPoint[]>([]);
  protected readonly events = signal<AccessEvent[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly names = computed(() => studentNames(this.students()));

  protected day = isoDate(new Date());
  protected newTicket = { studentId: '', reason: 'LATE_ARRIVAL', validForDate: isoDate(new Date()), note: '' };
  protected newVisit = { studentId: '', reason: '', careGiven: '', guardiansNotified: false, followUp: '' };
  protected newPoint = { code: '', name: '' };

  constructor() {
    this.api.get<PageResponse<StudentOption>>('/scolarite/students', { size: 100 }).subscribe({
      next: (page) => this.students.set(page.content),
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.loadDay();
    this.loadVisits();
    this.loadPoints();
  }

  protected loadDay(): void {
    if (this.session.can('EntryTicket', 'READ')) {
      this.api.get<Ticket[]>('/vie-etablissement/entry-tickets', { date: this.day }).subscribe({
        next: (list) => this.tickets.set(list),
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
    if (this.session.can('AccessEvent', 'READ')) {
      this.api.get<AccessEvent[]>('/vie-etablissement/access-events', { date: this.day }).subscribe({
        next: (list) => this.events.set(list),
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
  }

  protected issueTicket(): void {
    const t = this.newTicket;
    this.api.post('/vie-etablissement/entry-tickets', { ...t, note: t.note || null }).subscribe({
      next: () => {
        this.done("Billet d'entrée délivré.");
        this.newTicket = { studentId: '', reason: 'LATE_ARRIVAL', validForDate: this.day, note: '' };
        this.loadDay();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected recordVisit(): void {
    const v = this.newVisit;
    const body = { ...v, careGiven: v.careGiven || null, followUp: v.followUp || null };
    this.api.post('/vie-etablissement/infirmary-visits', body).subscribe({
      next: () => {
        this.done("Passage à l'infirmerie enregistré.");
        this.newVisit = { studentId: '', reason: '', careGiven: '', guardiansNotified: false, followUp: '' };
        this.loadVisits();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected createPoint(): void {
    this.api.post('/vie-etablissement/access-points', this.newPoint).subscribe({
      next: () => {
        this.done("Point d'accès ajouté.");
        this.newPoint = { code: '', name: '' };
        this.loadPoints();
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
}
