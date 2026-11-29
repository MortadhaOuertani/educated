import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import {
  ApiService,
  PUBLICATION_STATUS,
  PageResponse,
  SessionService,
  Student,
  errorMessage,
  activeOnly,
} from '@edu/core';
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

type Dialog = 'payment' | 'schedule' | 'prepare';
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
import { RecordActions } from '../../shared/record-actions.service';
import { day, money, toneOfBadge } from '../../shared/record-text';

type Tab = 'cashier' | 'overdue' | 'fees' | 'teachers';

/** The title of each list (its menu entry). */
const TITLES: Record<Tab, string> = {
  cashier: "Compte d'un apprenant",
  overdue: 'Échéances en retard',
  fees: 'Frais par niveau',
  teachers: 'Paiement des enseignants',
};

/** Finances: a student's account and payments, overdue installments, fees per level, paying teachers. */
@Component({
  selector: 'edu-finances-page',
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
  templateUrl: './finances.page.html',
})
export class FinancesPage {
  private readonly api = inject(ApiService);
  protected readonly act = inject(RecordActions);
  protected readonly session = inject(SessionService);
  private readonly year = inject(CurrentYearService);

  protected readonly publication = PUBLICATION_STATUS;
  protected readonly feeTypes = FEE_TYPE;
  protected readonly methods = PAYMENT_METHOD;
  protected readonly installmentStatus = INSTALLMENT_STATUS;
  protected readonly remaining = remainingAmount;
  protected readonly balance = accountBalance;
  protected readonly canRecordPayment = this.session.can('Payment', 'CREATE');

  /** Each tab shows only when the role may read what it lists; the screen opens on the first one. */
  protected readonly canInstallments = this.session.can('Installment', 'READ');
  protected readonly canFees = this.session.can('FeeSchedule', 'READ');
  protected readonly canTeacherPayments = this.session.can('TeacherPayment', 'READ');
  /** The list shown: one menu entry each (route data `tab`). */
  protected readonly tab = signal<Tab>(
    inject(ActivatedRoute).snapshot.data['tab'] ??
      (this.canInstallments ? 'cashier' : this.canFees ? 'fees' : this.canTeacherPayments ? 'teachers' : 'cashier'),
  );
  protected readonly title = TITLES[this.tab()];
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

  protected readonly dialog = signal<Dialog | null>(null);
  private readonly statusOptions = Object.entries(INSTALLMENT_STATUS).map(([value, s]) => ({ value, label: s.label }));

  /** All installments of the open account, every plan together. */
  protected readonly installments = computed(() => this.account()?.plans.flatMap((p) => p.installments) ?? []);
  protected readonly installmentFields: FilterField[] = [
    { key: 'number', label: 'N° échéance' },
    { key: 'dueDate', label: 'Date', type: 'date' },
    { key: 'amount', label: 'Montant' },
    { key: 'paidAmount', label: 'Payé' },
    { key: 'status', label: 'Statut', type: 'select', options: this.statusOptions },
  ];
  protected readonly installmentFilters = signal<FilterValues>({});
  protected readonly shownInstallments = computed(() =>
    applyFilters(this.installments(), this.installmentFields, this.installmentFilters()),
  );
  protected readonly installmentCard = (i: ReturnType<typeof this.shownInstallments>[number]): RecordCard => ({
    title: `Échéance ${i.number}`,
    subtitle: day(i.dueDate),
    measure: { value: i.amount, text: money(i.amount) },
    status:
      i.status && INSTALLMENT_STATUS[i.status]
        ? { label: INSTALLMENT_STATUS[i.status].label, tone: toneOfBadge(INSTALLMENT_STATUS[i.status].badge) }
        : null,
    facts: [['Payé', money(i.paidAmount)]],
  });
  protected readonly paymentFields: FilterField[] = [
    { key: 'paidAt', label: 'Date', type: 'date' },
    { key: 'receiptNumber', label: 'Reçu' },
    { key: 'method', label: 'Mode', type: 'select', options: optionsOf(PAYMENT_METHOD) },
    { key: 'amount', label: 'Montant' },
  ];
  protected readonly paymentFilters = signal<FilterValues>({});
  protected readonly shownPayments = computed(() =>
    applyFilters(this.account()?.payments ?? [], this.paymentFields, this.paymentFilters()),
  );
  protected readonly paymentCard = (p: ReturnType<typeof this.shownPayments>[number]): RecordCard => ({
    title: money(p.amount),
    subtitle: PAYMENT_METHOD[p.method] ?? p.method,
    time: day(p.paidAt),
    facts: [['Reçu', p.receiptNumber]],
  });
  protected readonly overdueFields: FilterField[] = [
    { key: 'studentName', label: 'Apprenant' },
    { key: 'matricule', label: 'Matricule' },
    { key: 'number', label: 'N° échéance' },
    { key: 'dueDate', label: 'Échéance', type: 'date' },
    { key: 'amount', label: 'Montant' },
  ];
  protected readonly overdueFilters = signal<FilterValues>({});
  protected readonly shownOverdue = computed(() =>
    applyFilters(this.overdue(), this.overdueFields, this.overdueFilters()),
  );
  protected readonly overdueCard = (i: ReturnType<typeof this.shownOverdue>[number]): RecordCard => ({
    title: i.studentName ?? '—',
    subtitle: i.matricule,
    group: `Échéance ${i.number}`,
    measure: { value: this.remaining(i), text: money(this.remaining(i)) },
    facts: [
      ['Reste dû', money(this.remaining(i))],
      ['Échue le', day(i.dueDate)],
    ],
  });
  protected readonly scheduleFields = computed<FilterField[]>(() => [
    {
      key: 'studyLevelId',
      label: 'Niveau',
      type: 'select',
      options: this.levels().map((l) => ({ value: l.id, label: l.code })),
    },
    { key: 'feeType', label: 'Frais', type: 'select', options: optionsOf(FEE_TYPE) },
    { key: 'amount', label: 'Montant' },
    { key: 'installmentsCount', label: 'Échéances' },
  ]);
  protected readonly scheduleFilters = signal<FilterValues>({});
  protected readonly shownSchedules = computed(() =>
    applyFilters(this.schedules(), this.scheduleFields(), this.scheduleFilters()),
  );
  protected readonly scheduleCard = (f: ReturnType<typeof this.shownSchedules>[number]): RecordCard => ({
    title: this.levelCode()[f.studyLevelId] ?? '—',
    subtitle: FEE_TYPE[f.feeType] ?? f.feeType,
    measure: { value: f.amount, text: money(f.amount) },
    facts: [['Échéances', f.installmentsCount]],
  });
  protected readonly teacherPaymentFields: FilterField[] = [
    { key: 'teacherName', label: 'Enseignant' },
    { key: 'periodFrom', label: 'Du', type: 'date' },
    { key: 'periodTo', label: 'Au', type: 'date' },
    { key: 'totalHours', label: 'Heures' },
    { key: 'totalAmount', label: 'Montant' },
    { key: 'status', label: 'État', type: 'select', options: optionsOf(PUBLICATION_STATUS) },
  ];
  protected readonly teacherPaymentFilters = signal<FilterValues>({});
  protected readonly shownTeacherPayments = computed(() =>
    applyFilters(this.teacherPayments(), this.teacherPaymentFields, this.teacherPaymentFilters()),
  );
  protected readonly teacherPaymentCard = (p: ReturnType<typeof this.shownTeacherPayments>[number]): RecordCard => ({
    title: p.teacherName ?? '—',
    subtitle: `${day(p.periodFrom)} au ${day(p.periodTo)}`,
    measure: { value: p.totalAmount, text: money(p.totalAmount) },
    status: {
      label: this.publication[p.status] ?? p.status,
      tone: p.status === 'PAID' ? 'success' : p.status === 'PENDING' ? 'warning' : '',
    },
    facts: [
      ['Heures', p.totalHours],
      ['Montant', money(p.totalAmount)],
    ],
  });

  protected matricule = '';
  protected amount: number | null = null;
  protected method = 'CASH';
  protected reference = '';
  protected newSchedule = { studyLevelId: '', feeType: 'TUITION', amount: 0, installmentsCount: 4 };
  protected editId: string | null = null;
  protected prepare = { teacherId: '', from: '', to: '' };

  constructor() {
    this.year.load();
    // The fee schedules follow the year chosen in the top bar.
    effect(() => {
      if (this.year.year() && untracked(() => this.tab()) === 'fees') {
        untracked(() => this.loadSchedules());
      }
    });
    if (this.canInstallments) {
      this.loadOverdue();
    }
    if (this.canTeacherPayments) {
      this.loadTeacherPayments();
    }
    if (this.session.can('StudyLevel', 'READ')) {
      this.api.get<LevelOption[]>('/parametrage/study-levels').subscribe({
        next: (list) => this.levels.set(list),
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
    this.show(this.tab());
    this.show(this.tab());
  }

  protected show(tab: Tab): void {
    this.tab.set(tab);
    if (tab === 'fees') {
      this.loadSchedules();
    }
    if (tab === 'teachers' && this.teachers().length === 0 && this.session.can('Teacher', 'READ')) {
      this.api.get<TeacherOption[]>('/pedagogie/teachers').subscribe({
        next: (list) => this.teachers.set(activeOnly(list)),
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
        this.dialog.set(null);
        this.loadAccount(student);
        this.loadOverdue();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected prepareTeacherPayment(): void {
    this.api.post('/finances/teacher-payments', this.prepare).subscribe({
      next: () => {
        this.error.set(null);
        this.message.set('Paiement préparé à partir des heures validées.');
        this.dialog.set(null);
        this.loadTeacherPayments();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected isOpen(dialog: Dialog): boolean {
    return this.dialog() === dialog;
  }

  protected closeDialog(open: boolean): void {
    if (!open) {
      this.dialog.set(null);
    }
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

  protected openSchedule(f?: FeeSchedule): void {
    this.editId = f?.id ?? null;
    this.newSchedule = {
      studyLevelId: f?.studyLevelId ?? '',
      feeType: f?.feeType ?? 'TUITION',
      amount: f?.amount ?? 0,
      installmentsCount: f?.installmentsCount ?? 4,
    };
    this.dialog.set('schedule');
  }

  protected createSchedule(): void {
    const body = { ...this.newSchedule, academicYearId: this.year.year()?.id };
    const path = '/finances/fee-schedules';
    const request = this.editId ? this.api.put(`${path}/${this.editId}`, body) : this.api.post(path, body);
    request.subscribe({
      next: () => {
        this.error.set(null);
        this.message.set('Frais enregistrés : ils vaudront pour les prochaines inscriptions de ce niveau.');
        this.dialog.set(null);
        this.loadSchedules();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected overdueActions(i: Installment): (RowAction | null)[] {
    const run = () =>
      this.api.post(`/finances/installments/${i.id}/reminders`, { channel: 'SMS' }).subscribe({
        next: () => this.act.say(`Relance enregistrée pour ${i.studentName}.`),
        error: (e) => this.act.say(errorMessage(e), true),
      });
    return [this.session.can('PaymentReminder', 'CREATE') ? { kind: 'remind', run } : null];
  }

  protected scheduleActions(f: FeeSchedule): (RowAction | null)[] {
    const ref = { type: 'FeeSchedule', id: f.id, what: 'ces frais' };
    const done = () => this.loadSchedules();
    return [
      this.act.edit(ref, () => this.openSchedule(f)),
      this.act.activation(ref, f.active, done),
      this.act.remove(ref, done),
    ];
  }

  protected paymentActions(p: TeacherPayment): (RowAction | null)[] {
    const ref = { type: 'TeacherPayment', id: p.id, what: `le paiement de ${p.teacherName ?? 'cet enseignant'}` };
    const done = () => this.loadTeacherPayments();
    const post = (action: string) => () => this.api.post(`/finances/teacher-payments/${p.id}/${action}`, {});
    return [
      this.session.canRunAction('Payer')
        ? this.act.call(ref, 'pay', post('pay'), done, {
            confirm: `Marquer comme payé : ${p.teacherName}, ${p.totalAmount} TND ?`,
            off: p.status === 'PENDING' ? null : 'déjà payé ou annulé',
          })
        : null,
      this.session.canRunAction('Annuler paiements')
        ? this.act.call(ref, 'undo', post('cancel'), done, {
            label: 'Annuler le paiement',
            confirm: `Annuler ${ref.what} ?`,
            off: p.status === 'CANCELLED' ? 'déjà annulé' : null,
          })
        : null,
      this.act.remove(ref, done, p.status === 'CANCELLED' ? null : 'annulez-le d’abord'),
    ];
  }
}
