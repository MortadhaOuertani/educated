import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { forkJoin, of } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService, PageResponse, SessionService, Student, errorMessage } from '@edu/core';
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
  toastSignal,
} from '@edu/ui';
import { CurrentYearService } from '../../core/current-year.service';
import {
  FEE_TYPE,
  FeePlan,
  FeeSchedule,
  INSTALLMENT_STATUS,
  Installment,
  LevelOption,
  PAYMENT_METHOD,
  PaymentModeOption,
  StudentAccount,
  accountBalance,
  planRest,
  remainingAmount,
} from './finances.model';
import { RecordActions } from '../../shared/record-actions.service';
import { day, money, toneOfBadge } from '../../shared/record-text';

type Dialog = 'payment' | 'schedule' | 'mode' | 'scholarship';
type Tab = 'cashier' | 'overdue' | 'fees';

/** The title of each list (its menu entry). */
const TITLES: Record<Tab, string> = {
  cashier: "Compte d'un apprenant",
  overdue: 'Échéances en retard',
  fees: 'Frais par niveau',
};

/** GET /api/finances/student-balances: what a student still owes on active plans, and how much is late. */
interface Balance {
  studentId: string;
  balance: number;
  overdue: number;
}

/** A line of the students' list: the student and their balance (0 when nothing is due). */
interface BalanceRow {
  student: Student;
  name: string;
  matricule: string;
  idNumber: string;
  email: string;
  balance: number;
  overdue: number;
  situation: 'late' | 'due' | 'clear';
}

const SITUATIONS: Record<BalanceRow['situation'], { label: string; badge: string }> = {
  late: { label: 'En retard', badge: 'badge-danger' },
  due: { label: 'À payer', badge: 'badge-info' },
  clear: { label: 'À jour', badge: 'badge-success' },
};

/** An installment of the open account, with the plan it belongs to. */
type AccountInstallment = Installment & { planId: string; rest: number };

/** Finances: a student's account and payments, overdue installments, fees per level (teacher fees have their own screen). */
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
    RouterLink,
  ],
  templateUrl: './finances.page.html',
  styleUrl: './finances.page.scss',
})
export class FinancesPage {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly act = inject(RecordActions);
  protected readonly session = inject(SessionService);
  private readonly year = inject(CurrentYearService);

  protected readonly feeTypes = FEE_TYPE;
  protected readonly methods = PAYMENT_METHOD;
  protected readonly installmentStatus = INSTALLMENT_STATUS;
  protected readonly remaining = remainingAmount;
  protected readonly balance = accountBalance;
  protected readonly rest = planRest;
  protected readonly canRecordPayment = this.session.can('Payment', 'CREATE');
  protected readonly canCreatePlan = this.session.can('StudentFeePlan', 'CREATE');
  protected readonly canChangePlan = this.session.can('StudentFeePlan', 'WRITE');
  protected readonly canRemind = this.session.can('PaymentReminder', 'CREATE');

  /** Each tab shows only when the role may read what it lists; the screen opens on the first one. */
  protected readonly canInstallments = this.session.can('Installment', 'READ');
  protected readonly canFees = this.session.can('FeeSchedule', 'READ');
  /** The list shown: one menu entry each (route data `tab`). */
  protected readonly tab = signal<Tab>(
    this.route.snapshot.data['tab'] ?? (this.canInstallments ? 'cashier' : this.canFees ? 'fees' : 'cashier'),
  );
  protected readonly title = TITLES[this.tab()];
  protected readonly overdue = signal<Installment[]>([]);
  protected readonly schedules = signal<FeeSchedule[]>([]);
  protected readonly levels = signal<LevelOption[]>([]);
  protected readonly modes = signal<PaymentModeOption[]>([]);
  protected readonly activeModes = computed(() => this.modes().filter((m) => m.active));
  protected readonly student = signal<Student | null>(null);
  protected readonly account = signal<StudentAccount | null>(null);
  protected readonly error = toastSignal('error');
  protected readonly message = toastSignal('success');

  protected readonly levelCode = computed(() => {
    const codes: Record<string, string> = {};
    this.levels().forEach((l) => (codes[l.id] = l.code));
    return codes;
  });

  protected readonly dialog = signal<Dialog | null>(null);
  private readonly statusOptions = Object.entries(INSTALLMENT_STATUS).map(([value, s]) => ({ value, label: s.label }));

  // --- Finding the student: one field for name, first name, e-mail, CIN or matricule, with suggestions.
  protected readonly query = signal('');
  protected readonly suggestions = signal<Student[]>([]);
  protected readonly suggestOpen = signal(false);
  protected readonly searching = signal(false);
  protected readonly activeSuggestion = signal(0);
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  // --- Every student with their balance, the list shown while no account is open.
  protected readonly situations = SITUATIONS;
  protected readonly balanceRows = signal<BalanceRow[] | null>(null);
  protected readonly balanceFields: FilterField[] = [
    { key: 'name', label: 'Nom et prénom' },
    { key: 'matricule', label: 'Matricule' },
    { key: 'idNumber', label: 'CIN' },
    { key: 'email', label: 'E-mail' },
    {
      key: 'situation',
      label: 'Situation',
      type: 'select',
      options: Object.entries(SITUATIONS).map(([value, s]) => ({ value, label: s.label })),
    },
  ];
  protected readonly balanceFilters = signal<FilterValues>({});
  protected readonly shownBalances = computed(() =>
    applyFilters(this.balanceRows() ?? [], this.balanceFields, this.balanceFilters()),
  );
  protected readonly balanceTotals = computed(() => {
    const rows = this.balanceRows() ?? [];
    const round = (n: number) => Math.round(n * 1000) / 1000;
    return {
      due: round(rows.reduce((t, r) => t + r.balance, 0)),
      overdue: round(rows.reduce((t, r) => t + r.overdue, 0)),
      late: rows.filter((r) => r.situation === 'late').length,
      dueCount: rows.filter((r) => r.situation !== 'clear').length,
      count: rows.length,
    };
  });
  protected readonly balanceCard = (r: BalanceRow): RecordCard => ({
    title: r.name,
    subtitle: r.matricule,
    measure: { value: r.balance, text: money(r.balance) },
    status: { label: SITUATIONS[r.situation].label, tone: toneOfBadge(SITUATIONS[r.situation].badge) },
    facts: [['En retard', r.overdue > 0 ? money(r.overdue) : null]],
  });

  // --- The open account.
  protected readonly plans = computed(() => this.account()?.plans ?? []);
  protected readonly totals = computed(() => {
    const plans = this.plans();
    const sum = (f: (p: FeePlan) => number) => Math.round(plans.reduce((t, p) => t + f(p), 0) * 1000) / 1000;
    const late = this.installments().filter((i) => i.status === 'OVERDUE');
    return {
      total: sum((p) => p.totalAmount),
      scholarship: sum((p) => p.scholarshipAmount ?? 0),
      paid: sum((p) => p.paidAmount),
      rest: sum((p) => planRest(p)),
      overdue: Math.round(late.reduce((t, i) => t + i.rest, 0) * 1000) / 1000,
      overdueCount: late.length,
    };
  });
  /** The next installment to pay: the first one not fully paid. */
  protected readonly nextDue = computed(() => this.installments().find((i) => i.rest > 0) ?? null);

  /** All installments of the open account, every plan together. */
  protected readonly installments = computed<AccountInstallment[]>(() =>
    this.plans().flatMap((p) => p.installments.map((i) => ({ ...i, planId: p.id, rest: remainingAmount(i) }))),
  );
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
  protected readonly installmentCard = (i: AccountInstallment): RecordCard => ({
    title: `Échéance ${i.number}`,
    subtitle: this.dueText(i),
    measure: { value: i.amount, text: money(i.amount) },
    status:
      i.status && INSTALLMENT_STATUS[i.status]
        ? { label: INSTALLMENT_STATUS[i.status].label, tone: toneOfBadge(INSTALLMENT_STATUS[i.status].badge) }
        : null,
    facts: [
      ['Payé', money(i.paidAmount)],
      ['Reste', money(i.rest)],
    ],
  });
  protected readonly paymentFields: FilterField[] = [
    { key: 'paidAt', label: 'Date', type: 'date' },
    { key: 'receiptNumber', label: 'Reçu' },
    { key: 'method', label: 'Mode', type: 'select', options: optionsOf(PAYMENT_METHOD) },
    { key: 'reference', label: 'Référence' },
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
    facts: [
      ['Reçu', p.receiptNumber],
      ['Référence', p.reference],
    ],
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

  protected amount: number | null = null;
  protected method = 'CASH';
  protected reference = '';
  protected modeChange = { planId: '', paymentModeId: '' };
  protected scholarship = { planId: '', percent: 0 };
  protected newSchedule = { studyLevelId: '', feeType: 'TUITION', amount: 0, installmentsCount: 4 };
  protected editId: string | null = null;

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
    if (this.session.can('StudyLevel', 'READ')) {
      this.api.get<LevelOption[]>('/parametrage/study-levels').subscribe({
        next: (list) => this.levels.set(list),
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
    if (this.tab() === 'cashier') {
      this.loadBalances();
      this.api.get<PaymentModeOption[]>('/finances/payment-modes').subscribe({
        next: (list) => this.modes.set(list),
        error: () => this.modes.set([]),
      });
      // ?id=… opens that student's account (links from the overdue list and elsewhere); ?matricule=… too.
      const params = this.route.snapshot.queryParamMap;
      const id = params.get('id');
      const matricule = params.get('matricule');
      if (id) {
        this.api.get<Student>(`/scolarite/students/${id}`).subscribe({
          next: (s) => this.openStudent(s),
          error: (e) => this.error.set(errorMessage(e)),
        });
      } else if (matricule) {
        this.api.get<PageResponse<Student>>('/scolarite/students', { q: matricule, size: 5 }).subscribe({
          next: (page) => {
            const s = page.content.find((x) => x.matricule === matricule);
            if (s) {
              this.openStudent(s);
            }
          },
          error: (e) => this.error.set(errorMessage(e)),
        });
      }
    }
    if (this.tab() === 'fees') {
      this.loadSchedules();
    }
  }

  // --- Student search

  protected type(text: string): void {
    this.query.set(text);
    clearTimeout(this.searchTimer);
    const words = plain(text).split(/\s+/).filter(Boolean);
    if (words.length === 0 || text.trim().length < 2) {
      this.suggestions.set([]);
      this.suggestOpen.set(false);
      return;
    }
    // The server matches one text against each field; the longest word asks it, every word then filters here.
    const ask = [...words].sort((a, b) => b.length - a.length)[0];
    this.searchTimer = setTimeout(() => {
      this.searching.set(true);
      this.api.get<PageResponse<Student>>('/scolarite/students', { q: ask, size: 30 }).subscribe({
        next: (page) => {
          this.searching.set(false);
          if (this.query() !== text) {
            return;
          }
          const found = page.content.filter((s) => words.every((w) => plain(this.searchText(s)).includes(w)));
          this.suggestions.set(found.slice(0, 8));
          this.activeSuggestion.set(0);
          this.suggestOpen.set(true);
        },
        error: (e) => {
          this.searching.set(false);
          this.error.set(errorMessage(e));
        },
      });
    }, 250);
  }

  protected key(event: KeyboardEvent): void {
    const list = this.suggestions();
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.suggestOpen.set(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      this.activeSuggestion.set((this.activeSuggestion() + step + list.length) % Math.max(list.length, 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const s = list[this.activeSuggestion()];
      if (this.suggestOpen() && s) {
        this.openStudent(s);
      }
    } else if (event.key === 'Escape') {
      this.suggestOpen.set(false);
    }
  }

  protected openStudent(s: Student): void {
    clearTimeout(this.searchTimer);
    this.student.set(s);
    this.account.set(null);
    this.query.set('');
    this.suggestions.set([]);
    this.suggestOpen.set(false);
    this.installmentFilters.set({});
    this.paymentFilters.set({});
    this.loadAccount(s);
    void this.router.navigate([], { queryParams: { id: s.id }, replaceUrl: true });
  }

  protected closeStudent(): void {
    this.student.set(null);
    this.account.set(null);
    this.loadBalances();
    void this.router.navigate([], { queryParams: {}, replaceUrl: true });
  }

  /** Every student (100 a page, all pages) joined with what they owe; those who owe most and late come first. */
  private loadBalances(): void {
    if (!this.session.can('Student', 'READ')) {
      this.balanceRows.set([]);
      return;
    }
    const page = (n: number) => this.api.get<PageResponse<Student>>('/scolarite/students', { page: n, size: 100 });
    const balances = this.session.can('StudentFeePlan', 'READ')
      ? this.api.get<Balance[]>('/finances/student-balances')
      : of([] as Balance[]);
    forkJoin([page(0), balances]).subscribe({
      next: ([first, owed]) => {
        const rest = Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, i) => page(i + 1));
        (rest.length ? forkJoin(rest) : of([])).subscribe({
          next: (more) => {
            const byId = new Map(owed.map((b) => [b.studentId, b]));
            const rows = [...first.content, ...more.flatMap((p) => p.content)].map((s): BalanceRow => {
              const b = byId.get(s.id);
              const balance = Number(b?.balance ?? 0);
              const overdue = Number(b?.overdue ?? 0);
              return {
                student: s,
                name: this.fullName(s),
                matricule: s.matricule,
                idNumber: s.person.nationalIdNumber ?? s.person.passportNumber ?? '',
                email: s.person.email ?? '',
                balance,
                overdue,
                situation: overdue > 0 ? 'late' : balance > 0 ? 'due' : 'clear',
              };
            });
            rows.sort((a, b) => b.overdue - a.overdue || b.balance - a.balance || a.name.localeCompare(b.name));
            this.balanceRows.set(rows);
          },
          error: (e) => this.error.set(errorMessage(e)),
        });
      },
      error: (e) => {
        this.balanceRows.set([]);
        this.error.set(errorMessage(e));
      },
    });
  }

  protected balanceActions(r: BalanceRow): (RowAction | null)[] {
    return [
      { kind: 'view', run: () => this.openStudent(r.student), label: 'Ouvrir le compte' },
      this.canRecordPayment && r.balance > 0
        ? {
            kind: 'pay',
            run: () => {
              this.openStudent(r.student);
              this.startPay(r.overdue > 0 ? r.overdue : null);
            },
            label: 'Encaisser',
          }
        : null,
    ];
  }

  protected fullName(s: Student): string {
    return `${s.person.lastName?.toUpperCase() ?? ''} ${s.person.firstName ?? ''}`.trim();
  }

  protected initials(s: Student): string {
    return `${s.person.firstName?.[0] ?? ''}${s.person.lastName?.[0] ?? ''}`.toUpperCase() || '?';
  }

  private searchText(s: Student): string {
    const p = s.person;
    return [s.matricule, p.lastName, p.firstName, p.email, p.nationalIdNumber, p.passportNumber].join(' ');
  }

  // --- Account actions

  protected modeName(plan: FeePlan): string {
    const mode = this.modes().find((m) => m.id === plan.paymentModeId);
    return mode ? `${mode.code} · ${mode.label}` : 'Aucun mode choisi';
  }

  protected dueText(i: Installment): string {
    if (i.deferred) {
      return i.monthsAfterGraduation ? `${i.monthsAfterGraduation} mois après le diplôme` : 'Au diplôme';
    }
    return day(i.dueDate);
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

  protected startPay(amount: number | null = null): void {
    this.amount = amount;
    this.method = 'CASH';
    this.reference = '';
    this.dialog.set('payment');
  }

  protected pay(student: Student): void {
    const body = { studentId: student.id, amount: this.amount, method: this.method, reference: this.reference || null };
    this.api.post<{ receiptNumber: string }>('/finances/payments', body).subscribe({
      next: (payment) => {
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

  protected startMode(plan: FeePlan): void {
    this.modeChange = { planId: plan.id, paymentModeId: plan.paymentModeId ?? this.activeModes()[0]?.id ?? '' };
    this.dialog.set('mode');
  }

  protected saveMode(student: Student): void {
    const m = this.modeChange;
    this.api.put(`/finances/fee-plans/${m.planId}/payment-mode`, { paymentModeId: m.paymentModeId }).subscribe({
      next: () => {
        this.message.set('Mode de paiement enregistré : le reste à payer est découpé selon ce mode.');
        this.dialog.set(null);
        this.loadAccount(student);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected startScholarship(plan: FeePlan): void {
    this.scholarship = { planId: plan.id, percent: Number(plan.scholarshipPercent ?? 0) };
    this.dialog.set('scholarship');
  }

  protected saveScholarship(student: Student): void {
    const s = this.scholarship;
    this.api.put(`/finances/fee-plans/${s.planId}/scholarship`, { percent: s.percent }).subscribe({
      next: () => {
        this.message.set(
          s.percent > 0
            ? `Bourse de ${s.percent} % enregistrée : le reste à payer est découpé à nouveau.`
            : 'Bourse retirée.',
        );
        this.dialog.set(null);
        this.loadAccount(student);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected scholarshipPreview(): number {
    const plan = this.plans().find((p) => p.id === this.scholarship.planId);
    return plan ? Math.round(((plan.totalAmount * (Number(this.scholarship.percent) || 0)) / 100) * 1000) / 1000 : 0;
  }

  protected remind(i: Installment): void {
    this.api.post(`/finances/installments/${i.id}/reminders`, { channel: 'SMS' }).subscribe({
      next: () => this.message.set(`Relance enregistrée pour l’échéance n° ${i.number}.`),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected installmentActions(i: AccountInstallment): (RowAction | null)[] {
    const open = i.rest > 0;
    return [
      this.canRecordPayment && open ? { kind: 'pay', run: () => this.startPay(i.rest), label: 'Encaisser' } : null,
      this.canRemind && open && !i.deferred ? { kind: 'remind', run: () => this.remind(i) } : null,
    ];
  }

  protected printReceipt(p: { receiptNumber: string; amount: number; paidAt: string; method: string; reference?: string | null }): void {
    const s = this.student();
    if (!s) {
      return;
    }
    const w = window.open('', '_blank', 'width=640,height=720');
    if (!w) {
      return;
    }
    const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
    w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Reçu ${esc(p.receiptNumber)}</title>
<style>body{font:14px system-ui,sans-serif;margin:40px;color:#111}h1{font-size:20px;margin:0 0 4px}table{width:100%;border-collapse:collapse;margin-top:24px}
td{padding:8px 0;border-bottom:1px solid #ddd}td:last-child{text-align:right;font-weight:600}.muted{color:#666}</style></head><body>
<h1>Reçu de paiement n° ${esc(p.receiptNumber)}</h1><div class="muted">${esc(new Date(p.paidAt).toLocaleString('fr-FR'))}</div>
<table><tr><td>Apprenant</td><td>${esc(this.fullName(s))}</td></tr><tr><td>Matricule</td><td>${esc(s.matricule)}</td></tr>
<tr><td>Mode</td><td>${esc(PAYMENT_METHOD[p.method] ?? p.method)}</td></tr><tr><td>Référence</td><td>${esc(p.reference || '—')}</td></tr>
<tr><td>Montant</td><td>${esc(money(p.amount))}</td></tr></table></body></html>`);
    w.document.close();
    w.focus();
    w.print();
  }

  protected paymentActions(p: ReturnType<typeof this.shownPayments>[number]): (RowAction | null)[] {
    return [{ kind: 'export', run: () => this.printReceipt(p), label: 'Imprimer le reçu' }];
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
    const open = () => void this.router.navigate(['/finances'], { queryParams: { matricule: i.matricule } });
    return [
      i.matricule && this.session.can('StudentFeePlan', 'READ') ? { kind: 'view', run: open, label: 'Ouvrir le compte' } : null,
      this.canRemind ? { kind: 'remind', run } : null,
    ];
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
}

/** Lower case without accents, for matching typed words. */
function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}
