import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  AcademicYear,
  ApiService,
  DOCUMENT_STATUS,
  DocumentRequest,
  Enrollment,
  ENROLLMENT_STATUS,
  errorMessage,
  GuardianLink,
  SchoolClass,
  SessionService,
  Student,
  STUDENT_STATUS,
} from '@edu/core';
import { Kinship, RISK_LEVEL, SANCTION_TYPE, Sanction, StudentAbsences } from './student-detail.model';

/** One student's file: status, guardians, enrollments and class changes, absences, sanctions, document requests. */
@Component({
  selector: 'edu-student-detail-page',
  imports: [FormsModule, RouterLink, DatePipe],
  templateUrl: './student-detail.page.html',
})
export class StudentDetailPage implements OnInit {
  protected readonly enrollmentStatus = ENROLLMENT_STATUS;
  /** Route parameter (component input binding). */
  readonly id = input.required<string>();

  protected readonly session = inject(SessionService);
  private readonly api = inject(ApiService);

  protected readonly statuses = STUDENT_STATUS;
  protected readonly statusKeys = Object.keys(STUDENT_STATUS) as Student['status'][];
  protected readonly documentStatuses = DOCUMENT_STATUS;
  protected readonly student = signal<Student | null>(null);
  protected readonly guardians = signal<GuardianLink[]>([]);
  protected readonly enrollments = signal<Enrollment[]>([]);
  protected readonly requests = signal<DocumentRequest[]>([]);
  protected readonly kinships = signal<Kinship[]>([]);
  protected readonly currentYear = signal<AcademicYear | null>(null);
  protected readonly classes = signal<SchoolClass[]>([]);
  protected readonly sanctions = signal<Sanction[]>([]);
  protected readonly absences = signal<StudentAbsences | null>(null);
  protected readonly sanctionTypes = SANCTION_TYPE;
  protected readonly riskLevels = RISK_LEVEL;
  protected readonly error = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected newStatus = '';
  protected editing = false;
  protected identity = { lastName: '', firstName: '', email: '', mobile: '' };
  protected newSanction = {
    sanctionType: 'WARNING',
    reason: '',
    incidentDate: new Date().toISOString().slice(0, 10),
    notifyGuardians: true,
  };
  protected classChange = { enrollmentId: '', schoolClassId: '', date: new Date().toISOString().slice(0, 10) };

  protected guardian = {
    lastName: '',
    firstName: '',
    mobile: '',
    kinshipCode: '',
    primaryContact: false,
  };
  protected enrollment = {
    schoolClassId: '',
    enrollmentType: 'NEW',
    enrollmentDate: new Date().toISOString().slice(0, 10),
  };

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
      this.api.get<AcademicYear[]>('/parametrage/academic-years').subscribe({
        next: (years) => {
          const current = years.find((y) => y.current) ?? null;
          this.currentYear.set(current);
          if (current) {
            this.api
              .get<SchoolClass[]>('/parametrage/school-classes', { academicYearId: current.id })
              .subscribe({ next: (classes) => this.classes.set(classes) });
          }
        },
      });
    }
  }

  protected classCode(id: string): string {
    return this.classes().find((c) => c.id === id)?.code ?? '—';
  }

  protected addGuardian(): void {
    const g = this.guardian;
    const body = {
      person: {
        lastName: g.lastName.trim(),
        firstName: g.firstName.trim(),
        mobile: g.mobile || null,
      },
      kinshipCode: g.kinshipCode,
      primaryContact: g.primaryContact,
      smsOptIn: !!g.mobile,
    };
    this.api.post(`/scolarite/students/${this.id()}/guardians`, body).subscribe({
      next: () => {
        this.guardian = {
          lastName: '',
          firstName: '',
          mobile: '',
          kinshipCode: '',
          primaryContact: false,
        };
        this.actionError.set(null);
        this.loadGuardians();
      },
      error: (e) => this.actionError.set(errorMessage(e)),
    });
  }

  protected enroll(): void {
    this.api.post(`/scolarite/students/${this.id()}/enrollments`, this.enrollment).subscribe({
      next: () => {
        this.actionError.set(null);
        this.loadEnrollments();
      },
      error: (e) => this.actionError.set(errorMessage(e)),
    });
  }

  protected startEdit(student: Student): void {
    const p = student.person;
    this.identity = {
      lastName: p.lastName ?? '',
      firstName: p.firstName ?? '',
      email: p.email ?? '',
      mobile: p.mobile ?? '',
    };
    this.editing = true;
  }

  /** Sends the whole record back (the API replaces it), with the edited name and contact details. */
  protected saveIdentity(student: Student): void {
    const i = this.identity;
    const person = {
      ...student.person,
      lastName: i.lastName.trim(),
      firstName: i.firstName.trim(),
      email: i.email.trim() || null,
      mobile: i.mobile.trim() || null,
    };
    this.api.put<Student>(`/scolarite/students/${this.id()}`, { ...student, person }).subscribe({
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

  protected issueSanction(): void {
    const s = this.newSanction;
    const body = { ...s, reason: s.reason.trim() };
    this.api.post(`/scolarite/students/${this.id()}/sanctions`, body).subscribe({
      next: () => {
        this.newSanction = {
          sanctionType: 'WARNING',
          reason: '',
          incidentDate: new Date().toISOString().slice(0, 10),
          notifyGuardians: true,
        };
        this.done('Sanction enregistrée.');
        this.loadSanctions();
      },
      error: (e) => this.actionError.set(errorMessage(e)),
    });
  }

  protected startClassChange(enrollment: Enrollment): void {
    this.classChange = { ...this.classChange, enrollmentId: enrollment.id, schoolClassId: '' };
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
}
