import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import {
  AcademicPeriod,
  ApiService,
  FEE_KIND,
  FEE_STATUS,
  FeeKind,
  FeeSheet,
  FeeStatus,
  LiveService,
  SessionService,
  errorMessage,
  feeUnit,
  linesByKind,
  paidPeriod,
} from '@edu/core';
import { ComboboxComponent, ModalComponent, toastSignal } from '@edu/ui';
import { CurrentYearService } from '../../core/current-year.service';
import { downloadCsv } from '../../shared/download-csv';
import { inSemester, monthsOf, semesterOf, weekTotals, weeklyByTeacher, weeksOfMonth } from './teacher-fees.model';

type View = 'sheets' | 'weeks';
type Stage = 'all' | FeeStatus;

/** Which sheets the weekly view adds up. */
const WEEK_SCOPES: { id: string; value: FeeStatus[]; label: string }[] = [
  { id: 'all', value: ['PENDING', 'CONFIRMED', 'CLAIMED', 'PAID'], label: 'Toutes les fiches' },
  { id: 'paid', value: ['PAID'], label: 'Payées' },
  { id: 'confirmed', value: ['CONFIRMED'], label: 'Confirmées' },
];

/** A sheet state's pill colours. */
const STATE_TONE: Record<FeeStatus, string> = {
  PENDING: 'info',
  CLAIMED: 'bad',
  CONFIRMED: 'warn',
  PAID: 'ok',
  CANCELLED: 'muted',
};

/** The colour of each kind of line in a sheet. */
const KIND_COLOUR: Record<FeeKind, string> = {
  TEACHING_DAY: '#2C5AD6',
  TEACHING_DAY_EXTRA: '#2C5AD6',
  TEACHING_EVENING: '#7B9BEE',
  INVIGILATION_DAY: '#8B6FE0',
  INVIGILATION_EVENING: '#8B6FE0',
  SUPERVISION: '#D98A2B',
  JURY: '#EBB872',
  REPORTER: '#EBB872',
};

/** An action waiting for the staff to say yes. */
interface Confirm {
  title: string;
  text: string;
  label: string;
  danger: boolean;
  run: () => void;
}

const SORT_ICON_IDLE = 'M8 9l4-4 4 4M16 15l-4 4-4-4';

/** Two letters for the avatar ("BEN SALAH Amira" gives "BS"). */
function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}

/**
 * Paiements du semestre: at the end of a pay semester (September to February, March to August) the staff generate a
 * sheet per teacher from his approved months; the teacher checks it in his portal (confirms, or flags wrong lines),
 * the staff fix claims and recalculate, then pay the confirmed sheets, one by one or the ticked ones together. A
 * sheet opens beside the list; the weekly view shows what each teacher earned week by week.
 */
@Component({
  selector: 'edu-teacher-fees-page',
  imports: [ComboboxComponent, RouterLink, ModalComponent],
  templateUrl: './teacher-fees.page.html',
})
export class TeacherFeesPage {
  protected readonly session = inject(SessionService);
  private readonly api = inject(ApiService);
  private readonly yearService = inject(CurrentYearService);

  protected readonly kinds = FEE_KIND;
  protected readonly statuses = FEE_STATUS;
  protected readonly stateTone = STATE_TONE;
  protected readonly kindColour = KIND_COLOUR;
  protected readonly weekScopes = WEEK_SCOPES;
  protected readonly unit = feeUnit;
  protected readonly initialsOf = initials;
  protected readonly cols = '44px 64px minmax(220px, 1.6fr) 170px 110px 84px 130px 220px 190px';
  protected readonly today = new Date().toISOString().slice(0, 10);

  /** The semesters that started, of the years ticked in the top bar, newest first, each with the months it pays. */
  private readonly allPeriods = computed<AcademicPeriod[]>(() =>
    this.yearService
      .selected()
      .flatMap((y) => y.periods ?? [])
      .map(paidPeriod)
      .filter((p) => p.startDate <= this.today)
      .sort((a, b) => b.startDate.localeCompare(a.startDate)),
  );
  private readonly chosenPeriodId = signal<string | null>(null);
  /** The semester shown: the one chosen, else the one running today. */
  protected readonly period = computed<AcademicPeriod | null>(
    () =>
      this.allPeriods().find((p) => p.id === this.chosenPeriodId()) ??
      semesterOf([...this.allPeriods()].reverse(), this.today),
  );
  /** The semester cards: those of the ticked years. */
  protected readonly cards = computed(() => this.allPeriods());

  /** The filters other than the search show once « Filtres » is pressed. */
  protected readonly filtersOpen = signal(false);
  protected readonly view = signal<View>('sheets');
  protected readonly weekScope = signal('all');
  private readonly chosenMonth = signal<string | null>(null);
  private readonly sheets = signal<FeeSheet[] | null>(null);
  protected readonly generating = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = toastSignal('error');
  protected readonly notice = toastSignal('success');
  protected readonly confirm = signal<Confirm | null>(null);
  /** Sheets whose teacher was reminded while the page is open. */
  protected readonly reminded = signal<Record<string, true>>({});

  protected readonly q = signal('');
  protected readonly grade = signal('all');
  protected readonly statut = signal('all');
  protected readonly stage = signal<Stage>('all');
  protected readonly sort = signal<{ key: string; dir: 1 | -1 }>({ key: 'name', dir: 1 });
  protected readonly selected = signal<Record<string, true>>({});
  protected readonly openId = signal<string | null>(null);

  /** The live sheets of a semester (cancelled ones are gone). */
  private sheetsOf(period: AcademicPeriod | null): FeeSheet[] {
    return period ? (this.sheets() ?? []).filter((s) => s.status !== 'CANCELLED' && inSemester(s, period)) : [];
  }

  protected readonly ofSemester = computed(() => this.sheetsOf(this.period()));
  protected readonly sheetsLoaded = computed(() => this.sheets() !== null);
  /** " · Semestre 1 · 2026–2027" after a sheet's teacher. */
  protected readonly periodTitle = computed(() => {
    const period = this.period();
    return period ? ` · ${this.periodName(period)}` : '';
  });
  protected readonly grades = computed(() =>
    [...new Set(this.ofSemester().map((s) => s.gradeLabel).filter((g): g is string => !!g))].sort(),
  );

  protected readonly base = computed(() => {
    const q = this.q().trim().toLowerCase();
    return this.ofSemester().filter((s) => {
      if (
        q &&
        !((s.teacherName ?? '').toLowerCase().includes(q) || (s.employeeNumber ?? '').toLowerCase().includes(q))
      ) {
        return false;
      }
      if (this.grade() !== 'all' && s.gradeLabel !== this.grade()) {
        return false;
      }
      return this.statut() === 'all' || s.permanent === (this.statut() === 'perm');
    });
  });
  protected readonly filtered = computed(() =>
    this.base().filter((s) => this.stage() === 'all' || s.status === this.stage()),
  );
  protected readonly sorted = computed(() => {
    const { key, dir } = this.sort();
    const order: FeeStatus[] = ['PENDING', 'CLAIMED', 'CONFIRMED', 'PAID', 'CANCELLED'];
    const value = (s: FeeSheet): string | number => {
      switch (key) {
        case 'num':
          return s.recordNumber ?? 0;
        case 'grade':
          return s.gradeLabel ?? '';
        case 'type':
          return s.permanent ? 0 : 1;
        case 'hours':
          return s.totalHours;
        case 'amount':
          return s.totalAmount;
        case 'state':
          return order.indexOf(s.status);
        default:
          return s.teacherName ?? '';
      }
    };
    return this.filtered()
      .slice()
      .sort((x, y) => {
        const a = value(x);
        const b = value(y);
        const c = typeof a === 'string' ? a.localeCompare(b as string) : a - (b as number);
        return (c || (x.teacherName ?? '').localeCompare(y.teacherName ?? '')) * dir;
      });
  });

  protected readonly heads = [
    { key: 'num', label: '#', align: 'right' },
    { key: 'name', label: 'Enseignant', align: 'left' },
    { key: 'grade', label: 'Grade', align: 'left' },
    { key: 'type', label: 'Statut', align: 'left' },
    { key: 'hours', label: 'Heures', align: 'right' },
    { key: 'amount', label: 'Montant', align: 'right' },
    { key: 'state', label: 'État de la fiche', align: 'left' },
  ];

  protected readonly stages = computed(() => {
    const live = this.ofSemester();
    const by = (s: FeeStatus) => live.filter((x) => x.status === s);
    const sum = (list: FeeSheet[]) => list.reduce((t, s) => t + s.totalAmount, 0);
    return [
      {
        id: 'all' as Stage,
        step: '1',
        label: 'Fiches générées',
        count: live.length,
        hint: `${this.money(sum(live))} DT au total`,
        tone: 'grey',
      },
      { id: 'PENDING' as Stage, step: '2', label: 'Chez l’enseignant', count: by('PENDING').length, hint: 'À vérifier par lui', tone: 'info' },
      {
        id: 'CLAIMED' as Stage,
        step: '!',
        label: 'Réclamations',
        count: by('CLAIMED').length,
        hint: 'À corriger, puis recalculer',
        tone: 'bad',
      },
      {
        id: 'CONFIRMED' as Stage,
        step: '3',
        label: 'Confirmées, à payer',
        count: by('CONFIRMED').length,
        hint: `${this.money(sum(by('CONFIRMED')))} DT à verser`,
        tone: 'warn',
      },
      {
        id: 'PAID' as Stage,
        step: '4',
        label: 'Payées',
        count: by('PAID').length,
        hint: `${this.money(sum(by('PAID')))} DT versés`,
        tone: 'ok',
      },
    ];
  });

  protected readonly anyFilter = computed(
    () => !!this.q().trim() || this.grade() !== 'all' || this.statut() !== 'all' || this.stage() !== 'all',
  );
  protected readonly selection = computed(() => this.ofSemester().filter((s) => this.selected()[s.id]));
  protected readonly payable = computed(() => this.selection().filter((s) => s.status === 'CONFIRMED'));
  protected readonly allChecked = computed(
    () => this.sorted().length > 0 && this.sorted().every((s) => this.selected()[s.id]),
  );
  protected readonly foot = computed(() => {
    const rows = this.filtered();
    return {
      label: `Total · ${rows.length} fiche${rows.length > 1 ? 's' : ''}`,
      hours: `${this.hours(rows.reduce((t, s) => t + s.totalHours, 0))} h`,
      amount: this.money(rows.reduce((t, s) => t + s.totalAmount, 0)),
    };
  });

  // ---- Weekly view ----

  protected readonly months = computed(() => {
    const period = this.period();
    return period ? monthsOf(period) : [];
  });
  /** The month of the weekly view: the one chosen, else the current month if in the semester, else the first. */
  protected readonly month = computed(() => {
    const months = this.months();
    const now = this.today.slice(0, 7);
    const chosen = this.chosenMonth();
    return chosen && months.includes(chosen) ? chosen : months.includes(now) ? now : (months[0] ?? now);
  });
  /** The month picker of the weekly view: open or not, and the semester it browses (an index in the cards). */
  protected readonly pickerOpen = signal(false);
  protected readonly pickerIdx = signal(0);
  protected readonly pickerShown = computed(() => {
    const list = this.allPeriods();
    return list[Math.min(this.pickerIdx(), list.length - 1)] ?? null;
  });
  protected readonly thisMonth = this.today.slice(0, 7);
  /** The browsed semester's months as tiles. */
  protected readonly pickerMonths = computed(() => {
    const p = this.pickerShown();
    return (p ? monthsOf(p) : []).map((m) => ({
      key: m,
      short: this.monthChip(m),
      year: m.slice(0, 4),
      future: m > this.thisMonth,
    }));
  });
  protected readonly weeks = computed(() => weeksOfMonth(this.month()));
  protected readonly weekRows = computed(() =>
    weeklyByTeacher(
      this.ofSemester(),
      this.weeks(),
      WEEK_SCOPES.find((s) => s.id === this.weekScope())?.value ?? WEEK_SCOPES[0].value,
    ),
  );
  protected readonly weekSums = computed(() => weekTotals(this.weekRows(), this.weeks().length));
  protected readonly weekGrandTotal = computed(() => this.weekSums().reduce((a, b) => a + b, 0));
  protected readonly weekCols = computed(
    () => `minmax(220px, 1.4fr) repeat(${this.weeks().length}, minmax(110px, 1fr)) 150px`,
  );
  private readonly maxCell = computed(() => Math.max(1, ...this.weekRows().flatMap((r) => r.weeks)));

  // ---- The sheet beside the list ----

  protected readonly openIndex = computed(() => this.sorted().findIndex((s) => s.id === this.openId()));
  protected readonly opened = computed(() => this.sorted()[this.openIndex()] ?? null);

  constructor() {
    this.yearService.load();
    this.load();
    // A teacher's answer (confirmed or claimed) shows at once.
    inject(LiveService)
      .work.pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((work) => {
        if (work.kind === 'TeacherPayment') {
          this.load();
        }
      });
  }

  // ---- Reading ----

  protected money(n: number): string {
    const [whole, decimals] = Math.abs(n).toFixed(3).split('.');
    return `${n < 0 ? '-' : ''}${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')},${decimals}`;
  }

  protected hours(h: number): string {
    return (Math.round(h * 10) / 10).toString().replace('.', ',');
  }

  protected day(iso: string | null | undefined, year = false): string {
    if (!iso) {
      return '—';
    }
    return new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'short',
      ...(year ? { year: 'numeric' } : {}),
    });
  }

  /** "Semestre 1 · 2026–2027". */
  protected periodName(p: AcademicPeriod): string {
    const first = Number(p.startDate.slice(0, 4));
    const s1 = p.startDate.slice(5, 7) >= '08';
    return `${p.name.fr} · ${s1 ? `${first}–${first + 1}` : `${first - 1}–${first}`}`;
  }

  protected periodRange(p: AcademicPeriod): string {
    return `${this.day(p.startDate, true)} → ${this.day(p.endDate, true)}`;
  }

  protected periodOver(p: AcademicPeriod): boolean {
    return p.endDate < this.today;
  }

  protected cardTag(p: AcademicPeriod): { label: string; tone: string } {
    if (!this.periodOver(p)) {
      return { label: 'En cours', tone: 'info' };
    }
    const live = this.sheetsOf(p);
    return live.length > 0 && live.every((s) => s.status === 'PAID')
      ? { label: 'Payé', tone: 'ok' }
      : { label: 'À finaliser', tone: 'amber' };
  }

  protected cardSummary(p: AcademicPeriod): string {
    const n = this.sheetsOf(p).length;
    return n > 0 ? `${n} fiche${n > 1 ? 's' : ''}` : 'Aucune fiche générée';
  }

  protected semTotal(): string {
    const live = this.ofSemester();
    return `${live.length} fiche${live.length > 1 ? 's' : ''} · ${this.money(live.reduce((t, s) => t + s.totalAmount, 0))} DT`;
  }

  protected claims(s: FeeSheet): number {
    return s.lines.filter((l) => l.claimComment).length;
  }

  /** What a sheet's state says under its pill. */
  protected stateSub(s: FeeSheet): { text: string; bad: boolean } {
    switch (s.status) {
      case 'PAID':
        return { text: `Payée le ${this.day(s.paidAt, true)}`, bad: false };
      case 'CONFIRMED':
        return { text: `Confirmée le ${this.day(s.confirmedAt)}`, bad: false };
      case 'CLAIMED': {
        const n = this.claims(s);
        return { text: `${n} ligne${n > 1 ? 's' : ''} signalée${n > 1 ? 's' : ''}`, bad: true };
      }
      default:
        return {
          text: this.reminded()[s.id] ? 'Rappel envoyé' : `Envoyée le ${this.day(s.createdAt, true)}`,
          bad: false,
        };
    }
  }

  protected avatar(s: FeeSheet): string {
    const names = [...new Set(this.ofSemester().map((x) => x.teacherName ?? ''))].sort();
    return `av-${Math.max(0, names.indexOf(s.teacherName ?? '')) % 5}`;
  }

  protected sortIcon(key: string): string {
    const s = this.sort();
    if (s.key !== key) {
      return SORT_ICON_IDLE;
    }
    return s.dir === 1 ? 'M12 5v14M8 15l4 4 4-4' : 'M12 19V5M8 9l4-4 4 4';
  }

  protected weekLabel(i: number): string {
    const [year, month] = this.month().split('-').map(Number);
    const name = new Date(year, month - 1, 1).toLocaleDateString('fr-FR', { month: 'short' });
    return `${this.weeks()[i].label} ${name}`;
  }

  protected monthChip(month: string): string {
    const [year, m] = month.split('-').map(Number);
    const name = new Date(year, m - 1, 1).toLocaleDateString('fr-FR', { month: 'short' });
    return `${name.charAt(0).toUpperCase()}${name.slice(1)}`;
  }

  /** A week's cell, shaded by how much it holds. */
  protected heat(v: number): string {
    return v > 0 ? `rgba(44, 90, 214, ${(0.04 + 0.18 * (v / this.maxCell())).toFixed(3)})` : 'transparent';
  }

  protected steps(s: FeeSheet): { label: string; date: string; tone: string }[] {
    const confirmed = s.status === 'CONFIRMED' || s.status === 'PAID';
    return [
      { label: 'Envoyée', date: this.day(s.createdAt, true), tone: 'ok' },
      {
        label: s.status === 'CLAIMED' ? 'Réclamation' : 'Confirmée par l’enseignant',
        date: confirmed ? this.day(s.confirmedAt) : s.status === 'CLAIMED' ? 'À corriger' : 'En attente',
        tone: s.status === 'CLAIMED' ? 'bad' : confirmed ? 'ok' : 'off',
      },
      { label: 'Payée', date: s.status === 'PAID' ? this.day(s.paidAt, true) : '—', tone: s.status === 'PAID' ? 'ok' : 'off' },
    ];
  }

  protected groups(s: FeeSheet) {
    return linesByKind(s.lines).map((g) => {
      const rate = g.lines.find((l) => l.rate !== null)?.rate;
      return {
        ...g,
        label: FEE_KIND[g.kind].label,
        colour: KIND_COLOUR[g.kind],
        qty:
          FEE_KIND[g.kind].unit === 'h'
            ? `${this.hours(g.quantity)} h`
            : `${g.quantity} ${feeUnit(g.kind, g.quantity)}`,
        rate: rate ? `${this.money(rate)} DT${FEE_KIND[g.kind].unit === 'h' ? ' / h' : ''}` : '',
      };
    });
  }

  // ---- Choosing ----

  protected choosePeriod(id: string): void {
    this.chosenPeriodId.set(id);
    this.chosenMonth.set(null);
    this.stage.set('all');
    this.selected.set({});
    this.openId.set(null);
  }

  protected chooseMonth(month: string): void {
    this.chosenMonth.set(month);
  }

  /** "Décembre 2026" for "2026-12". */
  protected monthLong(month: string): string {
    const [year, m] = month.split('-').map(Number);
    const name = new Date(year, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long' });
    return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${year}`;
  }

  /** "Semestre 1" and "2026–2027", apart, for the picker's head. */
  protected periodParts(p: AcademicPeriod): { name: string; years: string } {
    const [name, years] = this.periodName(p).split(' · ');
    return { name, years };
  }

  /** Opens the month picker on the semester shown. */
  protected togglePicker(): void {
    if (this.pickerOpen()) {
      this.pickerOpen.set(false);
      return;
    }
    const at = this.allPeriods().findIndex((p) => p.id === this.period()?.id);
    this.pickerIdx.set(Math.max(0, at));
    this.pickerOpen.set(true);
  }

  /** Browses the picker's semesters: +1 is older (the cards are newest first). */
  protected browseSemester(by: number): void {
    const next = this.pickerIdx() + by;
    if (next >= 0 && next < this.allPeriods().length) {
      this.pickerIdx.set(next);
    }
  }

  /** A month of the picker: its semester becomes the one shown when it is another. */
  protected pickWeekMonth(month: string): void {
    const p = this.pickerShown();
    if (p && p.id !== this.period()?.id) {
      this.choosePeriod(p.id);
    }
    this.chooseMonth(month);
    this.pickerOpen.set(false);
  }

  /** Back to this month, in the semester running today. */
  protected pickThisMonth(): void {
    const p = semesterOf([...this.allPeriods()].reverse(), this.today);
    if (p && p.id !== this.period()?.id) {
      this.choosePeriod(p.id);
    }
    this.chooseMonth(this.thisMonth);
    this.pickerOpen.set(false);
  }

  protected pickStage(id: Stage): void {
    this.stage.set(this.stage() === id ? 'all' : id);
  }

  protected sortBy(key: string): void {
    const current = this.sort();
    this.sort.set({
      key,
      dir:
        current.key === key ? (-current.dir as 1 | -1) : ['name', 'grade', 'type', 'state'].includes(key) ? 1 : -1,
    });
  }

  protected clearFilters(): void {
    this.q.set('');
    this.grade.set('all');
    this.statut.set('all');
    this.stage.set('all');
  }

  protected toggle(s: FeeSheet): void {
    const next = { ...this.selected() };
    if (next[s.id]) {
      delete next[s.id];
    } else {
      next[s.id] = true;
    }
    this.selected.set(next);
  }

  protected toggleAll(): void {
    const on = !this.allChecked();
    const next = { ...this.selected() };
    for (const s of this.sorted()) {
      if (on) {
        next[s.id] = true;
      } else {
        delete next[s.id];
      }
    }
    this.selected.set(next);
  }

  protected step(by: number): void {
    const next = this.sorted()[this.openIndex() + by];
    if (next) {
      this.openId.set(next.id);
    }
  }

  // ---- Acting ----

  protected canPay(): boolean {
    return this.session.canRunAction('Payer');
  }

  protected canCancel(): boolean {
    return this.session.canRunAction('Annuler paiements');
  }

  /** Générer les honoraires du semestre: a sheet per teacher with unpaid approved work, sent to him to check. */
  protected generate(): void {
    const period = this.period();
    if (!period) {
      return;
    }
    this.generating.set(true);
    this.api.post<FeeSheet[]>('/finances/teacher-payments/generate', { academicPeriodId: period.id }).subscribe({
      next: (created) => {
        this.generating.set(false);
        this.error.set(null);
        this.notice.set(
          created.length === 0
            ? 'Aucun nouveau travail à payer pour ce semestre.'
            : `${created.length} fiche${created.length > 1 ? 's' : ''} envoyée${created.length > 1 ? 's' : ''} aux enseignants pour vérification.`,
        );
        this.load();
      },
      error: (e) => {
        this.generating.set(false);
        this.error.set(errorMessage(e));
      },
    });
  }

  protected askPay(sheets: FeeSheet[]): void {
    if (sheets.length === 0) {
      return;
    }
    const total = sheets.reduce((t, s) => t + s.totalAmount, 0);
    this.confirm.set({
      title: sheets.length > 1 ? `Payer ${sheets.length} fiches` : 'Marquer comme payée',
      text:
        sheets.length > 1
          ? `${sheets.length} fiches confirmées, ${this.money(total)} DT en tout, seront marquées payées.`
          : `${sheets[0].teacherName ?? 'Cet enseignant'} : ${this.money(total)} DT seront marqués payés.`,
      label: 'Marquer payée' + (sheets.length > 1 ? 's' : ''),
      danger: false,
      run: () =>
        this.act(
          sheets.map((s) => this.api.post(`/finances/teacher-payments/${s.id}/pay`, {})),
          `${sheets.length} fiche${sheets.length > 1 ? 's' : ''} payée${sheets.length > 1 ? 's' : ''}.`,
        ),
    });
  }

  protected askRecalculate(s: FeeSheet): void {
    this.confirm.set({
      title: 'Recalculer la fiche',
      text: `La fiche de ${s.teacherName ?? 'cet enseignant'} est remplacée par une nouvelle, calculée à nouveau et renvoyée à l’enseignant.`,
      label: 'Recalculer',
      danger: true,
      run: () =>
        this.act([this.api.post(`/finances/teacher-payments/${s.id}/recalculate`, {})], 'Fiche recalculée et renvoyée.'),
    });
  }

  protected askCancel(s: FeeSheet): void {
    this.confirm.set({
      title: 'Annuler la fiche',
      text: `La fiche de ${s.teacherName ?? 'cet enseignant'} est annulée : son travail pourra être payé à nouveau.`,
      label: 'Annuler la fiche',
      danger: true,
      run: () => this.act([this.api.post(`/finances/teacher-payments/${s.id}/cancel`, {})], 'Fiche annulée.'),
    });
  }

  protected remind(s: FeeSheet): void {
    this.busy.set(true);
    this.api.post(`/finances/teacher-payments/${s.id}/remind`, {}).subscribe({
      next: () => {
        this.busy.set(false);
        this.reminded.set({ ...this.reminded(), [s.id]: true });
        this.notice.set(`Rappel envoyé à ${s.teacherName ?? 'l’enseignant'}.`);
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(errorMessage(e));
      },
    });
  }

  protected exportCsv(sheets: FeeSheet[]): void {
    const cell = (v: string | number | null | undefined) => {
      const text = typeof v === 'number' ? v.toFixed(3).replace('.', ',') : (v ?? '');
      return /[;"\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const head = ['Matricule', 'Enseignant', 'Grade', 'Statut', 'Heures', 'Montant', 'État'].join(';');
    const lines = sheets.map((s) =>
      [
        s.employeeNumber,
        s.teacherName,
        s.gradeLabel,
        s.permanent ? 'Permanent' : 'Vacataire',
        this.hours(s.totalHours),
        s.totalAmount,
        FEE_STATUS[s.status].label,
      ]
        .map((v) => cell(v as string | number | null))
        .join(';'),
    );
    const period = this.period();
    downloadCsv(`paiements-${period ? period.startDate.slice(0, 7) : 'semestre'}.csv`, [head, ...lines].join('\r\n'));
  }

  protected runConfirm(): void {
    const c = this.confirm();
    this.confirm.set(null);
    c?.run();
  }

  private act(calls: ReturnType<ApiService['post']>[], message: string): void {
    this.busy.set(true);
    this.error.set(null);
    forkJoin(calls).subscribe({
      next: () => {
        this.busy.set(false);
        this.selected.set({});
        this.notice.set(message);
        this.load();
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(errorMessage(e));
        this.load();
      },
    });
  }

  private load(): void {
    this.api.get<FeeSheet[]>('/finances/teacher-payments').subscribe({
      next: (list) => this.sheets.set(list),
      error: (e) => {
        this.sheets.set([]);
        this.error.set(errorMessage(e));
      },
    });
  }
}
