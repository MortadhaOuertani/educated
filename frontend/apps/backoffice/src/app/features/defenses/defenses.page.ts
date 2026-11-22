import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, JURY_ROLE, SessionService, errorMessage, shortTime } from '@edu/core';
import { CurrentYearService } from '../../core/current-year.service';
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

type Tab = 'sessions' | 'companies';

/** Soutenances: defense sessions and their juries, scheduling the defenses, grades and publication; host companies. */
@Component({
  selector: 'edu-defenses-page',
  imports: [DatePipe, DecimalPipe, FormsModule],
  templateUrl: './defenses.page.html',
})
export class DefensesPage {
  protected readonly session = inject(SessionService);
  private readonly api = inject(ApiService);
  private readonly year = inject(CurrentYearService);

  protected readonly juryRoles = JURY_ROLE;
  protected readonly defenseStatus = DEFENSE_STATUS;
  protected readonly time = shortTime;
  protected readonly tab = signal<Tab>('sessions');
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

  protected newSession = { name: '', startDate: '', endDate: '', requestsOpenFrom: '', requestsOpenTo: '' };
  protected newJury = { code: '', juryDate: '', roomId: '', presidentId: '', reporterId: '', externalName: '' };
  protected newDefense = { internshipId: '', juryId: '', startTime: '09:00', endTime: '10:00' };
  protected newCompany = { name: '', sector: '', email: '', partner: true };

  constructor() {
    this.year.load();
    this.loadSessions();
    this.loadCompanies();
    this.api.get<TeacherOption[]>('/pedagogie/teachers').subscribe({
      next: (list) => this.teachers.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.api.get<RoomOption[]>('/parametrage/rooms').subscribe({
      next: (list) => this.rooms.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected teacherLabel(t: TeacherOption): string {
    return `${(t.person.lastName ?? '').toUpperCase()} ${t.person.firstName ?? ''}`.trim();
  }

  protected open(defenseSession: DefenseSession): void {
    this.selected.set(defenseSession);
    this.notice.set(null);
    this.loadJuries(defenseSession.id);
    this.loadReady();
  }

  protected createSession(): void {
    const academicYearId = this.year.year()?.id;
    const s = this.newSession;
    const body = {
      ...s,
      academicYearId,
      requestsOpenFrom: s.requestsOpenFrom || null,
      requestsOpenTo: s.requestsOpenTo || null,
    };
    this.api.post<DefenseSession>('/stages/defense-sessions', body).subscribe({
      next: (created) => {
        this.newSession = { name: '', startDate: '', endDate: '', requestsOpenFrom: '', requestsOpenTo: '' };
        this.done('Session de soutenance créée.');
        this.loadSessions();
        this.open(created);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected createJury(defenseSession: DefenseSession): void {
    const j = this.newJury;
    const members = [{ teacherId: j.presidentId, role: 'PRESIDENT' }];
    if (j.reporterId) {
      members.push({ teacherId: j.reporterId, role: 'REPORTER' });
    }
    const external = j.externalName.trim() ? [{ externalName: j.externalName.trim(), role: 'MEMBER' }] : [];
    const body = {
      defenseSessionId: defenseSession.id,
      code: j.code.trim(),
      juryDate: j.juryDate,
      roomId: j.roomId || null,
      members: [...members, ...external],
    };
    this.api.post('/stages/juries', body).subscribe({
      next: () => {
        this.newJury = { code: '', juryDate: '', roomId: '', presidentId: '', reporterId: '', externalName: '' };
        this.done('Jury créé.');
        this.loadJuries(defenseSession.id);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected schedule(defenseSession: DefenseSession): void {
    this.api.post('/stages/defenses', this.newDefense).subscribe({
      next: () => {
        this.newDefense = { internshipId: '', juryId: '', startTime: '09:00', endTime: '10:00' };
        this.done("Soutenance planifiée : l'apprenant voit la date, l'heure et le jury.");
        this.loadJuries(defenseSession.id);
        this.loadReady();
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
        this.done('Note enregistrée.');
        this.loadJuries(defenseSession.id);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected publish(defense: Defense, defenseSession: DefenseSession): void {
    this.api.post(`/stages/defenses/${defense.id}/publish`, {}).subscribe({
      next: () => {
        this.done("Note publiée : l'apprenant la voit dans « Mon stage ».");
        this.loadJuries(defenseSession.id);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected createCompany(): void {
    const c = this.newCompany;
    const body = { name: c.name.trim(), sector: c.sector || null, email: c.email || null, partner: c.partner };
    this.api.post('/stages/companies', body).subscribe({
      next: () => {
        this.newCompany = { name: '', sector: '', email: '', partner: true };
        this.done('Entreprise ajoutée.');
        this.loadCompanies();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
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
    this.api.get<Company[]>('/stages/companies').subscribe({
      next: (list) => this.companies.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
