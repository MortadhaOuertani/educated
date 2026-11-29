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
} from '@edu/ui';
import { Kinship, RISK_LEVEL, SANCTION_TYPE, Sanction, StudentAbsences } from './student-detail.model';
import { RecordActions } from '../../shared/record-actions.service';
import { CurrentYearService } from '../../core/current-year.service';
import {
  StudentDraft,
  StudentFormComponent,
  studentBody,
  studentDraft,
  studentDraftValid,
} from '../../shared/student-form.component';

type Dialog = 'identity' | 'status' | 'sanction' | 'guardian' | 'enroll' | 'classChange';
/** The parts of the file, one shown at a time from the side menu. */
type Section = 'info' | 'attendance' | 'absences' | 'sanctions' | 'guardians' | 'enrollments' | 'requests';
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

/** One student's file: status, guardians, enrollments and class changes, absences, sanctions, document requests. */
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
  ],
  templateUrl: './student-detail.page.html',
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
  protected readonly error = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly dialog = signal<Dialog | null>(null);
  protected readonly genders = GENDER;
  protected readonly statusTone = STATUS_TONE;

  /** The side menu: the parts this person may read, with their row count. */
  protected readonly sections = computed(() => {
    const a = this.absences();
    const all: { key: Section; label: string; count: number | null; shown: boolean }[] = [
      { key: 'info', label: 'Informations', count: null, shown: true },
      {
        key: 'attendance',
        label: 'Assiduité par matière',

        count: a?.statistics.length ?? null,
        shown: !!a,
      },
      { key: 'absences', label: 'Absences et retards', count: a?.absences.length ?? null, shown: !!a },
      {
        key: 'sanctions',
        label: 'Sanctions',

        count: this.sanctions().length,
        shown: this.session.can('Sanction', 'READ'),
      },
      { key: 'guardians', label: 'Responsables', count: this.guardians().length, shown: true },
      { key: 'enrollments', label: 'Inscriptions', count: this.enrollments().length, shown: true },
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
    return this.sections().find((s) => s.key === asked)?.key ?? 'info';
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
    }
  }

  protected sanctionActions(s: Sanction): (RowAction | null)[] {
    const ref = { type: 'Sanction', id: s.id, what: 'cette sanction' };
    return [this.act.edit(ref, () => this.openSanction(s)), this.act.remove(ref, () => this.loadSanctions())];
  }

  protected enrollmentActions(e: Enrollment): (RowAction | null)[] {
    const ref = { type: 'Enrollment', id: e.id, what: 'cette inscription' };
    const done = () => this.loadEnrollments();
    return [
      this.session.can('ClassAssignment', 'CREATE')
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
