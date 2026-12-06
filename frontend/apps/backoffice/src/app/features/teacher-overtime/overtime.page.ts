import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AcademicYear, ApiService, Overtime, OvertimeSemester, errorMessage } from '@edu/core';
import { CurrentYearService } from '../../core/current-year.service';
import { downloadCsv } from '../../shared/download-csv';
import {
  Situation,
  dayExtra,
  hoursShort,
  initials,
  overtimeCsv,
  semesterState,
  signedHours,
  situationOf,
  yearExtra,
} from './overtime.model';
import { ComboboxComponent, toastSignal } from '@edu/ui';

/** A teacher of the list with what the page reads from him. */
interface OvertimeRow {
  o: Overtime;
  extra: number;
  situation: Situation;
}

/** How a semester cell reads: hours done and due, the difference, and its bar. */
interface SemCell {
  future: boolean;
  done: string;
  due: string;
  delta: string;
  tone: 'over' | 'short' | 'muted' | 'all';
  pct: number;
  bar: 'blue' | 'green' | 'red' | 'light' | 'none';
  eve: string;
  /** The hours done in green (beyond the charge) or red (short), once the semester is over. */
  strong: 'over' | 'short' | '';
}

const SORT_ICON_IDLE = 'M8 9l4-4 4 4M16 15l-4 4-4-4';

/**
 * Heures supplémentaires: each teacher's day hours against his charge, semester by semester, his evening hours (always
 * paid) and PFE students against his grade's number, with what the extra is worth. The current year or the one
 * before; a row opens the teacher's detail beside the list.
 */
@Component({
  selector: 'edu-overtime-page',
  imports: [ComboboxComponent, RouterLink],
  templateUrl: './overtime.page.html',
})
export class OvertimePage {
  private readonly api = inject(ApiService);
  private readonly yearService = inject(CurrentYearService);

  protected readonly today = new Date().toISOString().slice(0, 10);
  protected readonly hours = hoursShort;
  protected readonly signed = signedHours;
  protected readonly initialsOf = initials;
  protected readonly idleIcon = SORT_ICON_IDLE;

  /** The current academic year and the one before it. */
  protected readonly years = computed<AcademicYear[]>(() => {
    const all = [...this.yearService.years()].sort((a, b) => b.startDate.localeCompare(a.startDate));
    const current = all.find((y) => y.current) ?? all[0];
    if (!current) {
      return [];
    }
    const before = all.find((y) => y.startDate < current.startDate);
    return before ? [current, before] : [current];
  });
  private readonly chosenYearId = signal<string | null>(null);
  protected readonly year = computed<AcademicYear | null>(
    () => this.years().find((y) => y.id === this.chosenYearId()) ?? this.years()[0] ?? null,
  );

  /** The filters other than the search show once « Filtres » is pressed. */
  protected readonly filtersOpen = signal(false);
  protected readonly data = signal<Overtime[] | null>(null);
  protected readonly error = toastSignal('error');
  protected readonly q = signal('');
  protected readonly grade = signal('all');
  protected readonly statut = signal('all');
  protected readonly situation = signal<'all' | Situation>('all');
  protected readonly sort = signal<{ key: string; dir: 1 | -1 }>({ key: 'name', dir: 1 });
  protected readonly openId = signal<string | null>(null);
  /** The ticked teachers, by id. */
  protected readonly selected = signal<Record<string, true>>({});

  protected readonly rows = computed<OvertimeRow[]>(() =>
    (this.data() ?? []).map((o) => ({
      o,
      extra: yearExtra(o, this.today),
      situation: situationOf(o, this.today),
    })),
  );
  /** The semesters of the year, from the first teacher (they are the same for all). */
  protected readonly semesters = computed<OvertimeSemester[]>(() => this.data()?.[0]?.semesters ?? []);
  protected readonly cols = computed(
    () => `40px 56px minmax(220px, 1.5fr) 160px ${this.semesters().map(() => '150px 86px').join(' ')} 110px 104px 124px 56px`,
  );
  protected readonly grades = computed(() =>
    [...new Set(this.rows().map((r) => r.o.gradeLabel).filter((g): g is string => !!g))].sort(),
  );

  protected readonly base = computed(() => {
    const q = this.q().trim().toLowerCase();
    return this.rows().filter((r) => {
      if (
        q &&
        !(r.o.teacherName.toLowerCase().includes(q) || (r.o.employeeNumber ?? '').toLowerCase().includes(q))
      ) {
        return false;
      }
      if (this.grade() !== 'all' && r.o.gradeLabel !== this.grade()) {
        return false;
      }
      return this.statut() === 'all' || r.o.permanent === (this.statut() === 'perm');
    });
  });
  protected readonly filtered = computed(() =>
    this.base().filter((r) => this.situation() === 'all' || r.situation === this.situation()),
  );
  protected readonly sorted = computed(() => {
    const { key, dir } = this.sort();
    const value = (r: OvertimeRow): string | number => {
      if (key === 'name') return r.o.teacherName;
      if (key === 'grade') return r.o.gradeLabel ?? '';
      if (key === 'sup') return r.o.supervision.done;
      if (key === 'extra') return r.extra;
      if (key === 'amount') return r.o.totalAmount;
      const [kind, index] = key.split(':');
      const s = r.o.semesters[Number(index)];
      return s ? (kind === 'day' ? s.day.done : s.evening.done) : 0;
    };
    return this.filtered()
      .slice()
      .sort((x, y) => {
        const a = value(x);
        const b = value(y);
        const c = typeof a === 'string' ? a.localeCompare(b as string) : a - (b as number);
        return (c || x.o.teacherName.localeCompare(y.o.teacherName)) * dir;
      });
  });

  protected readonly heads = computed(() => [
    { key: 'num', label: '#', align: 'right' },
    { key: 'name', label: 'Enseignant', align: 'left' },
    { key: 'grade', label: 'Grade', align: 'left' },
    ...this.semesters().flatMap((_, i) => [
      { key: `day:${i}`, label: 'Jour', align: 'left' },
      { key: `eve:${i}`, label: 'Soir', align: 'right' },
    ]),
    { key: 'sup', label: 'Encadrements', align: 'right' },
    { key: 'extra', label: 'Heures sup.', align: 'right' },
    { key: 'amount', label: 'Montant', align: 'right' },
  ]);

  protected readonly kpis = computed(() => {
    const rows = this.rows();
    const current = this.year()?.current ?? true;
    return [
      {
        id: null,
        label: 'Montant des heures sup.',
        value: `${this.money(rows.reduce((t, r) => t + r.o.totalAmount, 0))} DT`,
        hint: current ? 'Année en cours, à ce jour' : `Année ${this.yearLabel(this.year())}`,
        icon: 'M3 7h15a3 3 0 0 1 3 3v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 7l12-3v3M16 14h2',
        tone: 'blue',
      },
      {
        id: null,
        label: 'Heures sup. au total',
        value: `${hoursShort(rows.reduce((t, r) => t + Math.max(0, r.extra), 0))} h`,
        hint: 'Jour au-delà de la charge et soir',
        icon: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
        tone: 'green-soft',
      },
      {
        id: 'over' as Situation,
        label: 'Au-delà de la charge',
        value: String(rows.filter((r) => r.situation === 'over').length),
        hint: 'Enseignants payés en heures sup.',
        icon: 'M4 17l6-6 4 4 6-6M14 9h6v6',
        tone: 'green',
      },
      {
        id: 'short' as Situation,
        label: 'Heures manquantes',
        value: String(rows.filter((r) => r.situation === 'short').length),
        hint: current ? 'Visible en fin de semestre' : 'Affiché, non déduit',
        icon: 'M12 8v5M12 16.5h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
        tone: 'red',
      },
    ];
  });

  protected readonly chips = computed(() =>
    (
      [
        ['all', 'Tous', '#8A93A6'],
        ['over', 'Au-delà de la charge', '#1E8E5A'],
        ['even', 'Dans la charge', '#2C5AD6'],
        ['short', 'Heures manquantes', '#C8323C'],
      ] as ['all' | Situation, string, string][]
    ).map(([id, label, dot]) => ({
      id,
      label,
      dot,
      count: id === 'all' ? this.base().length : this.base().filter((r) => r.situation === id).length,
    })),
  );

  protected readonly anyFilter = computed(
    () => !!this.q().trim() || this.grade() !== 'all' || this.statut() !== 'all' || this.situation() !== 'all',
  );

  protected readonly foot = computed(() => {
    const rows = this.filtered();
    const sum = (fn: (r: OvertimeRow) => number) => rows.reduce((t, r) => t + fn(r), 0);
    return {
      label: `Total · ${rows.length} enseignant${rows.length > 1 ? 's' : ''}`,
      sems: this.semesters().flatMap((s, i) => {
        const future = semesterState(s, this.today) === 'future';
        return [
          { text: future ? '—' : `${hoursShort(sum((r) => r.o.semesters[i]?.day.done ?? 0))} h`, future, right: false },
          { text: future ? '—' : `${hoursShort(sum((r) => r.o.semesters[i]?.evening.done ?? 0))} h`, future, right: true },
        ];
      }),
      sup: String(sum((r) => r.o.supervision.done)),
      extra: signedHours(sum((r) => r.extra)),
      amount: this.money(sum((r) => r.o.totalAmount)),
    };
  });

  /** The teacher whose detail is open, his place in the list. */
  protected readonly openIndex = computed(() => this.sorted().findIndex((r) => r.o.teacherId === this.openId()));
  protected readonly opened = computed(() => this.sorted()[this.openIndex()] ?? null);

  constructor() {
    this.yearService.load();
    effect(() => {
      const year = this.year();
      if (year) {
        untracked(() => this.load(year.id));
      }
    });
  }

  // ---- Reading ----

  protected money(n: number): string {
    const [whole, decimals] = Math.abs(n).toFixed(3).split('.');
    return `${n < 0 ? '-' : ''}${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')},${decimals}`;
  }

  protected yearLabel(y: AcademicYear | null): string {
    if (!y) {
      return '';
    }
    return `${y.startDate.slice(0, 4)}–${y.endDate.slice(0, 4)}`;
  }

  /** "Semestre 1 · en cours", "Semestre 2 · à venir". */
  protected semLabel(s: OvertimeSemester): string {
    const state = semesterState(s, this.today);
    return state === 'running' ? `${s.name} · en cours` : state === 'future' ? `${s.name} · à venir` : s.name;
  }

  protected semCell(s: OvertimeSemester, permanent: boolean): SemCell {
    const state = semesterState(s, this.today);
    if (state === 'future') {
      return { future: true, done: 'À venir', due: '', delta: '', tone: 'muted', pct: 0, bar: 'none', eve: '—', strong: '' };
    }
    const day = s.day;
    const eve = s.evening.done > 0 ? `${hoursShort(s.evening.done)} h` : '—';
    const pct = permanent && day.due > 0 ? Math.min(100, Math.round((day.done / day.due) * 100)) : 100;
    if (!permanent) {
      return { future: false, done: hoursShort(day.done), due: ' h', delta: 'tout sup.', tone: 'all', pct, bar: 'light', eve, strong: '' };
    }
    const due = ` / ${hoursShort(day.due)} h`;
    if (state === 'running') {
      return day.extra > 0
        ? { future: false, done: hoursShort(day.done), due, delta: signedHours(day.extra), tone: 'over', pct, bar: 'green', eve, strong: '' }
        : {
            future: false,
            done: hoursShort(day.done),
            due,
            delta: `reste ${hoursShort(Math.max(0, day.due - day.done))} h`,
            tone: 'muted',
            pct,
            bar: 'blue',
            eve,
            strong: '',
          };
    }
    if (day.extra > 0) {
      return { future: false, done: hoursShort(day.done), due, delta: signedHours(day.extra), tone: 'over', pct, bar: 'green', eve, strong: 'over' };
    }
    if (day.extra < 0) {
      return { future: false, done: hoursShort(day.done), due, delta: signedHours(day.extra), tone: 'short', pct, bar: 'red', eve, strong: 'short' };
    }
    return { future: false, done: hoursShort(day.done), due, delta: 'pile', tone: 'muted', pct, bar: 'blue', eve, strong: '' };
  }

  protected avatar(r: OvertimeRow): string {
    const names = this.rows().map((x) => x.o.teacherName).sort();
    return `av-${Math.max(0, names.indexOf(r.o.teacherName)) % 5}`;
  }

  protected sortIcon(key: string): string {
    const s = this.sort();
    if (s.key !== key) {
      return SORT_ICON_IDLE;
    }
    return s.dir === 1 ? 'M12 5v14M8 15l4 4 4-4' : 'M12 19V5M8 9l4-4 4 4';
  }

  /** The detail's blocks: day and evening of each semester, then the PFE students. */
  protected blocks(r: OvertimeRow) {
    const o = r.o;
    const blocks: {
      title: string;
      tag: string;
      tagTone: string;
      barLabel: string;
      done: string;
      due: string;
      doneTone: string;
      pct: number;
      bar: string;
      figs: { label: string; value: string; tone: string }[];
      note: string | null;
    }[] = [];
    for (const s of o.semesters) {
      const state = semesterState(s, this.today);
      const cell = this.semCell(s, o.permanent);
      const extra = dayExtra(s, this.today);
      const missing = Math.max(0, s.day.due - s.day.done);
      blocks.push({
        title: `Enseignement du jour · ${s.name}`,
        tag: state === 'future' ? 'À venir' : state === 'running' ? 'En cours' : 'Terminé',
        tagTone: state === 'future' ? 'muted' : state === 'running' ? 'info' : 'ok',
        barLabel: o.permanent ? 'Heures réalisées / dues' : 'Heures réalisées',
        done: state === 'future' ? '—' : hoursShort(s.day.done),
        due: state === 'future' ? '' : cell.due,
        doneTone: cell.strong,
        pct: cell.pct,
        bar: cell.bar,
        figs: [
          {
            label: 'Heures sup.',
            value: state === 'future' ? '—' : signedHours(o.permanent ? s.day.extra : s.day.done),
            tone: s.day.extra > 0 ? 'over' : s.day.extra < 0 && state === 'done' ? 'short' : '',
          },
          { label: 'Tarif horaire', value: s.day.rate === null ? '—' : `${this.money(s.day.rate)} DT`, tone: '' },
          { label: 'Montant', value: `${this.money(s.day.amount)} DT`, tone: '' },
        ],
        note:
          o.permanent && state === 'running' && missing > 0 && extra === 0
            ? `Semestre en cours : il reste ${hoursShort(missing)} h pour atteindre la charge.`
            : o.permanent && state === 'done' && s.day.extra < 0
              ? `Manque de ${hoursShort(-s.day.extra)} h : affiché, non déduit.`
              : null,
      });
      blocks.push({
        title: `Enseignement du soir · ${s.name}`,
        tag: 'Toujours payé',
        tagTone: 'orange',
        barLabel: 'Heures réalisées',
        done: state === 'future' ? '—' : hoursShort(s.evening.done),
        due: state === 'future' ? '' : ' h',
        doneTone: '',
        pct: s.evening.done > 0 ? 100 : 0,
        bar: 'orange',
        figs: [
          { label: 'Heures', value: state === 'future' ? '—' : `${hoursShort(s.evening.done)} h`, tone: '' },
          {
            label: 'Tarif du soir',
            value: s.evening.rate === null ? '—' : `${this.money(s.evening.rate)} DT`,
            tone: '',
          },
          { label: 'Montant', value: `${this.money(s.evening.amount)} DT`, tone: '' },
        ],
        note: null,
      });
    }
    const sup = o.supervision;
    blocks.push({
      title: 'Encadrement PFE',
      tag: o.permanent ? `${sup.due} compris dans le salaire` : 'Chaque étudiant payé',
      tagTone: 'violet',
      barLabel: o.permanent ? 'Étudiants encadrés / dus' : 'Étudiants encadrés',
      done: String(sup.done),
      due: o.permanent ? ` / ${sup.due}` : '',
      doneTone: sup.extra > 0 ? 'over' : sup.extra < 0 ? 'short' : '',
      pct: o.permanent && sup.due > 0 ? Math.min(100, Math.round((sup.done / sup.due) * 100)) : sup.done > 0 ? 100 : 0,
      bar: sup.extra > 0 ? 'green' : sup.extra < 0 ? 'red' : 'violet',
      figs: [
        { label: 'Supplémentaires', value: String(sup.extra), tone: sup.extra > 0 ? 'over' : sup.extra < 0 ? 'short' : '' },
        { label: 'Tarif', value: sup.rate === null ? '—' : `${this.money(sup.rate)} DT`, tone: '' },
        { label: 'Montant', value: `${this.money(sup.amount)} DT`, tone: '' },
      ],
      note: sup.extra < 0 ? `Manque de ${-sup.extra} étudiant(s) : affiché, non déduit.` : null,
    });
    return blocks;
  }

  // ---- Choosing ----

  protected pickYear(id: string): void {
    this.chosenYearId.set(id);
    this.openId.set(null);
  }

  protected pickKpi(id: Situation | null): void {
    this.situation.set(!id || this.situation() === id ? 'all' : id);
  }

  protected sortBy(key: string): void {
    const current = this.sort();
    this.sort.set({
      key,
      dir: current.key === key ? (-current.dir as 1 | -1) : ['name', 'grade'].includes(key) ? 1 : -1,
    });
  }

  protected clearFilters(): void {
    this.q.set('');
    this.grade.set('all');
    this.statut.set('all');
    this.situation.set('all');
  }

  protected open(r: OvertimeRow): void {
    this.openId.set(r.o.teacherId);
  }

  protected step(by: number): void {
    const next = this.sorted()[this.openIndex() + by];
    if (next) {
      this.openId.set(next.o.teacherId);
    }
  }

  protected exportCsv(rows = this.sorted()): void {
    downloadCsv(`heures-sup-${this.yearLabel(this.year())}.csv`, overtimeCsv(rows.map((r) => r.o), this.today));
  }

  protected readonly selection = computed(() => this.sorted().filter((r) => this.selected()[r.o.teacherId]));
  protected readonly allChecked = computed(
    () => this.sorted().length > 0 && this.sorted().every((r) => this.selected()[r.o.teacherId]),
  );

  protected toggle(r: OvertimeRow): void {
    const next = { ...this.selected() };
    if (next[r.o.teacherId]) delete next[r.o.teacherId];
    else next[r.o.teacherId] = true;
    this.selected.set(next);
  }

  protected toggleAll(): void {
    const on = !this.allChecked();
    const next = { ...this.selected() };
    for (const r of this.sorted()) {
      if (on) next[r.o.teacherId] = true;
      else delete next[r.o.teacherId];
    }
    this.selected.set(next);
  }

  private load(yearId: string): void {
    this.data.set(null);
    this.api.get<Overtime[]>('/finances/overtime', { academicYearId: yearId }).subscribe({
      next: (rows) => this.data.set(rows),
      error: (e) => {
        this.data.set([]);
        this.error.set(errorMessage(e));
      },
    });
  }
}
