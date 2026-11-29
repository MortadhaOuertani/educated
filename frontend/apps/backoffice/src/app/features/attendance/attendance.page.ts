import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ApiService, SessionService, errorMessage, isoDate, shortTime, LiveService } from '@edu/core';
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
  ModalComponent,
  applyFilters,
  optionsOf,
  EmptyStateComponent,
} from '@edu/ui';
import { CurrentYearService } from '../../core/current-year.service';

const YES_NO = { true: 'Oui', false: 'Non' };
const CALL_STATUS: Record<CallStatus, string> = { PRESENT: 'Présent', ABSENT: 'Absent', LATE: 'Retard' };
import {
  AbsenceRequest,
  CallStatus,
  DaySession,
  Policy,
  SHEET_STATUS,
  Sheet,
  TeacherHours,
  TeacherOption,
  hoursToValidate,
} from './attendance.model';
import { dayTime, hour, day } from '../../shared/record-text';
import { RecordActions } from '../../shared/record-actions.service';

type Tab = 'requests' | 'calls' | 'hours';

/** The title of each list (its menu entry). */
const TITLES: Record<Tab, string> = {
  requests: "Justifications d'absence",
  calls: "Feuilles d'appel",
  hours: 'Heures des enseignants',
};

/**
 * Assiduité: students' justification requests, the call sheets of a day (the scolarité takes or corrects a call a
 * teacher could not do), and the teachers' hours to validate before they are paid.
 */
@Component({
  selector: 'edu-attendance-page',
  imports: [
    EmptyStateComponent,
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
  templateUrl: './attendance.page.html',
})
export class AttendancePage {
  private readonly api = inject(ApiService);
  protected readonly act = inject(RecordActions);
  protected readonly session = inject(SessionService);
  protected readonly year = inject(CurrentYearService);

  protected readonly time = shortTime;
  protected readonly sheetStatus = SHEET_STATUS;
  protected readonly canReview = this.session.can('StudentAbsenceRequest', 'WRITE');
  /** The list shown: one menu entry each (route data `tab`). */
  protected readonly tab = signal<Tab>(inject(ActivatedRoute).snapshot.data['tab'] ?? 'requests');
  protected readonly title = TITLES[this.tab()];
  protected readonly requests = signal<AbsenceRequest[]>([]);
  protected readonly policy = signal<Policy | null>(null);
  protected readonly daySessions = signal<DaySession[]>([]);
  protected readonly sheet = signal<Sheet | null>(null);
  protected readonly teachers = signal<TeacherOption[]>([]);
  protected readonly hours = signal<TeacherHours[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly pendingHours = computed(() => hoursToValidate(this.hours()));

  protected readonly requestFields: FilterField[] = [
    { key: 'fullName', label: 'Apprenant' },
    { key: 'matricule', label: 'Matricule' },
    { key: 'fromDateTime', label: 'Du', type: 'date' },
    { key: 'toDateTime', label: 'Au', type: 'date' },
    { key: 'reason', label: 'Motif' },
    { key: 'hasProof', label: 'Justificatif', type: 'select', options: optionsOf(YES_NO) },
  ];
  protected readonly requestFilters = signal<FilterValues>({});
  protected readonly shownRequests = computed(() =>
    applyFilters(this.requests(), this.requestFields, this.requestFilters()),
  );
  protected readonly requestCard = (r: ReturnType<typeof this.shownRequests>[number]): RecordCard => ({
    title: r.fullName ?? '—',
    subtitle: r.matricule,
    group: r.hasProof ? 'Justificatif fourni' : 'Sans justificatif',
    facts: [
      ['Du', dayTime(r.fromDateTime)],
      ['Au', dayTime(r.toDateTime)],
      ['Motif', r.reason],
      ['Déposée le', dayTime(r.createdAt)],
    ],
  });
  protected readonly sessionFields: FilterField[] = [
    { key: 'subjectName', label: 'Matière' },
    { key: 'teacherName', label: 'Enseignant' },
    { key: 'startTime', label: 'Heure de début' },
  ];
  protected readonly sessionFilters = signal<FilterValues>({});
  protected readonly shownSessions = computed(() =>
    applyFilters(this.daySessions(), this.sessionFields, this.sessionFilters()),
  );
  protected readonly sessionCard = (s: ReturnType<typeof this.shownSessions>[number]): RecordCard => ({
    title: s.subjectName,
    subtitle: s.teacherName ?? 'Sans enseignant',
    time: hour(s.startTime),
    group: hour(s.startTime),
    facts: [['Fin', hour(s.endTime)]],
  });
  protected readonly recordFields: FilterField[] = [
    { key: 'fullName', label: 'Apprenant' },
    { key: 'matricule', label: 'Matricule' },
    { key: 'status', label: 'Présence', type: 'select', options: optionsOf(CALL_STATUS) },
    { key: 'justified', label: 'Justifiée', type: 'select', options: optionsOf(YES_NO) },
  ];
  protected readonly recordFilters = signal<FilterValues>({});
  protected readonly shownRecords = computed(() =>
    applyFilters(this.sheet()?.records ?? [], this.recordFields, this.recordFilters()),
  );
  protected readonly hourFields: FilterField[] = [
    { key: 'sessionDate', label: 'Séance du', type: 'date' },
    { key: 'weekNumber', label: 'Semaine' },
    { key: 'hours', label: 'Heures' },
    {
      key: 'validated',
      label: 'Validation',
      type: 'select',
      options: [
        { value: 'true', label: 'Validée' },
        { value: 'false', label: 'À valider' },
      ],
    },
  ];
  protected readonly hourFilters = signal<FilterValues>({});
  protected readonly shownHours = computed(() => applyFilters(this.hours(), this.hourFields, this.hourFilters()));
  protected readonly hourCard = (h: ReturnType<typeof this.shownHours>[number]): RecordCard => ({
    title: day(h.sessionDate),
    subtitle: `Semaine ${h.weekNumber}`,
    status: h.validated ? { label: 'Validée', tone: 'success' } : { label: 'À valider', tone: 'warning' },
    measure: { value: Number(h.hours), text: `${h.hours} h` },
    facts: [['Heures', h.hours]],
  });
  protected readonly sheetOpen = signal(false);

  protected callClassId = '';
  protected callDate = isoDate(new Date());
  protected hoursQuery = { teacherId: '', from: '', to: isoDate(new Date()) };

  constructor() {
    // A new StudentAbsenceRequest sent while the page is open appears without reloading.
    inject(LiveService)
      .work.pipe(takeUntilDestroyed())
      .subscribe((work) => {
        if (work.kind === 'StudentAbsenceRequest') {
          this.loadRequests();
        }
      });
    this.year.load();
    this.loadRequests();
    if (this.session.can('AttendancePolicy', 'READ')) {
      this.api.get<Policy>('/assiduite/policy').subscribe({
        next: (policy) => this.policy.set(policy),
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
    this.show(this.tab());
  }

  protected show(tab: Tab): void {
    this.tab.set(tab);
    this.notice.set(null);
    if (tab === 'hours' && this.teachers().length === 0) {
      this.api.get<TeacherOption[]>('/pedagogie/teachers').subscribe({
        next: (list) => this.teachers.set(list),
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
  }

  protected teacherLabel(t: TeacherOption): string {
    return `${(t.person.lastName ?? '').toUpperCase()} ${t.person.firstName ?? ''}`.trim();
  }

  protected loadDay(): void {
    this.sheet.set(null);
    if (!this.callClassId || !this.callDate) {
      return;
    }
    const query = { schoolClassId: this.callClassId, from: this.callDate, to: this.callDate };
    this.api.get<DaySession[]>('/emploidutemps/sessions', query).subscribe({
      next: (list) => this.daySessions.set(list.filter((s) => s.status !== 'CANCELLED')),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected openSheet(daySession: DaySession): void {
    this.api.get<Sheet>(`/assiduite/sessions/${daySession.id}/attendance`).subscribe({
      next: (sheet) => {
        this.error.set(null);
        this.recordFilters.set({});
        this.sheet.set(sheet);
        this.sheetOpen.set(true);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected setStatus(sheet: Sheet, studentId: string, status: CallStatus): void {
    const records = sheet.records.map((r) =>
      r.studentId === studentId ? { ...r, status, lateMinutes: status === 'LATE' ? (r.lateMinutes ?? 10) : null } : r,
    );
    this.sheet.set({ ...sheet, records });
  }

  protected saveSheet(sheet: Sheet, confirmAfter: boolean): void {
    const records = sheet.records.map((r) => ({
      studentId: r.studentId,
      status: r.status,
      lateMinutes: r.lateMinutes,
    }));
    this.api.put<Sheet>(`/assiduite/sessions/${sheet.sessionId}/attendance`, { records }).subscribe({
      next: (saved) => {
        this.sheet.set(saved);
        if (confirmAfter) {
          this.confirmSheet(saved);
        } else {
          this.sheetOpen.set(false);
          this.done('Appel enregistré.');
        }
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected loadHours(): void {
    const q = this.hoursQuery;
    if (!q.teacherId || !q.from || !q.to) {
      return;
    }
    this.api.get<TeacherHours[]>('/assiduite/teacher-hours', q).subscribe({
      next: (list) => this.hours.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private confirmSheet(sheet: Sheet): void {
    this.api.post<Sheet>(`/assiduite/sessions/${sheet.sessionId}/attendance/confirm`, {}).subscribe({
      next: (confirmed) => {
        this.sheet.set(confirmed);
        this.sheetOpen.set(false);
        this.done('Appel confirmé : les absents et leurs responsables sont prévenus.');
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private done(message: string): void {
    this.error.set(null);
    this.notice.set(message);
  }

  private loadRequests(): void {
    this.api.get<AbsenceRequest[]>('/assiduite/absence-requests', { status: 'PENDING' }).subscribe({
      next: (list) => this.requests.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected requestActions(r: AbsenceRequest): (RowAction | null)[] {
    const ref = {
      type: 'StudentAbsenceRequest',
      id: r.id,
      what: `la justification de ${r.fullName ?? 'cet apprenant'}`,
    };
    const review = (status: string) => () => this.api.patch(`/assiduite/absence-requests/${r.id}`, { status });
    const done = () => this.loadRequests();
    return [
      this.act.call(ref, 'approve', review('APPROVED'), done, { label: 'Accepter' }),
      this.act.call(ref, 'refuse', review('REJECTED'), done, { confirm: `Refuser ${ref.what} ?`, label: 'Refuser' }),
      this.act.remove(ref, done),
    ];
  }

  protected sessionActions(s: DaySession): (RowAction | null)[] {
    return [
      { kind: 'view', label: "Ouvrir la feuille d'appel", link: undefined, run: () => this.openSheet(s) },
      this.session.can('AttendanceSheet', 'WRITE')
        ? { kind: 'edit', label: "Modifier l'appel", run: () => this.openSheet(s) }
        : null,
    ];
  }

  protected hourActions(h: TeacherHours): (RowAction | null)[] {
    const ref = { type: 'TeacherAttendance', id: h.id, what: 'ces heures' };
    const done = () => this.loadHours();
    return [
      this.act.call(ref, 'approve', () => this.api.post(`/assiduite/teacher-hours/${h.id}/validate`, {}), done, {
        off: h.validated ? 'déjà validées' : null,
      }),
      this.act.state(ref, 'undo', 'UNVALIDATE', done, {
        label: 'Annuler la validation',
        off: h.validated ? null : 'pas encore validées',
      }),
    ];
  }
}
