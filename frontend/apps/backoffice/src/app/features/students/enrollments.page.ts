import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of } from 'rxjs';
import {
  ApiService,
  ENROLLMENT_STATUS,
  LocalizedText,
  PageResponse,
  SchoolClass,
  SessionService,
  errorMessage,
} from '@edu/core';
import { ComboboxComponent, ConfirmService, ModalComponent, toastSignal, UiColumns } from '@edu/ui';
import { CurrentYearService } from '../../core/current-year.service';
import {
  AX_ICON,
  avatarOf,
  downloadCsv,
  pageWindow,
  plural,
  shortDate,
  today,
  columnLayout,
} from '../../shared/ax-list';

/** GET /api/scolarite/enrollments: one enrollment with its student and current class. */
interface EnrollmentRow {
  id: string;
  recordNumber: number;
  studentId: string;
  matricule: string;
  studentName: string;
  idNumber: string | null;
  studyLevelId: string;
  schoolClassId: string | null;
  enrollmentDate: string;
  enrollmentType: string;
  status: Status;
  repeating: boolean;
}

type Status = 'PENDING' | 'ENROLLED' | 'CANCELLED' | 'TRANSFERRED_OUT';
type Filter = 'all' | Status;

interface Level {
  id: string;
  code: string;
  name: LocalizedText;
}

interface PaymentMode {
  id: string;
  code: string;
  label: string;
  active: boolean;
  percentThisYear: number;
}

/** The student's fees, to see what is paid before validating (GET /finances/students/{id}/account). */
interface FeePlan {
  id: string;
  enrollmentId: string | null;
  totalAmount: number;
  paidAmount: number;
  status: string;
  paymentModeId: string | null;
  installments: {
    number: number;
    dueDate: string | null;
    amount: number;
    paidAmount: number;
    status: string;
    deferred: boolean;
  }[];
  /** The level's fees the total adds up. */
  fees: { feeType: string; amount: number }[];
}

interface Head {
  key: string;
  label: string;
  sort: string | null;
}

const HEADS: Head[] = [
  { key: 'num', label: 'N°', sort: 'recordNumber' },
  { key: 'mat', label: 'Matricule', sort: 'matricule' },
  { key: 'name', label: 'Étudiant', sort: 'studentName' },
  { key: 'level', label: 'Niveau', sort: 'studyLevelId' },
  { key: 'class', label: 'Classe', sort: null },
  { key: 'type', label: 'Type', sort: 'enrollmentType' },
  { key: 'date', label: 'Date', sort: 'enrollmentDate' },
  { key: 'status', label: 'État', sort: 'status' },
];

/** Labels of the fee types (as in Finances → Frais par niveau). */
const FEE_TYPE: Record<string, string> = {
  REGISTRATION: 'Inscription',
  TUITION: 'Frais de scolarité',
  EXAM: "Frais d'examen",
  DOCUMENT: 'Documents',
  OTHER: 'Autre',
};

const TYPE_LABEL: Record<string, string> = { NEW: 'Nouvelle', RE_ENROLLMENT: 'Réinscription', TRANSFER: 'Transfert' };
const PILL: Record<Status, string> = {
  PENDING: 'ax-pill-amber',
  ENROLLED: 'ax-pill-green',
  CANCELLED: 'ax-pill-red',
  TRANSFERRED_OUT: 'ax-pill-blue',
};
const DOT: Record<Status, string> = {
  PENDING: '#D99A1E',
  ENROLLED: '#1E8E5A',
  CANCELLED: '#C8323C',
  TRANSFERRED_OUT: '#2C5AD6',
};

/**
 * Inscriptions of the year chosen in the top bar, in the « États de réalisation » design, paged on the server. An
 * accepted candidate's enrollment waits (« En attente ») until it is validated: its class is chosen and what was paid
 * is checked (an alert asks to confirm when nothing is paid). Enrollments are also moved to another class, cancelled,
 * restored, exported or deleted, one or many at a time; the payment mode of the fees can be changed.
 */
@Component({
  selector: 'edu-enrollments-page',
  imports: [ComboboxComponent, FormsModule, ModalComponent, RouterLink, UiColumns],
  templateUrl: './enrollments.page.html',
})
export class EnrollmentsPage {
  private readonly api = inject(ApiService);
  private readonly confirm = inject(ConfirmService);
  protected readonly session = inject(SessionService);
  private readonly workingYear = inject(CurrentYearService);

  protected readonly icon = AX_ICON;
  protected readonly heads = HEADS;
  protected readonly statusLabel = ENROLLMENT_STATUS as Record<Status, string>;
  protected readonly typeLabel = TYPE_LABEL;
  protected readonly pill = PILL;
  protected readonly avatar = avatarOf;
  protected readonly date = shortDate;
  /** Columns shown (« Colonnes » button) and the filters, closed until « Filtres » is clicked. */
  protected readonly columnDefs = HEADS.map((h, i) => ({ key: h.key, label: h.label, fixed: i === 1 }));
  protected readonly visibleCols = signal(HEADS.map((h) => h.key));
  private readonly layout = computed(() =>
    columnLayout(
      '38px 52px 104px minmax(190px, 1.5fr) minmax(130px, 1fr) 120px 104px 100px 104px 150px',
      HEADS.map((h) => h.key),
      this.visibleCols(),
    ),
  );
  protected readonly cols = computed(() => this.layout().cols);
  protected readonly hiddenCols = computed(() => this.layout().hide || null);
  protected readonly filtersOpen = signal(false);

  protected readonly year = this.workingYear.year;
  protected readonly levels = signal<Level[]>([]);
  protected readonly classes = signal<SchoolClass[]>([]);
  protected readonly modes = signal<PaymentMode[]>([]);
  protected readonly rows = signal<EnrollmentRow[] | null>(null);
  protected readonly total = signal(0);
  protected readonly counts = signal<Record<string, number>>({});
  protected readonly error = toastSignal('error');
  protected readonly notice = toastSignal('success');
  protected readonly busy = signal(false);

  protected readonly q = signal('');
  protected readonly levelFilter = signal('');
  protected readonly typeFilter = signal('');
  protected readonly filter = signal<Filter>('all');
  protected readonly sort = signal<{ key: string; dir: 1 | -1 }>({ key: 'studentName', dir: 1 });
  protected readonly page = signal(1);
  protected readonly pageSize = signal(25);
  protected readonly selected = signal<Record<string, EnrollmentRow>>({});

  /** Validating: the enrollments, the class chosen and the fees of a single student. */
  protected readonly feeTypes = FEE_TYPE;
  protected readonly validating = signal<EnrollmentRow[] | null>(null);
  protected validateClassId = '';
  protected validateDate = today();
  protected readonly plan = signal<FeePlan | null | undefined>(undefined);
  protected readonly validateError = signal<string | null>(null);
  /** Moving to another class. */
  protected readonly moving = signal<EnrollmentRow | null>(null);
  protected moveClassId = '';
  protected moveDate = today();
  /** Changing the payment mode of a student's fees. */
  protected readonly modeOf = signal<EnrollmentRow | null>(null);
  protected newModeId = '';
  protected readonly modeError = signal<string | null>(null);

  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  protected readonly levelName = computed(() => {
    const names = new Map(this.levels().map((l) => [l.id, l.name?.fr ?? l.code]));
    return (id: string) => names.get(id) ?? '—';
  });
  protected readonly classCode = computed(() => {
    const codes = new Map(this.classes().map((c) => [c.id, c.code]));
    return (id: string | null) => (id ? (codes.get(id) ?? '—') : '—');
  });
  protected readonly modeName = computed(() => {
    const names = new Map(this.modes().map((m) => [m.id, `${m.code} · ${m.label}`]));
    return (id: string | null) => (id ? (names.get(id) ?? '—') : 'Sans mode');
  });
  protected readonly activeModes = computed(() => this.modes().filter((m) => m.active));
  /** The classes a validation may choose: those of the enrollments' level. */
  protected readonly validateClasses = computed(() => {
    const level = this.validating()?.[0]?.studyLevelId;
    return this.classes().filter((c) => !level || c.studyLevelId === level);
  });
  protected readonly moveClasses = computed(() => {
    const level = this.moving()?.studyLevelId;
    return this.classes().filter((c) => !level || c.studyLevelId === level);
  });

  protected readonly kpis = computed(() => {
    const c = this.counts();
    return [
      {
        id: 'all' as Filter,
        label: 'Inscriptions',
        value: c['all'] ?? 0,
        hint: this.year()?.code ?? '',
        icon: AX_ICON.users,
        tone: 'blue',
      },
      {
        id: 'PENDING' as Filter,
        label: 'À valider',
        value: c['PENDING'] ?? 0,
        hint: 'Paiement et classe à vérifier',
        icon: AX_ICON.clock,
        tone: 'amber',
      },
      {
        id: 'ENROLLED' as Filter,
        label: 'Inscrits',
        value: c['ENROLLED'] ?? 0,
        hint: 'Dans une classe',
        icon: AX_ICON.check,
        tone: 'green',
      },
      {
        id: 'CANCELLED' as Filter,
        label: 'Annulées',
        value: c['CANCELLED'] ?? 0,
        hint: 'Ont quitté leur classe',
        icon: AX_ICON.refuse,
        tone: 'red',
      },
    ];
  });
  protected readonly chips = computed(() => {
    const c = this.counts();
    return [
      { id: 'all' as Filter, label: 'Toutes', dot: '#8A93A6', count: c['all'] ?? 0 },
      ...(Object.keys(PILL) as Status[]).map((s) => ({
        id: s as Filter,
        label: this.statusLabel[s],
        dot: DOT[s],
        count: c[s] ?? 0,
      })),
    ];
  });

  protected readonly selection = computed(() => Object.values(this.selected()));
  protected readonly selPending = computed(() => this.selection().filter((e) => e.status === 'PENDING'));
  /** Pending enrollments of one level only can be validated together (they get the same class). */
  protected readonly selValidable = computed(() => {
    const pending = this.selPending();
    return pending.length > 0 && new Set(pending.map((e) => e.studyLevelId)).size === 1 ? pending : [];
  });
  protected readonly selCancel = computed(() => this.selection().filter((e) => e.status === 'ENROLLED'));
  protected readonly selDelete = computed(() =>
    this.selection().filter((e) => e.status === 'PENDING' || e.status === 'CANCELLED'),
  );
  protected readonly allChecked = computed(() => {
    const rows = this.rows() ?? [];
    return rows.length > 0 && rows.every((r) => this.selected()[r.id]);
  });
  protected readonly anyFilter = computed(
    () => !!(this.q() || this.levelFilter() || this.typeFilter() || this.filter() !== 'all'),
  );
  protected readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  protected readonly pages = computed(() => pageWindow(this.page(), this.pageCount()));
  protected readonly pageText = computed(() => {
    const t = this.total();
    if (t === 0) {
      return 'Aucune inscription';
    }
    const from = (this.page() - 1) * this.pageSize() + 1;
    return `${from}–${Math.min(t, this.page() * this.pageSize())} sur ${t}`;
  });

  constructor() {
    this.api.get<Level[]>('/parametrage/study-levels').subscribe({ next: (l) => this.levels.set(l) });
    this.api
      .get<PaymentMode[]>('/finances/payment-modes')
      .subscribe({ next: (m) => this.modes.set(m), error: () => this.modes.set([]) });
    this.workingYear.load();
    effect(() => {
      const id = this.year()?.id;
      if (id) {
        untracked(() => {
          this.selected.set({});
          this.page.set(1);
          this.api
            .get<SchoolClass[]>('/parametrage/school-classes', { academicYearId: id })
            .subscribe((c) => this.classes.set(c));
          this.reload();
        });
      }
    });
  }

  private params(paged: boolean): Record<string, string> {
    const p: Record<string, string> = { academicYearId: this.year()?.id ?? '' };
    if (this.q().trim()) {
      p['q'] = this.q().trim();
    }
    if (this.levelFilter()) {
      p['studyLevelId'] = this.levelFilter();
    }
    if (this.typeFilter()) {
      p['enrollmentType'] = this.typeFilter();
    }
    if (this.filter() !== 'all') {
      p['status'] = this.filter();
    }
    const s = this.sort();
    p['sort'] = `${s.key},${s.dir === 1 ? 'asc' : 'desc'}`;
    if (paged) {
      p['page'] = String(this.page() - 1);
      p['size'] = String(this.pageSize());
    }
    return p;
  }

  protected reload(): void {
    const yearId = this.year()?.id;
    if (!yearId) {
      return;
    }
    this.api.get<PageResponse<EnrollmentRow>>('/scolarite/enrollments', this.params(true)).subscribe({
      next: (r) => {
        this.rows.set(r.content);
        this.total.set(r.totalElements);
        this.error.set(null);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
    const keys = ['all', ...Object.keys(PILL)];
    forkJoin(
      keys.map((k) =>
        this.api
          .get<PageResponse<EnrollmentRow>>('/scolarite/enrollments', {
            academicYearId: yearId,
            page: 0,
            size: 1,
            ...(k === 'all' ? {} : { status: k }),
          })
          .pipe(
            map((r) => r.totalElements),
            catchError(() => of(0)),
          ),
      ),
    ).subscribe((values) => this.counts.set(Object.fromEntries(keys.map((k, i) => [k, values[i]]))));
  }

  protected search(value: string): void {
    this.q.set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.page.set(1);
      this.reload();
    }, 300);
  }

  protected setFilter(which: 'level' | 'type', value: string): void {
    (which === 'level' ? this.levelFilter : this.typeFilter).set(value);
    this.page.set(1);
    this.reload();
  }

  protected pick(filter: Filter): void {
    this.filter.set(this.filter() === filter && filter !== 'all' ? 'all' : filter);
    this.page.set(1);
    this.reload();
  }

  protected clearFilters(): void {
    this.q.set('');
    this.levelFilter.set('');
    this.typeFilter.set('');
    this.filter.set('all');
    this.page.set(1);
    this.reload();
  }

  protected sortBy(h: Head): void {
    if (!h.sort) {
      return;
    }
    const s = this.sort();
    this.sort.set({ key: h.sort, dir: s.key === h.sort ? (s.dir === 1 ? -1 : 1) : 1 });
    this.reload();
  }

  protected sortIcon(h: Head): string {
    const s = this.sort();
    return s.key !== h.sort ? 'm7 15 5 5 5-5M7 9l5-5 5 5' : s.dir === 1 ? 'm7 14 5-5 5 5' : 'm7 10 5 5 5-5';
  }

  protected goTo(page: number): void {
    this.page.set(Math.min(Math.max(1, page), this.pageCount()));
    this.reload();
  }

  protected setPageSize(size: string): void {
    this.pageSize.set(Number(size));
    this.page.set(1);
    this.reload();
  }

  protected toggle(e: EnrollmentRow): void {
    this.selected.update((sel) => {
      const next = { ...sel };
      if (next[e.id]) {
        delete next[e.id];
      } else {
        next[e.id] = e;
      }
      return next;
    });
  }

  protected toggleAll(): void {
    const rows = this.rows() ?? [];
    const all = this.allChecked();
    this.selected.update((sel) => {
      const next = { ...sel };
      rows.forEach((r) => (all ? delete next[r.id] : (next[r.id] = r)));
      return next;
    });
  }

  protected initials(name: string): string {
    const words = name.split(/\s+/).filter(Boolean);
    return ((words[words.length - 1]?.[0] ?? '') + (words.length > 1 ? words[0][0] : '')).toUpperCase();
  }

  // ---- Validation ----

  protected openValidate(rows: EnrollmentRow[]): void {
    this.validateClassId = '';
    this.validateDate = today();
    this.validateError.set(null);
    this.plan.set(undefined);
    this.validating.set(rows);
    const classes = this.validateClasses();
    if (classes.length === 1) {
      this.validateClassId = classes[0].id;
    }
    if (rows.length === 1) {
      this.loadPlan(rows[0]);
    }
  }

  private loadPlan(e: EnrollmentRow): void {
    this.api.get<{ plans: FeePlan[] }>(`/finances/students/${e.studentId}/account`).subscribe({
      next: (a) => this.plan.set(a.plans.find((p) => p.enrollmentId === e.id) ?? null),
      error: () => this.plan.set(null),
    });
  }

  protected async validate(): Promise<void> {
    const rows = this.validating();
    if (!rows) {
      return;
    }
    if (!this.validateClassId) {
      this.validateError.set('Choisissez la classe.');
      return;
    }
    const plan = this.plan();
    const unpaid = rows.length > 1 || !plan || plan.paidAmount <= 0;
    if (unpaid) {
      const ok = await this.confirm.ask({
        title: rows.length > 1 ? 'Valider sans vérifier les paiements ?' : 'Aucun paiement enregistré',
        message:
          rows.length > 1
            ? `Vous allez valider ${rows.length} inscriptions sans voir le détail de leurs paiements. Les étudiants rejoignent la classe tout de suite.`
            : `${rows[0].studentName} n’a encore rien payé. Validez seulement si un accord existe (paiement plus tard, bourse…).`,
        confirmLabel: 'Valider quand même',
        danger: true,
      });
      if (!ok) {
        return;
      }
    }
    this.validating.set(null);
    this.busy.set(true);
    forkJoin(
      rows.map((e) =>
        this.api
          .post(`/scolarite/enrollments/${e.id}/validate`, {
            schoolClassId: this.validateClassId,
            date: this.validateDate,
          })
          .pipe(
            map(() => null as string | null),
            catchError((err) => of(`${e.studentName} : ${errorMessage(err)}`)),
          ),
      ),
    ).subscribe((results) => {
      this.busy.set(false);
      this.selected.set({});
      const failed = results.filter((r): r is string => !!r);
      const done = results.length - failed.length;
      this.notice.set(
        `${plural(done, 'inscription')} validée${done > 1 ? 's' : ''} : ${done > 1 ? 'les étudiants sont' : 'l’étudiant est'} dans la classe.`,
      );
      this.error.set(failed.length ? failed.join(' ; ') : null);
      this.reload();
    });
  }

  // ---- Class, cancel, restore, delete ----

  protected openMove(e: EnrollmentRow): void {
    this.moveClassId = '';
    this.moveDate = today();
    this.moving.set(e);
  }

  protected move(): void {
    const e = this.moving();
    if (!e || !this.moveClassId) {
      return;
    }
    this.api
      .post(`/scolarite/enrollments/${e.id}/change-class`, { schoolClassId: this.moveClassId, date: this.moveDate })
      .subscribe({
        next: () => {
          this.moving.set(null);
          this.notice.set(`${e.studentName} change de classe.`);
          this.reload();
        },
        error: (err) => this.error.set(errorMessage(err)),
      });
  }

  protected async cancel(rows: EnrollmentRow[]): Promise<void> {
    const ok = await this.confirm.ask({
      title:
        rows.length === 1 ? `Annuler l’inscription de ${rows[0].studentName}` : `Annuler ${rows.length} inscriptions`,
      message:
        'Les étudiants quittent leur classe dès aujourd’hui. L’inscription reste dans l’historique et peut être rétablie.',
      confirmLabel: 'Annuler l’inscription',
      danger: true,
    });
    if (ok) {
      this.stateCall(rows, 'CANCEL', (n) => `${plural(n, 'inscription')} annulée${n > 1 ? 's' : ''}.`);
    }
  }

  protected restore(e: EnrollmentRow): void {
    this.stateCall([e], 'RESTORE', () => `Inscription de ${e.studentName} rétablie.`);
  }

  private stateCall(rows: EnrollmentRow[], action: string, message: (n: number) => string): void {
    this.busy.set(true);
    forkJoin(
      rows.map((e) =>
        this.api.put(`/states/Enrollment/${e.id}`, { action }).pipe(
          map(() => true),
          catchError(() => of(false)),
        ),
      ),
    ).subscribe((results) => {
      this.busy.set(false);
      this.selected.set({});
      this.notice.set(message(results.filter(Boolean).length));
      this.reload();
    });
  }

  protected async remove(rows: EnrollmentRow[]): Promise<void> {
    const ok = await this.confirm.ask({
      title:
        rows.length === 1
          ? `Supprimer l’inscription de ${rows[0].studentName}`
          : `Supprimer ${rows.length} inscriptions`,
      message:
        'Seules les inscriptions en attente ou annulées sans paiement sont supprimées ; leurs frais sont annulés.',
      confirmLabel: 'Supprimer',
      danger: true,
    });
    if (!ok) {
      return;
    }
    this.busy.set(true);
    forkJoin(
      rows.map((e) =>
        this.api.delete(`/archive/Enrollment/${e.id}`).pipe(
          map(() => null as string | null),
          catchError((err) => of(`${e.studentName} : ${errorMessage(err)}`)),
        ),
      ),
    ).subscribe((results) => {
      this.busy.set(false);
      this.selected.set({});
      const failed = results.filter((r): r is string => !!r);
      const done = results.length - failed.length;
      this.notice.set(`${plural(done, 'inscription')} supprimée${done > 1 ? 's' : ''}.`);
      this.error.set(failed.length ? failed.join(' ; ') : null);
      this.reload();
    });
  }

  // ---- Payment mode ----

  protected openMode(e: EnrollmentRow): void {
    this.modeError.set(null);
    this.plan.set(undefined);
    this.newModeId = '';
    this.modeOf.set(e);
    this.api.get<{ plans: FeePlan[] }>(`/finances/students/${e.studentId}/account`).subscribe({
      next: (a) => {
        const plan = a.plans.find((p) => p.enrollmentId === e.id) ?? null;
        this.plan.set(plan);
        this.newModeId = plan?.paymentModeId ?? this.activeModes()[0]?.id ?? '';
      },
      error: (err) => this.modeError.set(errorMessage(err)),
    });
  }

  protected saveMode(): void {
    const plan = this.plan();
    if (!plan || !this.newModeId) {
      return;
    }
    this.api.put<FeePlan>(`/finances/fee-plans/${plan.id}/payment-mode`, { paymentModeId: this.newModeId }).subscribe({
      next: () => {
        this.modeOf.set(null);
        this.notice.set('Mode de paiement changé : le reste à payer est découpé à nouveau.');
      },
      error: (err) => this.modeError.set(errorMessage(err)),
    });
  }

  protected amount(n: number): string {
    return n.toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  }

  // ---- Export ----

  protected exportSelection(): void {
    this.csv(this.selection(), `inscriptions-selection-${today()}.csv`);
  }

  protected exportAll(): void {
    this.busy.set(true);
    this.api.get<EnrollmentRow[]>('/scolarite/enrollments', this.params(false)).subscribe({
      next: (rows) => {
        this.busy.set(false);
        this.csv(rows, `inscriptions-${this.year()?.code ?? ''}-${today()}.csv`);
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(errorMessage(e));
      },
    });
  }

  private csv(rows: EnrollmentRow[], file: string): void {
    downloadCsv(
      file,
      ['N°', 'Matricule', 'Étudiant', 'Pièce', 'Niveau', 'Classe', 'Type', 'Date', 'Redoublant', 'État'],
      rows.map((e) => [
        e.recordNumber,
        e.matricule,
        e.studentName,
        e.idNumber,
        this.levelName()(e.studyLevelId),
        this.classCode()(e.schoolClassId),
        TYPE_LABEL[e.enrollmentType] ?? e.enrollmentType,
        e.enrollmentDate,
        e.repeating ? 'Oui' : 'Non',
        this.statusLabel[e.status],
      ]),
    );
  }
}
