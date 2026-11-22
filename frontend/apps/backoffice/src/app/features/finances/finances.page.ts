import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, PUBLICATION_STATUS, PageResponse, SessionService, Student, errorMessage } from '@edu/core';
import { CurrentYearService } from '../../core/current-year.service';
import {
  FEE_TYPE,
  FeeSchedule,
  INSTALLMENT_STATUS,
  Installment,
  LevelOption,
  PAYMENT_METHOD,
  StudentAccount,
  TeacherOption,
  TeacherPayment,
  accountBalance,
  remainingAmount,
} from './finances.model';

type Tab = 'cashier' | 'overdue' | 'fees' | 'teachers';

/** Finances: a student's account and payments, overdue installments, fees per level, paying teachers. */
@Component({
  selector: 'edu-finances-page',
  imports: [DatePipe, DecimalPipe, FormsModule],
  templateUrl: './finances.page.html',
})
export class FinancesPage {
  private readonly api = inject(ApiService);
  protected readonly session = inject(SessionService);
  private readonly year = inject(CurrentYearService);

  protected readonly publication = PUBLICATION_STATUS;
  protected readonly feeTypes = FEE_TYPE;
  protected readonly methods = PAYMENT_METHOD;
  protected readonly installmentStatus = INSTALLMENT_STATUS;
  protected readonly remaining = remainingAmount;
  protected readonly balance = accountBalance;
  protected readonly canRecordPayment = this.session.can('Payment', 'CREATE');
  protected readonly canPayTeachers = this.session.can('TeacherPayment', 'WRITE') && this.session.canRunAction('Payer');
  protected readonly canCancelTeacherPayments =
    this.session.can('TeacherPayment', 'WRITE') && this.session.canRunAction('Annuler paiements');

  protected readonly tab = signal<Tab>('cashier');
  protected readonly overdue = signal<Installment[]>([]);
  protected readonly teacherPayments = signal<TeacherPayment[]>([]);
  protected readonly schedules = signal<FeeSchedule[]>([]);
  protected readonly levels = signal<LevelOption[]>([]);
  protected readonly teachers = signal<TeacherOption[]>([]);
  protected readonly student = signal<Student | null>(null);
  protected readonly account = signal<StudentAccount | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly message = signal<string | null>(null);

  protected readonly levelCode = computed(() => {
    const codes: Record<string, string> = {};
    this.levels().forEach((l) => (codes[l.id] = l.code));
    return codes;
  });

  protected matricule = '';
  protected amount: number | null = null;
  protected method = 'CASH';
  protected reference = '';
  protected newSchedule = { studyLevelId: '', feeType: 'TUITION', amount: 0, installmentsCount: 4 };
  protected prepare = { teacherId: '', from: '', to: '' };

  constructor() {
    this.year.load();
    this.loadOverdue();
    this.loadTeacherPayments();
    this.api.get<LevelOption[]>('/parametrage/study-levels').subscribe({
      next: (list) => this.levels.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected show(tab: Tab): void {
    this.tab.set(tab);
    if (tab === 'fees') {
      this.loadSchedules();
    }
    if (tab === 'teachers' && this.teachers().length === 0) {
      this.api.get<TeacherOption[]>('/pedagogie/teachers').subscribe({
        next: (list) => this.teachers.set(list),
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
  }

  protected teacherLabel(t: TeacherOption): string {
    return `${(t.person.lastName ?? '').toUpperCase()} ${t.person.firstName ?? ''}`.trim();
  }

  protected findStudent(): void {
    this.message.set(null);
    this.api.get<PageResponse<Student>>('/scolarite/students', { search: this.matricule.trim() }).subscribe({
      next: (page) => {
        const found = page.content.find((s) => s.matricule === this.matricule.trim()) ?? null;
        this.student.set(found);
        this.account.set(null);
        this.error.set(found ? null : 'Aucun apprenant avec ce matricule.');
        if (found) {
          this.loadAccount(found);
        }
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected createFeePlan(student: Student): void {
    this.api.post(`/finances/students/${student.id}/fee-plan`, {}).subscribe({
      next: () => {
        this.message.set('Échéancier créé à partir des frais du niveau.');
        this.loadAccount(student);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected pay(student: Student): void {
    const body = { studentId: student.id, amount: this.amount, method: this.method, reference: this.reference || null };
    this.api.post<{ receiptNumber: string }>('/finances/payments', body).subscribe({
      next: (payment) => {
        this.error.set(null);
        this.message.set(`Paiement enregistré, reçu ${payment.receiptNumber}.`);
        this.amount = null;
        this.reference = '';
        this.loadAccount(student);
        this.loadOverdue();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected remind(installment: Installment): void {
    this.api.post(`/finances/installments/${installment.id}/reminders`, { channel: 'SMS' }).subscribe({
      next: () => this.message.set(`Relance enregistrée pour ${installment.studentName}.`),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected createSchedule(): void {
    const body = { ...this.newSchedule, academicYearId: this.year.year()?.id };
    this.api.post('/finances/fee-schedules', body).subscribe({
      next: () => {
        this.message.set('Frais ajoutés. Les prochaines inscriptions de ce niveau recevront leur échéancier.');
        this.newSchedule = { studyLevelId: '', feeType: 'TUITION', amount: 0, installmentsCount: 4 };
        this.loadSchedules();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected prepareTeacherPayment(): void {
    this.api.post('/finances/teacher-payments', this.prepare).subscribe({
      next: () => {
        this.error.set(null);
        this.message.set('Paiement préparé à partir des heures validées.');
        this.loadTeacherPayments();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected payTeacher(payment: TeacherPayment): void {
    this.teacherAction(`/finances/teacher-payments/${payment.id}/pay`);
  }

  protected cancelTeacherPayment(payment: TeacherPayment): void {
    this.teacherAction(`/finances/teacher-payments/${payment.id}/cancel`);
  }

  private teacherAction(path: string): void {
    this.api.post(path, {}).subscribe({
      next: () => this.loadTeacherPayments(),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadAccount(student: Student): void {
    this.api.get<StudentAccount>(`/finances/students/${student.id}/account`).subscribe({
      next: (account) => this.account.set(account),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadSchedules(): void {
    const academicYearId = this.year.year()?.id;
    if (!academicYearId) {
      return;
    }
    this.api.get<FeeSchedule[]>('/finances/fee-schedules', { academicYearId }).subscribe({
      next: (list) => this.schedules.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadOverdue(): void {
    this.api.get<Installment[]>('/finances/installments/overdue').subscribe({
      next: (list) => this.overdue.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadTeacherPayments(): void {
    if (!this.session.can('TeacherPayment', 'READ')) {
      return;
    }
    this.api.get<TeacherPayment[]>('/finances/teacher-payments').subscribe({
      next: (list) => this.teacherPayments.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
