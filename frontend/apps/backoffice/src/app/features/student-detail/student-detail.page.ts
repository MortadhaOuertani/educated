import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  ApiService,
  DOCUMENT_STATUS,
  DocumentRequest,
  Enrollment,
  ENROLLMENT_STATUS,
  errorMessage,
  Address,
  GuardianLink,
  SchoolClass,
  SessionService,
  Student,
  INTERNSHIP_STATUS,
  STUDENT_STATUS,
} from '@edu/core';
import {
  ComboboxComponent,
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
  toastSignal,
  UI_SHADCN,
} from '@edu/ui';
import {
  FEE_TYPE,
  INSTALLMENT_STATUS,
  Kinship,
  PAYMENT_METHOD,
  RISK_LEVEL,
  SANCTION_TYPE,
  Sanction,
  StudentAbsences,
  StudentAccount,
  StudentInternship,
} from './student-detail.model';
import { RecordActions } from '../../shared/record-actions.service';
import { CurrentYearService } from '../../core/current-year.service';
import {
  StudentDraft,
  StudentFormComponent,
  studentBody,
  studentDraft,
  studentDraftValid,
} from '../../shared/student-form.component';

type Dialog =
  | 'identity'
  | 'status'
  | 'sanction'
  | 'guardian'
  | 'enroll'
  | 'classChange'
  | 'validate'
  | 'mode'
  | 'scholarship'
  | 'pay';

type AccountPlan = StudentAccount['plans'][number];

/** A payment mode (GET /finances/payment-modes). */
interface PaymentModeOption {
  id: string;
  code: string;
  label: string;
  active: boolean;
  percentThisYear: number;
}

/** The fees of one enrollment (GET /finances/students/{id}/account). */
interface FeePlanOfEnrollment {
  id: string;
  enrollmentId: string | null;
  paymentModeId: string | null;
}
/** The parts of the file, one shown at a time from the side menu. */
type Section =
  | 'overview'
  | 'info'
  | 'enrollments'
  | 'payments'
  | 'attendance'
  | 'absences'
  | 'internship'
  | 'sanctions'
  | 'guardians'
  | 'requests';
const GENDER: Record<string, string> = { MALE: 'Homme', FEMALE: 'Femme' };
const STATUS_TONE: Record<Student['status'], string> = {
  ACTIVE: 'badge-success',
  SUSPENDED: 'badge-warning',
  EXCLUDED: 'badge-danger',
  GRADUATED: 'badge-info',
  WITHDRAWN: '',
};
/** One event of the file's thread, with the part that shows it. */
interface LifeEvent {
  date: string;
  title: string;
  detail: string;
  section: Section;
  tone: 'success' | 'warning' | 'danger' | 'info';
}
/** Events shown in the thread. */
const LIFE_LENGTH = 8;
const YES_NO = [
  { value: 'true', label: 'Oui' },
  { value: 'false', label: 'Non' },
];

/**
 * One student's whole file, in the shadcn look: a head with the actions, four key figures (schooling, balance,
 * attendance, internship), then one part at a time from the side menu: overview, identity and contact, enrollments,
 * payments, attendance and absences, internship, sanctions, guardians, document requests.
 */
@Component({
  selector: 'edu-student-detail-page',
  imports: [
    EmptyStateComponent,
    RowActionsComponent,
    ComboboxComponent,
    FormsModule,
    RouterLink,
    DatePipe,
    IconComponent,
    ModalComponent,
    FilterBarComponent,
    StudentFormComponent,
    ...UI_SHADCN,
  ],
  templateUrl: './student-detail.page.html',
  styleUrl: './student-detail.page.scss',
})
export class StudentDetailPage implements OnInit {
  protected readonly enrollmentStatus = ENROLLMENT_STATUS;
  /** Route parameter (component input binding). */
  readonly id = input.required<string>();
  /** The part shown (query parameter), so a reload or a shared link opens it again. */
  readonly section = input<string>();
  private readonly router = inject(Router);

  protected readonly session = inject(SessionService);
  private readonly api = inject(ApiService);
  protected readonly act = inject(RecordActions);

  protected readonly statuses = STUDENT_STATUS;
  protected readonly statusKeys = Object.keys(STUDENT_STATUS) as Student['status'][];
  protected readonly documentStatuses = DOCUMENT_STATUS;
  protected readonly student = signal<Student | null>(null);
  protected readonly guardians = signal<GuardianLink[]>([]);
  protected readonly enrollments = signal<Enrollment[]>([]);
  protected readonly requests = signal<DocumentRequest[]>([]);
  protected readonly kinships = signal<Kinship[]>([]);
  /** The year chosen in the top bar and its classes; every academic year for the enrollment form. */
  private readonly workingYear = inject(CurrentYearService);
  protected readonly currentYear = this.workingYear.year;
  protected readonly classes = this.workingYear.classes;
  protected readonly years = this.workingYear.years;
  protected readonly enrollClasses = signal<SchoolClass[]>([]);
  protected readonly sanctions = signal<Sanction[]>([]);
  protected readonly absences = signal<StudentAbsences | null>(null);
  protected readonly sanctionTypes = SANCTION_TYPE;
  protected readonly riskLevels = RISK_LEVEL;
  protected readonly error = toastSignal('error');
  protected readonly actionError = signal<string | null>(null);
  protected readonly notice = toastSignal('success');

  protected readonly dialog = signal<Dialog | null>(null);
  protected readonly account = signal<StudentAccount | null>(null);
  protected readonly internships = signal<StudentInternship[] | null>(null);
  protected readonly feeTypes = FEE_TYPE;
  protected readonly paymentMethods = PAYMENT_METHOD;
  protected readonly installmentStatus = INSTALLMENT_STATUS;
  protected readonly internshipStatus = INTERNSHIP_STATUS;

  /** Key figures of the head. */
  protected readonly owed = computed(() => {
    const plans = (this.account()?.plans ?? []).filter((p) => p.status === 'ACTIVE');
    const today = new Date().toISOString().slice(0, 10);
    let due = 0;
    let late = 0;
    for (const p of plans) {
      for (const i of p.installments) {
        const rest = Number(i.amount) - Number(i.paidAmount);
        if (i.status !== 'PAID' && rest > 0) {
          due += rest;
          if (i.dueDate && i.dueDate < today) {
            late += rest;
          }
        }
      }
    }
    return { due, late, paid: (this.account()?.payments ?? []).reduce((n, x) => n + Number(x.amount), 0) };
  });
  protected readonly attendanceRate = computed(() => {
    const stats = this.absences()?.statistics ?? [];
    const sessions = stats.reduce((n, s) => n + s.sessions, 0);
    const absent = stats.reduce((n, s) => n + s.unjustifiedAbsences, 0);
    return sessions > 0 ? Math.round(((sessions - absent) / sessions) * 1000) / 10 : null;
  });
  /** The enrollment that counts now: the newest one not cancelled. */
  protected readonly currentEnrollment = computed(
    () =>
      [...this.enrollments()]
        .filter((e) => e.status !== 'CANCELLED')
        .sort((a, b) => b.enrollmentDate.localeCompare(a.enrollmentDate))[0] ?? null,
  );
  protected readonly currentClass = computed(() => {
    const e = this.currentEnrollment();
    const open = e?.assignments.find((a) => !a.endDate);
    return open ? this.classCode(open.schoolClassId) : null;
  });
  protected readonly lastInternship = computed(() => (this.internships() ?? [])[0] ?? null);
  protected readonly genders = GENDER;
  protected readonly statusTone = STATUS_TONE;

  /** The side menu: the parts this person may read, with their row count. */
  protected readonly sections = computed(() => {
    const a = this.absences();
    const all: { key: Section; label: string; count: number | null; shown: boolean }[] = [
      { key: 'overview', label: 'Aperçu', count: null, shown: true },
      { key: 'info', label: 'Identité et contact', count: null, shown: true },
      { key: 'enrollments', label: 'Inscriptions', count: this.enrollments().length, shown: true },
      {
        key: 'payments',
        label: 'Paiements',
        count: this.account()?.payments.length ?? null,
        shown: this.session.can('StudentFeePlan', 'READ'),
      },
      { key: 'attendance', label: 'Assiduité par matière', count: a?.statistics.length ?? null, shown: !!a },
      { key: 'absences', label: 'Absences et retards', count: a?.absences.length ?? null, shown: !!a },
      {
        key: 'internship',
        label: 'Stage',
        count: this.internships()?.length ?? null,
        shown: this.session.can('Internship', 'READ'),
      },
      {
        key: 'sanctions',
        label: 'Sanctions',
        count: this.sanctions().length,
        shown: this.session.can('Sanction', 'READ'),
      },
      { key: 'guardians', label: 'Responsables', count: this.guardians().length, shown: true },
      {
        key: 'requests',
        label: 'Demandes de documents',
        count: this.requests().length,
        shown: this.session.can('DocumentRequest', 'READ'),
      },
    ];
    return all.filter((s) => s.shown);
  });
  protected readonly shownSection = computed<Section>(() => {
    const asked = this.section();
    return this.sections().find((s) => s.key === asked)?.key ?? 'overview';
  });

  protected readonly statFields: FilterField[] = [
    { key: 'subjectName', label: 'Matière' },
    { key: 'sessions', label: 'Séances' },
    { key: 'unjustifiedAbsences', label: 'Absences non justifiées' },
    { key: 'absencePercent', label: 'Taux' },
    {
      key: 'level',
      label: 'Niveau',
      type: 'select',
      options: Object.entries(RISK_LEVEL).map(([value, r]) => ({ value, label: r.label })),
    },
  ];
  protected readonly statFilters = signal<FilterValues>({});
  protected readonly shownStats = computed(() =>
    applyFilters(this.absences()?.statistics ?? [], this.statFields, this.statFilters()),
  );
  protected readonly absenceFields: FilterField[] = [
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'subjectName', label: 'Matière' },
    { key: 'status', label: 'Type', type: 'select', options: optionsOf({ ABSENT: 'Absent', LATE: 'Retard' }) },
    { key: 'justified', label: 'Justifiée', type: 'select', options: YES_NO },
  ];
  protected readonly absenceFilters = signal<FilterValues>({});
  protected readonly shownAbsences = computed(() =>
    applyFilters(this.absences()?.absences ?? [], this.absenceFields, this.absenceFilters()),
  );
  protected readonly sanctionFields: FilterField[] = [
    { key: 'sanctionType', label: 'Type', type: 'select', options: optionsOf(SANCTION_TYPE) },
    { key: 'incidentDate', label: 'Date des faits', type: 'date' },
    { key: 'reason', label: 'Motif' },
  ];
  protected readonly sanctionFilters = signal<FilterValues>({});
  protected readonly shownSanctions = computed(() =>
    applyFilters(this.sanctions(), this.sanctionFields, this.sanctionFilters()),
  );
  protected readonly guardianFields: FilterField[] = [
    { key: 'person.lastName', label: 'Nom' },
    { key: 'person.firstName', label: 'Prénom' },
    { key: 'kinship', label: 'Lien' },
    { key: 'person.mobile', label: 'GSM' },
    { key: 'primaryContact', label: 'Contact principal', type: 'select', options: YES_NO },
  ];
  protected readonly guardianFilters = signal<FilterValues>({});
  protected readonly shownGuardians = computed(() =>
    applyFilters(this.guardians(), this.guardianFields, this.guardianFilters()),
  );
  protected readonly enrollmentFields: FilterField[] = [
    { key: 'enrollmentDate', label: 'Inscrit le', type: 'date' },
    { key: 'status', label: 'Statut', type: 'select', options: optionsOf(ENROLLMENT_STATUS) },
  ];
  protected readonly enrollmentFilters = signal<FilterValues>({});
  protected readonly shownEnrollments = computed(() =>
    applyFilters(this.enrollments(), this.enrollmentFields, this.enrollmentFilters()),
  );
  protected readonly requestFields: FilterField[] = [
    { key: 'documentType.label', label: 'Document' },
    { key: 'requestedAt', label: 'Date', type: 'date' },
    {
      key: 'status',
      label: 'Statut',
      type: 'select',
      options: Object.entries(DOCUMENT_STATUS).map(([value, d]) => ({ value, label: d.label })),
    },
  ];
  protected readonly requestFilters = signal<FilterValues>({});
  protected readonly shownRequests = computed(() =>
    applyFilters(this.requests(), this.requestFields, this.requestFilters()),
  );

  protected newStatus = '';
  protected editing = false;
  protected draft: StudentDraft = studentDraft();
  protected readonly draftValid = studentDraftValid;
  protected sanctionId: string | null = null;
  protected newSanction = {
    sanctionType: 'WARNING',
    reason: '',
    startDate: null as string | null,
    endDate: null as string | null,
    incidentDate: new Date().toISOString().slice(0, 10),
    notifyGuardians: true,
  };
  protected classChange = { enrollmentId: '', schoolClassId: '', date: new Date().toISOString().slice(0, 10) };

  /** Payment and class, set after the candidate was accepted (or changed later). */
  protected readonly modes = signal<PaymentModeOption[]>([]);
  protected readonly feePlans = signal<FeePlanOfEnrollment[]>([]);
  protected readonly levelNames = signal<Map<string, string>>(new Map());
  /** The classes of the year and level of the enrollment being validated. */
  protected readonly validateClasses = signal<{ id: string; code: string; name: string | null }[]>([]);
  protected validation = { enrollmentId: '', schoolClassId: '', date: new Date().toISOString().slice(0, 10) };
  protected modeChange = { planId: '', paymentModeId: '' };
  /** Bourse being set, and a payment being recorded. */
  protected scholarship = { planId: '', percent: 0 };
  protected payment = { amount: null as number | null, method: 'CASH', reference: '' };
  protected readonly paymentMethodChoices = Object.entries(PAYMENT_METHOD);

  protected editedGuardian: GuardianLink | null = null;
  protected guardian = {
    lastName: '',
    firstName: '',
    mobile: '',
    email: '',
    profession: '',
    kinshipCode: '',
    primaryContact: false,
  };
  protected enrollment = { academicYearId: '', schoolClassId: '', enrollmentType: 'NEW' };

  ngOnInit(): void {
    this.api.get<Student>(`/scolarite/students/${this.id()}`).subscribe({
      next: (student) => {
        this.student.set(student);
        this.newStatus = student.status;
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.loadSanctions();
    if (this.session.can('AttendanceRecord', 'READ')) {
      this.api.get<StudentAbsences>(`/assiduite/students/${this.id()}/absences`).subscribe({
        next: (result) => this.absences.set(result),
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
    this.loadGuardians();
    this.loadEnrollments();
    if (this.session.can('Internship', 'READ')) {
      this.api.get<StudentInternship[]>('/stages/internships', { studentId: this.id() }).subscribe({
        next: (list) => this.internships.set(list),
        error: () => this.internships.set([]),
      });
    }
    if (this.session.can('DocumentRequest', 'READ')) {
      this.api.get<DocumentRequest[]>(`/scolarite/students/${this.id()}/document-requests`).subscribe({
        next: (requests) => this.requests.set(requests),
      });
    }
    if (this.session.can('Kinship', 'READ')) {
      this.api.get<Kinship[]>('/scolarite/kinships').subscribe({ next: (kinships) => this.kinships.set(kinships) });
    }
    if (this.session.can('AcademicYear', 'READ') && this.session.can('SchoolClass', 'READ')) {
      this.workingYear.load();
    }
  }

  protected isOpen(dialog: Dialog): boolean {
    return this.dialog() === dialog;
  }

  protected closeDialog(open: boolean): void {
    if (!open) {
      this.dialog.set(null);
    }
  }

  /** The classes of an enrollment, in order: "GLSI-A (depuis le 01/09/2026), GLSI-B (depuis le …)". */
  protected classHistory(enrollment: Enrollment): string {
    return enrollment.assignments.map((a) => this.classCode(a.schoolClassId)).join(' → ') || '—';
  }

  protected classCode(id: string): string {
    return this.classes().find((c) => c.id === id)?.code ?? '—';
  }

  protected openGuardian(g?: GuardianLink): void {
    this.editedGuardian = g ?? null;
    this.guardian = {
      lastName: g?.person.lastName ?? '',
      firstName: g?.person.firstName ?? '',
      mobile: g?.person.mobile ?? '',
      email: g?.person.email ?? '',
      profession: g?.profession ?? '',
      kinshipCode: g?.kinshipCode ?? '',
      primaryContact: g?.primaryContact ?? false,
    };
    this.dialog.set('guardian');
  }

  protected addGuardian(): void {
    const g = this.guardian;
    const before = this.editedGuardian;
    const body = {
      // The details the form has no field for stay as they are.
      person: {
        ...before?.person,
        lastName: g.lastName.trim(),
        firstName: g.firstName.trim(),
        mobile: g.mobile || null,
        email: g.email || null,
      },
      profession: g.profession || null,
      employer: before?.employer ?? null,
      workPhone: before?.workPhone ?? null,
      preferredLanguage: before?.preferredLanguage ?? null,
      financialResponsible: before?.financialResponsible ?? false,
      kinshipCode: g.kinshipCode,
      primaryContact: g.primaryContact,
      smsOptIn: before ? before.smsOptIn : !!g.mobile,
    };
    const path = `/scolarite/students/${this.id()}/guardians`;
    const request = before ? this.api.put(`${path}/${before.guardianId}`, body) : this.api.post(path, body);
    request.subscribe({
      next: () => {
        this.actionError.set(null);
        this.dialog.set(null);
        this.loadGuardians();
      },
      error: (e) => this.actionError.set(errorMessage(e)),
    });
  }

  protected startEnroll(): void {
    this.enrollment = { academicYearId: '', schoolClassId: '', enrollmentType: 'NEW' };
    this.setEnrollYear(this.currentYear()?.id ?? '');
    this.dialog.set('enroll');
  }

  /** The classes offered follow the academic year chosen. */
  protected setEnrollYear(yearId: string): void {
    this.enrollment.academicYearId = yearId;
    this.enrollment.schoolClassId = '';
    this.enrollClasses.set([]);
    if (yearId) {
      this.api
        .get<SchoolClass[]>('/parametrage/school-classes', { academicYearId: yearId })
        .subscribe({ next: (classes) => this.enrollClasses.set(classes) });
    }
  }

  protected enroll(): void {
    const year = this.years().find((y) => y.id === this.enrollment.academicYearId);
    const today = new Date().toISOString().slice(0, 10);
    // The date is today inside the chosen year, else the year's first day.
    const enrollmentDate = year && (today < year.startDate || today > year.endDate) ? year.startDate : today;
    const body = {
      schoolClassId: this.enrollment.schoolClassId,
      enrollmentType: this.enrollment.enrollmentType,
      enrollmentDate,
    };
    this.api.post(`/scolarite/students/${this.id()}/enrollments`, body).subscribe({
      next: () => {
        this.actionError.set(null);
        this.dialog.set(null);
        this.loadEnrollments();
      },
      error: (e) => this.actionError.set(errorMessage(e)),
    });
  }

  /** What happened last, newest first. */
  protected readonly life = computed<LifeEvent[]>(() => {
    const admission = this.student()?.admissionDate;
    const events: LifeEvent[] = [
      ...(this.absences()?.absences ?? []).map(
        (a): LifeEvent => ({
          date: a.date,
          title: a.status === 'LATE' ? 'Retard' : 'Absence',
          detail: `${a.subjectName}, ${a.justified ? 'justifié' : 'non justifié'}${a.status === 'LATE' ? '' : 'e'}`,
          section: 'absences',
          tone: a.justified ? 'success' : a.status === 'LATE' ? 'warning' : 'danger',
        }),
      ),
      ...this.sanctions().map(
        (x): LifeEvent => ({
          date: x.incidentDate ?? '',
          title: 'Sanction',
          detail: SANCTION_TYPE[x.sanctionType] ?? x.sanctionType,
          section: 'sanctions',
          tone: 'warning',
        }),
      ),
      ...this.enrollments().map(
        (x): LifeEvent => ({
          date: x.enrollmentDate,
          title: 'Inscription',
          detail: this.classHistory(x),
          section: 'enrollments',
          tone: 'success',
        }),
      ),
      ...this.requests().map(
        (x): LifeEvent => ({
          date: x.requestedAt,
          title: 'Demande de document',
          detail: `${x.documentType.label.fr}, ${DOCUMENT_STATUS[x.status].label}`,
          section: 'requests',
          tone: 'info',
        }),
      ),
      ...(admission
        ? [{ date: admission, title: 'Admission', detail: '', section: 'info', tone: 'info' } as LifeEvent]
        : []),
    ];
    return events
      .filter((e) => e.date)
      .sort((x, y) => y.date.localeCompare(x.date))
      .slice(0, LIFE_LENGTH);
  });

  protected show(section: Section): void {
    void this.router.navigate([], { queryParams: { section }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  /** "12 rue …, 1002 Tunis, Tunisie", or null when nothing is filled. */
  protected addressLine(address: Address | null | undefined): string | null {
    if (!address) {
      return null;
    }
    const city = [address.postalCode, address.city].filter(Boolean).join(' ');
    return (
      [address.line1, address.line2, city, address.governorate, address.country].filter(Boolean).join(', ') || null
    );
  }

  /** "Mathématiques, 2022, moyenne 13,5", or null when nothing is filled. */
  protected baccalaureate(s: Student): string | null {
    const parts = [
      s.baccalaureateSection,
      s.baccalaureateYear?.toString(),
      s.baccalaureateAverage == null ? null : `moyenne ${s.baccalaureateAverage.toLocaleString('fr-FR')}`,
    ].filter(Boolean);
    return parts.length ? parts.join(', ') : null;
  }

  protected startEdit(student: Student): void {
    this.draft = studentDraft(student);
    this.editing = true;
    this.dialog.set('identity');
  }

  /** Sends the whole record back (the API replaces it); the person's other fields (photo) are kept. */
  protected saveIdentity(student: Student): void {
    this.api.put<Student>(`/scolarite/students/${this.id()}`, studentBody(this.draft, student)).subscribe({
      next: (saved) => {
        this.student.set(saved);
        this.editing = false;
        this.done('Informations enregistrées.');
      },
      error: (e) => this.actionError.set(errorMessage(e)),
    });
  }

  protected changeStatus(): void {
    this.api.put<Student>(`/scolarite/students/${this.id()}/status`, { status: this.newStatus }).subscribe({
      next: (student) => {
        this.student.set(student);
        this.done('Statut modifié.');
      },
      error: (e) => this.actionError.set(errorMessage(e)),
    });
  }

  protected openSanction(s?: Sanction): void {
    this.sanctionId = s?.id ?? null;
    this.newSanction = {
      sanctionType: s?.sanctionType ?? 'WARNING',
      reason: s?.reason ?? '',
      incidentDate: s?.incidentDate ?? new Date().toISOString().slice(0, 10),
      startDate: s?.startDate ?? null,
      endDate: s?.endDate ?? null,
      notifyGuardians: s?.notifyGuardians ?? true,
    };
    this.dialog.set('sanction');
  }

  protected issueSanction(): void {
    const body = { ...this.newSanction, reason: this.newSanction.reason.trim() };
    const request = this.sanctionId
      ? this.api.put(`/scolarite/sanctions/${this.sanctionId}`, body)
      : this.api.post(`/scolarite/students/${this.id()}/sanctions`, body);
    request.subscribe({
      next: () => {
        this.done('Sanction enregistrée.');
        this.loadSanctions();
      },
      error: (e) => this.actionError.set(errorMessage(e)),
    });
  }

  protected startClassChange(enrollment: Enrollment): void {
    this.classChange = { ...this.classChange, enrollmentId: enrollment.id, schoolClassId: '' };
    this.dialog.set('classChange');
  }

  protected changeClass(): void {
    const c = this.classChange;
    const body = { schoolClassId: c.schoolClassId, date: c.date };
    this.api.post(`/scolarite/enrollments/${c.enrollmentId}/change-class`, body).subscribe({
      next: () => {
        this.classChange = { ...c, enrollmentId: '' };
        this.done('Changement de classe enregistré.');
        this.loadEnrollments();
      },
      error: (e) => this.actionError.set(errorMessage(e)),
    });
  }

  private done(message: string): void {
    this.actionError.set(null);
    this.dialog.set(null);
    this.notice.set(message);
  }

  private loadSanctions(): void {
    if (this.session.can('Sanction', 'READ')) {
      this.api.get<Sanction[]>(`/scolarite/students/${this.id()}/sanctions`).subscribe({
        next: (list) => this.sanctions.set(list),
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
  }

  private loadGuardians(): void {
    if (this.session.can('StudentGuardian', 'READ')) {
      this.api.get<GuardianLink[]>(`/scolarite/students/${this.id()}/guardians`).subscribe({
        next: (guardians) => this.guardians.set(guardians),
      });
    }
  }

  private loadEnrollments(): void {
    if (this.session.can('Enrollment', 'READ')) {
      this.api.get<Enrollment[]>(`/scolarite/students/${this.id()}/enrollments`).subscribe({
        next: (enrollments) => this.enrollments.set(enrollments),
      });
      if (this.levelNames().size === 0) {
        this.api
          .get<{ id: string; code: string; name: { fr?: string | null } }[]>('/parametrage/study-levels')
          .subscribe({
            next: (levels) => this.levelNames.set(new Map(levels.map((l) => [l.id, l.name?.fr || l.code]))),
            error: () => undefined,
          });
      }
    }
    if (this.session.can('StudentFeePlan', 'READ')) {
      this.api.get<StudentAccount>(`/finances/students/${this.id()}/account`).subscribe({
        next: (account) => {
          this.account.set(account);
          this.feePlans.set(account.plans);
        },
        error: () => this.feePlans.set([]),
      });
      if (this.modes().length === 0) {
        this.api.get<PaymentModeOption[]>('/finances/payment-modes').subscribe({
          next: (modes) => this.modes.set(modes),
          error: () => undefined,
        });
      }
    }
  }

  protected money(n: number | null | undefined): string {
    return `${Number(n ?? 0).toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} DT`;
  }

  protected initials(s: Student): string {
    return ((s.person.firstName?.[0] ?? '') + (s.person.lastName?.[0] ?? '')).toUpperCase() || '?';
  }

  protected statusBadge(status: Student['status']): 'success' | 'warning' | 'danger' | 'info' | 'muted' {
    return (
      { ACTIVE: 'success', SUSPENDED: 'warning', EXCLUDED: 'danger', GRADUATED: 'info', WITHDRAWN: 'muted' } as const
    )[status];
  }

  protected levelName(id: string): string {
    return this.levelNames().get(id) ?? '—';
  }

  protected yearCode(id: string): string {
    return this.years().find((y) => y.id === id)?.code ?? '';
  }

  protected planOf(e: Enrollment): FeePlanOfEnrollment | undefined {
    return this.feePlans().find((p) => p.enrollmentId === e.id);
  }

  protected modeName(e: Enrollment): string {
    const plan = this.planOf(e);
    if (!plan) {
      return this.session.can('StudentFeePlan', 'READ') ? 'Pas de frais' : '';
    }
    const mode = this.modes().find((m) => m.id === plan.paymentModeId);
    return mode ? `${mode.code} · ${mode.label}` : 'Mode à choisir';
  }

  protected readonly activeModes = computed(() => this.modes().filter((m) => m.active));

  /** A pending enrollment gets its class (of its year and level): the student is then enrolled. */
  protected startValidate(e: Enrollment): void {
    this.validation = { enrollmentId: e.id, schoolClassId: '', date: new Date().toISOString().slice(0, 10) };
    this.validateClasses.set([]);
    this.api
      .get<{ id: string; code: string; name: string | null; studyLevelId: string }[]>('/parametrage/school-classes', {
        academicYearId: e.academicYearId,
      })
      .subscribe({
        next: (classes) => this.validateClasses.set(classes.filter((c) => c.studyLevelId === e.studyLevelId)),
        error: (err) => this.actionError.set(errorMessage(err)),
      });
    this.dialog.set('validate');
  }

  protected validate(): void {
    const v = this.validation;
    this.api
      .post(`/scolarite/enrollments/${v.enrollmentId}/validate`, { schoolClassId: v.schoolClassId, date: v.date })
      .subscribe({
        next: () => {
          this.done('Inscription validée : l’étudiant est dans sa classe.');
          this.loadEnrollments();
        },
        error: (e) => this.actionError.set(errorMessage(e)),
      });
  }

  protected startMode(e: Enrollment): void {
    const plan = this.planOf(e);
    if (!plan) {
      return;
    }
    this.modeChange = { planId: plan.id, paymentModeId: plan.paymentModeId ?? this.activeModes()[0]?.id ?? '' };
    this.dialog.set('mode');
  }

  /** What the student still owes on a plan: the total less the bourse, less what was paid. */
  protected restOf(plan: AccountPlan): number {
    return Math.max(0, plan.totalAmount - (plan.scholarshipAmount ?? 0) - plan.paidAmount);
  }

  protected planModeName(plan: AccountPlan): string {
    const mode = this.modes().find((m) => m.id === plan.paymentModeId);
    return mode ? `${mode.code} · ${mode.label}` : 'À choisir';
  }

  protected startPlanMode(plan: AccountPlan): void {
    this.modeChange = { planId: plan.id, paymentModeId: plan.paymentModeId ?? this.activeModes()[0]?.id ?? '' };
    this.dialog.set('mode');
  }

  protected startScholarship(plan: AccountPlan): void {
    this.scholarship = { planId: plan.id, percent: Number(plan.scholarshipPercent ?? 0) };
    this.dialog.set('scholarship');
  }

  protected saveScholarship(): void {
    const s = this.scholarship;
    this.api.put(`/finances/fee-plans/${s.planId}/scholarship`, { percent: s.percent }).subscribe({
      next: () => {
        this.done(
          s.percent > 0
            ? `Bourse de ${s.percent} % enregistrée : le reste à payer est découpé à nouveau.`
            : 'Bourse retirée.',
        );
        this.loadEnrollments();
      },
      error: (e) => this.actionError.set(errorMessage(e)),
    });
  }

  protected startPay(): void {
    this.payment = { amount: null, method: 'CASH', reference: '' };
    this.dialog.set('pay');
  }

  protected savePay(): void {
    const p = this.payment;
    this.api
      .post('/finances/payments', {
        studentId: this.id(),
        amount: p.amount,
        method: p.method,
        reference: p.reference.trim() || null,
      })
      .subscribe({
        next: () => {
          this.done(`Paiement de ${this.money(p.amount)} enregistré : il règle les premières tranches dues.`);
          this.loadEnrollments();
        },
        error: (e) => this.actionError.set(errorMessage(e)),
      });
  }

  protected saveMode(): void {
    const m = this.modeChange;
    this.api.put(`/finances/fee-plans/${m.planId}/payment-mode`, { paymentModeId: m.paymentModeId }).subscribe({
      next: () => {
        this.done('Mode de paiement enregistré : le reste à payer est découpé selon ce mode.');
        this.loadEnrollments();
      },
      error: (e) => this.actionError.set(errorMessage(e)),
    });
  }

  protected sanctionActions(s: Sanction): (RowAction | null)[] {
    const ref = { type: 'Sanction', id: s.id, what: 'cette sanction' };
    return [this.act.edit(ref, () => this.openSanction(s)), this.act.remove(ref, () => this.loadSanctions())];
  }

  protected enrollmentActions(e: Enrollment): (RowAction | null)[] {
    const ref = { type: 'Enrollment', id: e.id, what: 'cette inscription' };
    const done = () => this.loadEnrollments();
    return [
      e.status === 'PENDING' && this.session.can('Enrollment', 'WRITE')
        ? { kind: 'approve', label: 'Choisir la classe (valider l’inscription)', run: () => this.startValidate(e) }
        : null,
      this.session.can('StudentFeePlan', 'WRITE') && this.planOf(e) && e.status !== 'CANCELLED'
        ? { kind: 'pay', label: 'Mode de paiement', run: () => this.startMode(e) }
        : null,
      this.session.can('ClassAssignment', 'CREATE') && e.status !== 'PENDING'
        ? {
            kind: 'move',
            run: () => this.startClassChange(e),
            off: e.status === 'ENROLLED' ? null : 'inscription non active',
          }
        : null,
      e.status === 'CANCELLED'
        ? this.act.state(ref, 'activate', 'RESTORE', done, { label: "Rétablir l'inscription" })
        : this.act.state(ref, 'deactivate', 'CANCEL', done, {
            label: "Annuler l'inscription",
            confirm: "Annuler cette inscription ? L'étudiant quitte sa classe dès aujourd'hui.",
          }),
    ];
  }

  protected guardianActions(g: GuardianLink): (RowAction | null)[] {
    const name = `${g.person.firstName ?? ''} ${g.person.lastName ?? ''}`.trim();
    const ref = { type: 'Guardian', id: g.guardianId, what: `le responsable ${name}` };
    return [
      this.act.edit(ref, () => this.openGuardian(g)),
      this.act.remove(
        ref,
        () => this.loadGuardians(),
        null,
        `/scolarite/students/${this.id()}/guardians/${g.guardianId}`,
      ),
    ];
  }
}
