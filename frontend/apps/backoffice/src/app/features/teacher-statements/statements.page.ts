import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import {
  ApiService,
  LiveService,
  SessionService,
  StatementStatus,
  StatementSummary,
  errorMessage,
  monthKey,
  monthStarted,
  semesterMonths,
  shiftMonth,
} from '@edu/core';
import { ComboboxComponent, ModalComponent, toastSignal } from '@edu/ui';
import { CurrentYearService } from '../../core/current-year.service';
import {
  FEE_KEYS,
  FEE_LABEL,
  FeeKey,
  StatementRow,
  amountText,
  csvOf,
  hoursLabel,
  isIdle,
  plural,
  rowOf,
  shortDay,
  sortValue,
} from './statements.model';

type Etat = 'all' | StatementStatus;

/** A column head: what it sorts by, its short and full label, where it aligns. */
interface Head {
  key: string;
  label: string;
  full: string;
  align: 'left' | 'right' | 'center';
}

const HEADS: Head[] = [
  { key: 'num', label: 'N°', full: 'Matricule', align: 'left' },
  { key: 'name', label: 'Enseignant', full: 'Enseignant', align: 'left' },
  { key: 'month', label: 'Mois', full: 'Mois', align: 'left' },
  { key: 'teach', label: 'Enseign.', full: 'Honoraires enseignement', align: 'right' },
  { key: 'surv', label: 'Surveil.', full: 'Honoraires surveillances', align: 'right' },
  { key: 'stage', label: 'Stages', full: 'Honoraires stages (encadrement PFE)', align: 'right' },
  { key: 'jm', label: 'Membre', full: 'Soutenances · membre de jury', align: 'right' },
  { key: 'jp', label: 'Président', full: 'Soutenances · président du jury', align: 'right' },
  { key: 'jr', label: 'Rapporteur', full: 'Soutenances · rapporteur', align: 'right' },
  { key: 'total', label: 'Total', full: 'Total honoraires', align: 'right' },
  { key: 'ens', label: 'Ens.', full: 'Approbation enseignant', align: 'center' },
  { key: 'dir', label: 'Dir.', full: 'Approbation direction', align: 'center' },
];

const ICON = {
  check: 'M20 6 9 17l-5-5',
  dash: 'M7 12h10',
  flag: 'M5 21V4M5 4h11l-2 4 2 4H5',
  wallet: 'M3 7h15a3 3 0 0 1 3 3v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 7l12-3v3M16 14h2',
  clock: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
};

/**
 * États de réalisation: each teacher's month with its fees by kind, the teacher's validation and the direction's
 * approval, month by month inside a pay semester (September to February, March to August), or the whole semester.
 * The direction approves a month, the ticked months or every validated month at once, and reminds the teachers who
 * have not validated yet. A row opens its detail; its état opens the full statement.
 */
@Component({
  selector: 'edu-statements-page',
  imports: [ComboboxComponent, RouterLink, ModalComponent],
  templateUrl: './statements.page.html',
})
export class StatementsPage {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  /** Approving and reminding change the statements: only for roles allowed to. */
  protected readonly canWrite = inject(SessionService).can('TeacherStatement', 'WRITE');

  protected readonly icon = ICON;
  protected readonly heads = HEADS;
  protected readonly feeKeys = FEE_KEYS;
  protected readonly feeLabel = FEE_LABEL;
  protected readonly amount = amountText;
  protected readonly cols = '38px 98px minmax(170px, 1fr) 84px repeat(6, 86px) 104px 76px 76px 100px';

  private readonly today = new Date();
  /** This month: shown first, and the last month that can hold work. */
  protected readonly thisMonth = monthKey(this.today.getFullYear(), this.today.getMonth() + 1);

  private readonly query = inject(ActivatedRoute).snapshot.queryParamMap;
  /** The month shown (its semester with it), or the whole semester when {@link all} is on. */
  /** The filters other than the search show once « Filtres » is pressed. */
  protected readonly filtersOpen = signal(false);
  protected readonly month = signal(this.query.get('mois') ?? this.thisMonth);
  protected readonly all = signal(this.query.get('tout') === '1');

  /** The états of the semester's started months, by month ("2026-11"); null while loading. */
  protected readonly byMonth = signal<Record<string, StatementSummary[]> | null>(null);
  protected readonly error = toastSignal('error');
  protected readonly notice = toastSignal('success');
  protected readonly busy = signal(false);
  protected readonly confirmAll = signal(false);

  protected readonly q = signal('');
  protected readonly grade = signal('all');
  protected readonly statut = signal('all');
  protected readonly feeFilter = signal('all');
  protected readonly dirFilter = signal('all');
  protected readonly etat = signal<Etat>('all');
  protected readonly sort = signal<{ key: string; dir: 1 | -1 }>({ key: 'name', dir: 1 });
  protected readonly page = signal(1);
  protected readonly pageSize = signal(10);
  protected readonly selected = signal<Record<string, true>>({});
  protected readonly expanded = signal<string | null>(null);

  /** The semester shown: its six months, from September or March. */
  protected readonly semester = computed(() => semesterMonths(this.month()));
  protected readonly semName = computed(() => (this.semester()[0].endsWith('-09') ? 'Semestre 1' : 'Semestre 2'));
  protected readonly semYear = computed(() => {
    const first = Number(this.semester()[0].slice(0, 4));
    return this.semester()[0].endsWith('-09') ? `${first}–${first + 1}` : `${first - 1}–${first}`;
  });
  private readonly currentSemester = semesterMonths(this.thisMonth)[0];
  private readonly years = inject(CurrentYearService);

  /**
   * The semesters the arrows go through, oldest first: those of the years ticked in the top bar (2026-2027 and
   * 2024-2025 skip 2025-2026), up to the one running today. Empty while the years load.
   */
  protected readonly allowed = computed(() =>
    [
      ...new Set(
        this.years.selected().flatMap((y) => {
          const start = Number(y.startDate.slice(0, 4));
          return [`${start}-09`, `${start + 1}-03`];
        }),
      ),
    ]
      .filter((first) => first <= this.currentSemester)
      .sort(),
  );
  private readonly place = computed(() => this.allowed().indexOf(this.semester()[0]));
  protected readonly noNewer = computed(() =>
    this.allowed().length ? this.place() === this.allowed().length - 1 : this.semester()[0] >= this.currentSemester,
  );
  protected readonly noOlder = computed(() => this.allowed().length > 0 && this.place() <= 0);

  /** The semesters of the month picker: those of the ticked years, newest first. */
  protected readonly pickerSemesters = computed(() => {
    const firsts = this.allowed().length
      ? [...this.allowed()].reverse()
      : [0, 1, 2, 3].map((i) => shiftMonth(this.currentSemester, -6 * i));
    if (!firsts.includes(this.semester()[0])) {
      firsts.push(this.semester()[0]);
    }
    return firsts.map((first) => {
      const months = semesterMonths(first);
      const year = Number(first.slice(0, 4));
      const s1 = first.endsWith('-09');
      return {
        first,
        name: s1 ? 'Semestre 1' : 'Semestre 2',
        years: s1 ? `${year}–${year + 1}` : `${year - 1}–${year}`,
        current: first === this.currentSemester,
        months: months.map((m) => ({
          key: m,
          short: this.shortName(m),
          year: m.slice(0, 4),
          future: !monthStarted(m, this.today),
        })),
      };
    });
  });

  /** The month picker's popover: open or not, and the semester it browses (an index in {@link pickerSemesters}). */
  protected readonly pickerOpen = signal(false);
  protected readonly pickerSem = signal(0);
  protected readonly pickerShown = computed(() => {
    const list = this.pickerSemesters();
    return list[Math.min(this.pickerSem(), list.length - 1)];
  });
  /** What the picker's button reads: "Décembre 2026", or "Semestre 1 · tous les mois". */
  protected readonly pickerLabel = computed(() =>
    this.all() ? `${this.semName()} ${this.semYear()} · tous les mois` : this.longName(this.month()),
  );

  /** Every row of a started month, idle teachers left out. */
  private rowsOf(month: string): StatementRow[] {
    return (this.byMonth()?.[month] ?? []).filter((s) => !isIdle(s)).map(rowOf);
  }

  /** The états shown: the month's, or the whole semester's. */
  protected readonly data = computed<StatementRow[]>(() =>
    this.all() ? this.semester().flatMap((m) => this.rowsOf(m)) : this.rowsOf(this.month()),
  );

  /** The months of the semester as cards, with how many of their états are approved. */
  protected readonly monthCards = computed(() => {
    const cards = [{ key: 'all', name: 'Tous les mois', year: '', future: false }].concat(
      this.semester().map((m) => ({
        key: m,
        name: this.shortName(m),
        year: m.slice(0, 4),
        future: !monthStarted(m, this.today),
      })),
    );
    return cards.map((c) => {
      const list = c.future ? [] : c.key === 'all' ? this.semester().flatMap((m) => this.rowsOf(m)) : this.rowsOf(c.key);
      const done = list.filter((r) => r.dirOk).length;
      return {
        ...c,
        checked: c.key === 'all' ? this.all() : !this.all() && this.month() === c.key,
        pct: list.length ? Math.round((done / list.length) * 100) : 0,
        complete: list.length > 0 && done === list.length,
        caption: c.future ? 'À venir' : list.length ? `${done} / ${list.length} approuvés` : 'Aucun état',
      };
    });
  });

  protected readonly grades = computed(() =>
    [...new Set(this.data().map((r) => r.s.gradeLabel).filter((g): g is string => !!g))].sort(),
  );

  /** The états matching the search and filters, before the state chips. */
  protected readonly base = computed(() => {
    const q = this.q().trim().toLowerCase();
    return this.data().filter((r) => {
      if (q && !(r.s.teacherName.toLowerCase().includes(q) || (r.s.employeeNumber ?? '').toLowerCase().includes(q))) {
        return false;
      }
      if (this.grade() !== 'all' && r.s.gradeLabel !== this.grade()) {
        return false;
      }
      if (this.statut() !== 'all' && r.s.permanent !== (this.statut() === 'perm')) {
        return false;
      }
      // The month holds work of that kind, paid or included in the salary.
      if (this.feeFilter() !== 'all' && !r.has[this.feeFilter() as FeeKey]) {
        return false;
      }
      if (this.dirFilter() !== 'all' && r.dirOk !== (this.dirFilter() === 'yes')) {
        return false;
      }
      return true;
    });
  });

  protected readonly filtered = computed(() =>
    this.base().filter((r) => this.etat() === 'all' || r.s.status === this.etat()),
  );

  protected readonly sorted = computed(() => {
    const { key, dir } = this.sort();
    return this.filtered()
      .slice()
      .sort((x, y) => {
        const a = sortValue(x, key);
        const b = sortValue(y, key);
        const c = typeof a === 'string' ? a.localeCompare(b as string) : a - (b as number);
        return (c || x.s.teacherName.localeCompare(y.s.teacherName) || x.month.localeCompare(y.month)) * dir;
      });
  });

  protected readonly pageCount = computed(() => Math.max(1, Math.ceil(this.sorted().length / this.pageSize())));
  protected readonly currentPage = computed(() => Math.min(this.page(), this.pageCount()));
  protected readonly shown = computed(() =>
    this.sorted().slice((this.currentPage() - 1) * this.pageSize(), this.currentPage() * this.pageSize()),
  );
  protected readonly pages = computed(() => Array.from({ length: this.pageCount() }, (_, i) => i + 1));

  /** Each teacher's avatar colour, by his place in the alphabet. */
  private readonly teacherOrder = computed(() =>
    [...new Set(Object.values(this.byMonth() ?? {}).flatMap((l) => l.map((s) => s.teacherName)))].sort(),
  );

  protected readonly count = (status: StatementStatus) => this.data().filter((r) => r.s.status === status).length;

  protected readonly kpis = computed(() => {
    const data = this.data();
    const teachers = new Set(data.map((r) => r.s.teacherId)).size;
    return [
      {
        id: 'all' as Etat,
        label: this.all() ? 'Honoraires du semestre' : 'Honoraires du mois',
        value: `${amountText(data.reduce((t, r) => t + r.s.totalAmount, 0))} DT`,
        hint: `${plural(data.length, 'état')} · ${plural(teachers, 'enseignant')}`,
        icon: ICON.wallet,
        tone: 'blue',
      },
      {
        id: 'TEACHER_APPROVED' as Etat,
        label: 'À approuver',
        value: String(this.count('TEACHER_APPROVED')),
        hint: 'Validés par l’enseignant',
        icon: ICON.check,
        tone: 'amber',
      },
      {
        id: 'OPEN' as Etat,
        label: 'En attente des enseignants',
        value: String(this.count('OPEN')),
        hint: 'Pas encore validés',
        icon: ICON.clock,
        tone: 'info',
      },
      {
        id: 'CLAIMED' as Etat,
        label: 'Réclamations',
        value: String(this.count('CLAIMED')),
        hint: 'À corriger puis renvoyer',
        icon: ICON.flag,
        tone: 'red',
      },
    ];
  });

  protected readonly chips = computed(() =>
    (
      [
        ['all', 'Tous', '#8A93A6'],
        ['OPEN', 'En attente de l’enseignant', '#2C5AD6'],
        ['TEACHER_APPROVED', 'Validé par l’enseignant', '#D99A1E'],
        ['APPROVED', 'Approuvé', '#1E8E5A'],
        ['CLAIMED', 'Réclamation', '#C8323C'],
      ] as [Etat, string, string][]
    ).map(([id, label, dot]) => ({
      id,
      label,
      dot,
      count: id === 'all' ? this.base().length : this.base().filter((r) => r.s.status === id).length,
    })),
  );

  /** Months the direction can approve now, and months whose teacher can be reminded. */
  private approvable(rows: StatementRow[]): StatementRow[] {
    return rows.filter((r) => r.s.status === 'TEACHER_APPROVED');
  }

  private remindable(rows: StatementRow[]): StatementRow[] {
    return rows.filter((r) => r.s.status === 'OPEN' && !r.s.reminderSentAt && monthStarted(r.month, this.today));
  }

  protected readonly toApprove = computed(() => this.approvable(this.data()));
  protected readonly toRemind = computed(() => this.remindable(this.data()));
  protected readonly approveLabel = computed(() => {
    const n = this.toApprove().length;
    return n === 0 ? 'Rien à approuver' : n === 1 ? 'Approuver 1 état validé' : `Approuver les ${n} états validés`;
  });
  protected readonly confirmText = computed(() => {
    const n = this.toApprove().length;
    const what =
      n > 1
        ? `Les ${n} états validés par leur enseignant · ${this.periodName()} seront approuvés par la direction et payés`
        : `L’état validé par l’enseignant · ${this.periodName()} sera approuvé par la direction et payé`;
    return `${what} avec le semestre. Vous pourrez désapprouver un mois depuis son état tant qu’il n’est pas dans une fiche de paiement.`;
  });
  protected readonly remindLabel = computed(() => {
    const n = this.toRemind().length;
    return n === 0 ? 'Aucun rappel à envoyer' : n === 1 ? 'Rappeler 1 enseignant' : `Rappeler les ${n} en attente`;
  });
  protected readonly selection = computed(() => this.data().filter((r) => this.selected()[r.key]));
  protected readonly selApprove = computed(() => this.approvable(this.selection()));
  protected readonly selRemind = computed(() => this.remindable(this.selection()));
  protected readonly allChecked = computed(
    () => this.shown().length > 0 && this.shown().every((r) => this.selected()[r.key]),
  );

  protected readonly periodName = computed(() =>
    this.all() ? `${this.semName()} · ${this.semYear()}, tous les mois` : this.longName(this.month()),
  );

  /** "Semestre payé le 12 sept. 2026" once every paid sheet of the semester is paid. */
  protected readonly paidNote = computed(() => {
    const rows = this.semester().flatMap((m) => this.byMonth()?.[m] ?? []);
    if (!rows.some((s) => s.payment === 'PAID') || rows.some((s) => s.payment === 'IN_SHEET')) {
      return null;
    }
    const last = rows
      .map((s) => s.paidAt)
      .filter((d): d is string => !!d)
      .sort()
      .pop();
    return last
      ? `Semestre payé le ${new Date(last).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}`
      : 'Semestre payé';
  });

  protected readonly anyFilter = computed(
    () =>
      !!this.q().trim() ||
      this.grade() !== 'all' ||
      this.statut() !== 'all' ||
      this.feeFilter() !== 'all' ||
      this.dirFilter() !== 'all' ||
      this.etat() !== 'all',
  );

  protected readonly foot = computed(() => {
    const rows = this.filtered();
    const sum = (fn: (r: StatementRow) => number) => rows.reduce((t, r) => t + fn(r), 0);
    return {
      label: `Total · ${plural(rows.length, 'état')}`,
      cells: FEE_KEYS.map((k) => amountText(sum((r) => r.amounts[k]))),
      total: amountText(sum((r) => r.s.totalAmount)),
      ens: `${sum((r) => (r.ensOk ? 1 : 0))} / ${rows.length}`,
      dir: `${sum((r) => (r.dirOk ? 1 : 0))} / ${rows.length}`,
    };
  });

  protected readonly pageText = computed(() => {
    const n = this.sorted().length;
    if (n === 0) {
      return '0 résultat';
    }
    const from = (this.currentPage() - 1) * this.pageSize() + 1;
    return `${from}–${Math.min(this.currentPage() * this.pageSize(), n)} sur ${n}`;
  });

  private reloadTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.years.load();
    this.load();
    // Years ticked in the top bar without the semester shown: the newest of theirs opens (this month if it is in it).
    effect(() => {
      const allowed = this.allowed();
      const shown = this.semester()[0];
      if (allowed.length && !allowed.includes(shown)) {
        untracked(() => this.openSemester(allowed[allowed.length - 1]));
      }
    });
    // A teacher validating, withdrawing or claiming his month shows at once.
    const destroy = inject(DestroyRef);
    inject(LiveService)
      .work.pipe(takeUntilDestroyed(destroy))
      .subscribe((work) => {
        if ((work.kind === 'TeacherStatement' || work.kind === 'TeacherStatementRead') && !this.busy()) {
          clearTimeout(this.reloadTimer);
          this.reloadTimer = setTimeout(() => this.load(), 300);
        }
      });
    destroy.onDestroy(() => clearTimeout(this.reloadTimer));
  }

  // ---- Months and semesters ----

  protected longName(key: string): string {
    const [y, m] = key.split('-').map(Number);
    const name = new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long' });
    return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${y}`;
  }

  /** "Novembre" for "2026-11". */
  protected monthOnly(key: string): string {
    return this.longName(key).split(' ')[0];
  }

  protected shortName(key: string): string {
    const [y, m] = key.split('-').map(Number);
    const name = new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'short' });
    return `${name.charAt(0).toUpperCase()}${name.slice(1)}`;
  }

  /**
   * The previous or next semester of the ticked years (skipping the years not ticked): this month when it is the
   * current one, else all its months.
   */
  protected stepSemester(by: number): void {
    const allowed = this.allowed();
    if (allowed.length) {
      const target = allowed[this.place() + by];
      if (target) {
        this.openSemester(target);
      }
      return;
    }
    this.openSemester(shiftMonth(this.semester()[0], 6 * by));
  }

  private openSemester(first: string): void {
    if (semesterMonths(first).includes(this.thisMonth)) {
      this.show(this.thisMonth, false);
    } else {
      this.show(first, true);
    }
  }

  protected pickCard(key: string): void {
    if (key === 'all') {
      this.show(this.semester()[0], true);
    } else {
      this.show(key, false);
    }
  }

  /** The month picker: "all:2026-09" for a whole semester, else a month. */
  protected pickOption(value: string): void {
    if (value.startsWith('all:')) {
      this.show(value.slice(4), true);
    } else {
      this.show(value, false);
    }
  }

  /** Opens the picker on the semester shown. */
  protected togglePicker(): void {
    if (this.pickerOpen()) {
      this.pickerOpen.set(false);
      return;
    }
    const at = this.pickerSemesters().findIndex((s) => s.first === this.semester()[0]);
    this.pickerSem.set(Math.max(0, at));
    this.pickerOpen.set(true);
  }

  /** Browses the picker's semesters: +1 is older (the list is newest first). */
  protected browseSemester(by: number): void {
    const next = this.pickerSem() + by;
    if (next >= 0 && next < this.pickerSemesters().length) {
      this.pickerSem.set(next);
    }
  }

  protected pickFromPicker(value: string): void {
    this.pickerOpen.set(false);
    this.pickOption(value);
  }

  private show(month: string, all: boolean): void {
    const sameSemester = semesterMonths(month)[0] === this.semester()[0];
    this.month.set(month);
    this.all.set(all);
    this.selected.set({});
    this.expanded.set(null);
    this.page.set(1);
    // Kept in the address, so coming back from a teacher's month shows the same month.
    void this.router.navigate([], { queryParams: { mois: month, tout: all ? '1' : null }, replaceUrl: true });
    if (!sameSemester) {
      this.load();
    }
  }

  // ---- Filters, sorting, pages, selection ----

  protected setFilter(filter: 'grade' | 'statut' | 'feeFilter' | 'dirFilter' | 'q', value: string): void {
    this[filter].set(value);
    this.page.set(1);
  }

  protected pickEtat(id: Etat, fromKpi = false): void {
    this.etat.set(fromKpi && (id === 'all' || this.etat() === id) ? 'all' : id);
    this.page.set(1);
  }

  protected clearFilters(): void {
    this.q.set('');
    this.grade.set('all');
    this.statut.set('all');
    this.feeFilter.set('all');
    this.dirFilter.set('all');
    this.etat.set('all');
    this.page.set(1);
  }

  protected sortBy(key: string): void {
    const current = this.sort();
    this.sort.set({
      key,
      dir: current.key === key ? (-current.dir as 1 | -1) : ['num', 'name', 'month'].includes(key) ? 1 : -1,
    });
    this.page.set(1);
  }

  protected sortIcon(key: string): string {
    const s = this.sort();
    if (s.key !== key) {
      return 'M8 9l4-4 4 4M16 15l-4 4-4-4';
    }
    return s.dir === 1 ? 'M12 5v14M8 15l4 4 4-4' : 'M12 19V5M8 9l4-4 4 4';
  }

  protected sortAria(h: Head): string {
    const s = this.sort();
    const on = s.key === h.key;
    return `Trier par ${h.full.toLowerCase()}${on ? (s.dir === 1 ? ', croissant' : ', décroissant') : ''}`;
  }

  protected setPageSize(value: string): void {
    this.pageSize.set(Number(value));
    this.page.set(1);
  }

  protected toggle(r: StatementRow): void {
    const next = { ...this.selected() };
    if (next[r.key]) {
      delete next[r.key];
    } else {
      next[r.key] = true;
    }
    this.selected.set(next);
  }

  protected toggleAll(): void {
    const on = !this.allChecked();
    const next = { ...this.selected() };
    for (const r of this.shown()) {
      if (on) {
        next[r.key] = true;
      } else {
        delete next[r.key];
      }
    }
    this.selected.set(next);
  }

  protected toggleDetail(r: StatementRow): void {
    this.expanded.set(this.expanded() === r.key ? null : r.key);
  }

  // ---- What a row shows ----

  protected initials(name: string): string {
    return name
      .split(' ')
      .filter(Boolean)
      .map((w) => w[0])
      .slice(0, 2)
      .join('');
  }

  protected avatar(r: StatementRow): string {
    return `av-${Math.max(0, this.teacherOrder().indexOf(r.s.teacherName)) % 5}`;
  }

  protected link(r: StatementRow): string[] {
    return ['/honoraires/etats', r.s.teacherId, r.month];
  }

  protected ensText(r: StatementRow): string {
    if (r.claimed) {
      return 'Réclamation';
    }
    if (r.ensOk) {
      return shortDay(r.s.teacherApprovedAt);
    }
    return r.s.reminderSentAt ? 'Rappelé' : 'En attente';
  }

  protected ensTitle(r: StatementRow): string {
    if (r.claimed) {
      return `Réclamation${r.s.claimComment ? ` : ${r.s.claimComment}` : ''}`;
    }
    return r.ensOk
      ? `Validé par l’enseignant le ${shortDay(r.s.teacherApprovedAt)}`
      : 'Pas encore validé par l’enseignant';
  }

  protected dirText(r: StatementRow): string {
    return r.dirOk ? shortDay(r.s.directionApprovedAt) : r.ensOk ? 'À approuver' : '—';
  }

  protected dirTitle(r: StatementRow): string {
    if (!r.dirOk) {
      return 'Pas encore approuvé par la direction';
    }
    const paid = r.s.payment === 'PAID' && r.s.paidAt ? ` · payé le ${shortDay(r.s.paidAt)}` : '';
    return `Approuvé par la direction${paid}`;
  }

  protected tiles(r: StatementRow): { label: string; amount: number; qty: string }[] {
    const s = r.s;
    return [
      {
        label: 'Enseignement',
        amount: s.teachingAmount,
        qty: s.permanent
          ? `${hoursLabel(s.paidHours)} payées sur ${hoursLabel(s.countedHours)}`
          : hoursLabel(s.countedHours),
      },
      { label: 'Surveillances', amount: s.invigilationAmount, qty: hoursLabel(s.invigilationHours) },
      { label: 'Stages', amount: s.supervisionAmount, qty: plural(s.pfeStudents, 'étudiant') },
      { label: 'Soutenances · membre de jury', amount: s.memberAmount, qty: plural(s.members, 'soutenance') },
      { label: 'Soutenances · président du jury', amount: s.presidentAmount, qty: plural(s.presidents, 'soutenance') },
      { label: 'Soutenances · rapporteur', amount: s.reporterAmount, qty: plural(s.reporters, 'soutenance') },
    ];
  }

  /** The month's follow-up: sent (or reminded), validated (or claimed), approved, then paid. */
  protected steps(r: StatementRow): { label: string; date: string; look: 'ok' | 'bad' | 'todo' }[] {
    const s = r.s;
    const steps: { label: string; date: string; look: 'ok' | 'bad' | 'todo' }[] = [
      s.reminderSentAt
        ? { label: 'Rappel envoyé à l’enseignant', date: shortDay(s.reminderSentAt), look: 'ok' }
        : { label: 'État envoyé à l’enseignant', date: `1er ${this.shortName(r.month).toLowerCase()}`, look: 'ok' },
      r.claimed
        ? { label: 'Réclamation de l’enseignant', date: '', look: 'bad' }
        : {
            label: 'Validé par l’enseignant',
            date: r.ensOk ? shortDay(s.teacherApprovedAt) : '—',
            look: r.ensOk ? 'ok' : 'todo',
          },
      {
        label: 'Approuvé par la direction',
        date: r.dirOk ? shortDay(s.directionApprovedAt) : '—',
        look: r.dirOk ? 'ok' : 'todo',
      },
    ];
    if (s.payment === 'PAID') {
      steps.push({ label: 'Payé avec le semestre', date: shortDay(s.paidAt), look: 'ok' });
    } else if (s.payment === 'IN_SHEET') {
      steps.push({ label: 'Dans la fiche du semestre', date: 'À payer', look: 'todo' });
    }
    return steps;
  }

  protected canRemind(r: StatementRow): boolean {
    return this.remindable([r]).length > 0;
  }

  // ---- Actions ----

  protected approve(r: StatementRow): void {
    this.run(
      this.api.post(`/finances/statements/${r.s.teacherId}/${r.month}/approve`, {}),
      `${r.s.teacherName} · ${this.longName(r.month).toLowerCase()} approuvé.`,
    );
  }

  protected remind(r: StatementRow): void {
    this.run(
      this.api.post(`/finances/statements/${r.s.teacherId}/${r.month}/remind`, {}),
      `Rappel envoyé à ${r.s.teacherName}.`,
    );
  }

  /** Approves every validated month shown (asked first), or the ticked ones. */
  protected approveAll(rows: StatementRow[]): void {
    this.confirmAll.set(false);
    this.batch('approve', rows, (done) => `${plural(done, 'état')} approuvé${done > 1 ? 's' : ''}.`);
  }

  protected remindAll(rows: StatementRow[]): void {
    this.batch('remind', rows, (done) => `${plural(done, 'rappel')} envoyé${done > 1 ? 's' : ''}.`);
  }

  protected exportCsv(rows: StatementRow[]): void {
    const blob = new Blob(['﻿', csvOf(rows)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `etats-${this.all() ? `semestre-${this.semester()[0]}` : this.month()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  private batch(action: 'approve' | 'remind', rows: StatementRow[], done: (n: number) => string): void {
    if (rows.length === 0) {
      return;
    }
    const months = rows.map((r) => ({ teacherId: r.s.teacherId, month: r.month }));
    this.busy.set(true);
    this.error.set(null);
    this.api.post<{ done: number; skipped: number }>(`/finances/statements/${action}`, { months }).subscribe({
      next: (result) => {
        this.busy.set(false);
        this.selected.set({});
        const skipped = result.skipped > 0 ? ` ${plural(result.skipped, 'état')} déjà changé${result.skipped > 1 ? 's' : ''}, laissé${result.skipped > 1 ? 's' : ''} tel${result.skipped > 1 ? 's' : ''} quel${result.skipped > 1 ? 's' : ''}.` : '';
        this.notice.set(done(result.done) + skipped);
        this.load();
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(errorMessage(e));
      },
    });
  }

  private run(call: ReturnType<ApiService['post']>, message: string): void {
    this.busy.set(true);
    this.error.set(null);
    call.subscribe({
      next: () => {
        this.busy.set(false);
        this.notice.set(message);
        this.load();
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(errorMessage(e));
      },
    });
  }

  /** Loads the started months of the semester shown, together. */
  private load(): void {
    const months = this.semester().filter((m) => monthStarted(m, this.today));
    const calls = months.map((m) => this.api.get<StatementSummary[]>('/finances/statements', { month: m }));
    (calls.length ? forkJoin(calls) : of([] as StatementSummary[][])).subscribe({
      next: (lists) => {
        const byMonth: Record<string, StatementSummary[]> = {};
        months.forEach((m, i) => (byMonth[m] = lists[i]));
        this.byMonth.set(byMonth);
      },
      error: (e) => {
        this.byMonth.set({});
        this.error.set(errorMessage(e));
      },
    });
  }
}
