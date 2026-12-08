import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ApiService, AppModule, PageResponse, SessionService, Student, isoDate, LiveService } from '@edu/core';
import { ChartSeries, IconComponent, IconName, LineChartComponent, EmptyStateComponent } from '@edu/ui';
import { buildNavGroups, moduleOfScreen } from '../../core/access';
import { rangeOf } from '../../shared/period';
import { Point, Severity, moduleStates, sortPoints } from './dashboard.model';

interface NewsItem {
  id: string;
  title: string;
  publishedAt: string;
}

/** GET /api/assiduite/attention */
interface Attention {
  callsDue: number;
  callsNotDone: number;
  absencePercent: number;
  atRiskPercent: number;
  hoursToValidate: number;
  justificationsWaiting: number;
}

/** The parts of GET /api/emploidutemps/slot-control the home counts. */
interface SlotReport {
  conflicts: unknown[];
  withoutTeacher: unknown[];
  withoutRoom: unknown[];
}

/** How an urgency reads. */
const LEVELS: Record<Severity, { label: string; badge: string }> = {
  critical: { label: 'Critique', badge: 'badge badge-danger' },
  watch: { label: 'À surveiller', badge: 'badge badge-warning' },
  info: { label: 'Info', badge: 'badge badge-info' },
};

/** One month of the attendance curve. */
interface MonthPoint {
  label: string;
  absence: number | null;
  calls: number | null;
}

/** The module cards of the home, with the screen each one opens. */
const MODULES: { label: string; module: AppModule; icon: IconName; link: string }[] = [
  { label: 'Scolarité', module: 'SCOLARITE', icon: 'users', link: '/apprenants' },
  { label: 'Pédagogie', module: 'PEDAGOGIE', icon: 'book', link: '/pedagogie' },
  { label: 'Emplois du temps', module: 'EMPLOIS_DU_TEMPS', icon: 'calendar', link: '/controle-creneaux' },
  { label: 'Stages', module: 'STAGES', icon: 'briefcase', link: '/stages' },
  { label: 'Finances', module: 'FINANCES', icon: 'wallet', link: '/finances' },
  { label: 'Administration', module: 'ADMINISTRATION', icon: 'settings', link: '/roles' },
];

/**
 * Home of the back office, "À traiter": the points to handle computed from the data (calls not made, slot conflicts,
 * requests waiting…), sorted critical / to watch / for information, with a card per module and the main figures.
 * Each source is only asked when the role may read it.
 */
@Component({
  selector: 'edu-dashboard-page',
  imports: [EmptyStateComponent, DatePipe, DecimalPipe, RouterLink, IconComponent, LineChartComponent],
  templateUrl: './dashboard.page.html',
  styleUrl: './dashboard.page.scss',
})
export class DashboardPage {
  protected readonly session = inject(SessionService);
  private readonly api = inject(ApiService);

  protected readonly today = isoDate(new Date());
  /** The points found so far, by key (each source answers on its own). */
  private readonly found = signal<Record<string, Point>>({});
  protected readonly points = computed(() => sortPoints(Object.values(this.found())));
  protected readonly severity = signal<Severity | 'all'>('all');
  /** Narrowed by module and by words, before the urgency. */
  protected readonly module = signal('');
  protected readonly query = signal('');
  private readonly matching = computed(() => {
    const words = this.query().trim().toLowerCase();
    return this.points().filter(
      (p) => (!this.module() || p.module === this.module()) && `${p.title} ${p.detail}`.toLowerCase().includes(words),
    );
  });
  protected readonly shownPoints = computed(() => {
    const s = this.severity();
    return s === 'all' ? this.matching() : this.matching().filter((p) => p.severity === s);
  });
  protected readonly counts = computed(() => {
    const of = (s: Severity) => this.matching().filter((p) => p.severity === s).length;
    return { all: this.matching().length, critical: of('critical'), watch: of('watch'), info: of('info') };
  });
  protected readonly headline = computed(() => {
    const all = this.points().length;
    const critical = this.points().filter((p) => p.severity === 'critical').length;
    if (all === 0) {
      return 'Rien à traiter';
    }
    const points = all > 1 ? `${all} points à traiter` : '1 point à traiter';
    return critical > 0 ? `${points}, dont ${critical} critique${critical > 1 ? 's' : ''}` : points;
  });
  protected readonly levels = LEVELS;
  /** The point shown beside the list: the one chosen, else the first. */
  protected readonly chosen = signal('');
  protected readonly selected = computed(
    () => this.shownPoints().find((p) => p.key === this.chosen()) ?? this.shownPoints()[0] ?? null,
  );
  protected readonly position = computed(() => this.shownPoints().findIndex((p) => p.key === this.selected()?.key) + 1);
  /** A card for each module the role sees and has a screen in (the same rule as the menu). */
  protected readonly modules = computed(() => {
    const menu = new Set(this.shortcutsAll().map((item) => item.link));
    const shown = MODULES.filter(
      (m) => this.session.isModuleVisible(m.module) && [...menu].some((link) => this.belongsTo(link, m.module)),
    );
    const states = moduleStates(
      this.points(),
      shown.map((m) => m.label),
    );
    return shown.map((m, i) => ({ ...m, ...states[i], link: this.firstScreen(m.module) ?? m.link }));
  });
  protected readonly severityChips: { value: Severity | 'all'; label: string }[] = [
    { value: 'all', label: 'à traiter' },
    { value: 'critical', label: 'critiques' },
    { value: 'watch', label: 'à surveiller' },
    { value: 'info', label: 'infos' },
  ];

  protected readonly students = signal<number | null>(null);
  protected readonly teachers = signal<number | null>(null);
  protected readonly attention = signal<Attention | null>(null);
  protected readonly callsPercent = computed(() => {
    const a = this.attention();
    return a && a.callsDue > 0 ? Math.round(((a.callsDue - a.callsNotDone) / a.callsDue) * 100) : null;
  });
  protected readonly news = signal<NewsItem[]>([]);
  /** The last six months of attendance: absence rate and calls made, month by month. */
  private readonly months = signal<MonthPoint[]>([]);
  protected readonly chartLabels = computed(() => this.months().map((m) => m.label));
  protected readonly chartSeries = computed<ChartSeries[]>(() => [
    { name: "Taux d'absence", values: this.months().map((m) => m.absence) },
    { name: 'Appels faits', values: this.months().map((m) => m.calls) },
  ]);

  /** Every screen of the menu this role may open (the dashboard itself left out). */
  private readonly shortcutsAll = computed(() =>
    buildNavGroups(
      (type, operation) => this.session.can(type, operation),
      (module) => this.session.isModuleVisible(module),
      (link) => this.session.isSectionVisible(link),
    )
      .filter((group) => group.label !== 'Accueil')
      .flatMap((group) => group.items),
  );
  /** Shortcuts: the first six of them. */
  protected readonly shortcuts = computed(() => this.shortcutsAll().slice(0, 6));

  protected next(): void {
    const list = this.shownPoints();
    this.chosen.set(list[this.position() % list.length].key);
  }

  protected clear(): void {
    this.module.set('');
    this.query.set('');
    this.severity.set('all');
  }

  constructor() {
    inject(LiveService)
      .work.pipe(takeUntilDestroyed())
      .subscribe(() => this.load());
    this.load();
  }

  private belongsTo(link: string, module: AppModule): boolean {
    return moduleOfScreen(link) === module;
  }

  /** The first screen of a module the role may open, for its card. */
  private firstScreen(module: AppModule): string | null {
    return this.shortcutsAll().find((item) => moduleOfScreen(item.link) === module)?.link ?? null;
  }

  /** The module visible and the object readable: the same rule as the menu. */
  private may(type: string, module: Parameters<SessionService['isModuleVisible']>[0]): boolean {
    return this.session.can(type, 'READ') && this.session.isModuleVisible(module);
  }

  private add(...points: Point[]): void {
    this.found.update((all) => ({ ...all, ...Object.fromEntries(points.map((p) => [p.key, p])) }));
  }

  /** Asks each source the role may read; called again when new work arrives live. */
  private load(): void {
    if (this.may('AttendanceSheet', 'SCOLARITE')) {
      this.api.get<Attention>('/assiduite/attention').subscribe({
        next: (a) => {
          this.attention.set(a);
          this.add(
            {
              key: 'calls',
              module: 'Scolarité',
              severity: 'critical',
              title: 'Appels non faits',
              detail: `Assiduité · ${a.callsNotDone} séance(s) des 7 derniers jours sans appel confirmé`,
              count: a.callsNotDone,
              link: '/assiduite',
            },
            {
              key: 'justifications',
              module: 'Scolarité',
              severity: 'watch',
              title: 'Justificatifs à traiter',
              detail: "Assiduité · demandes d'absence en attente",
              count: a.justificationsWaiting,
              link: '/assiduite',
            },
            {
              key: 'hours',
              module: 'Pédagogie',
              severity: 'watch',
              title: 'Heures des enseignants à valider',
              detail: 'Assiduité · séances faites, heures non comptabilisées',
              count: a.hoursToValidate,
              link: '/assiduite',
            },
          );
        },
      });
    }
    if (this.may('SessionOccurrence', 'EMPLOIS_DU_TEMPS')) {
      const week = rangeOf('week', new Date());
      this.api.get<SlotReport>('/emploidutemps/slot-control', { ...week }).subscribe({
        next: (r) =>
          this.add(
            {
              key: 'conflicts',
              module: 'Emplois du temps',
              severity: 'critical',
              title: 'Conflits de créneaux',
              detail: 'Cette semaine · même salle, enseignant ou classe au même moment',
              count: r.conflicts.length,
              link: '/controle-creneaux',
            },
            {
              key: 'noTeacher',
              module: 'Emplois du temps',
              severity: 'watch',
              title: 'Séances sans enseignant',
              detail: 'Cette semaine · à affecter',
              count: r.withoutTeacher.length,
              link: '/controle-creneaux',
            },
            {
              key: 'noRoom',
              module: 'Emplois du temps',
              severity: 'info',
              title: 'Séances sans salle',
              detail: 'Cette semaine · salle à définir',
              count: r.withoutRoom.length,
              link: '/controle-creneaux',
            },
          ),
      });
    }
    if (this.may('DocumentRequest', 'SCOLARITE')) {
      this.api.get<PageResponse<unknown>>('/scolarite/document-requests', { status: 'SUBMITTED', size: 1 }).subscribe({
        next: (page) =>
          this.add({
            key: 'documents',
            module: 'Scolarité',
            severity: 'watch',
            title: 'Demandes de documents',
            detail: 'Scolarité · déposées, pas encore prises en charge',
            count: page.totalElements,
            link: '/demandes',
          }),
      });
    }
    if (this.may('MakeUpRequest', 'PEDAGOGIE')) {
      this.api.get<unknown[]>('/pedagogie/make-up-requests', { status: 'REQUESTED' }).subscribe({
        next: (list) =>
          this.add({
            key: 'makeUps',
            module: 'Pédagogie',
            severity: 'watch',
            title: 'Rattrapages à valider',
            detail: 'Pédagogie · demandés par les enseignants',
            count: list.length,
            link: '/pedagogie',
          }),
      });
    }
    if (this.may('Internship', 'STAGES')) {
      this.api.get<unknown[]>('/stages/internships', { status: 'PENDING_APPROVAL' }).subscribe({
        next: (list) =>
          this.add({
            key: 'internships',
            module: 'Stages',
            severity: 'watch',
            title: 'Stages à approuver',
            detail: 'Stages · déclarés par les apprenants',
            count: list.length,
            link: '/stages',
          }),
      });
    }
    if (this.may('Installment', 'FINANCES')) {
      this.api.get<unknown[]>('/finances/installments/overdue').subscribe({
        next: (list) =>
          this.add({
            key: 'overdue',
            module: 'Finances',
            severity: 'watch',
            title: 'Échéances en retard',
            detail: 'Finances · à relancer',
            count: list.length,
            link: '/finances',
          }),
      });
    }
    if (this.may('RoleChangeRequest', 'ADMINISTRATION')) {
      this.api.get<unknown[]>('/administration/role-change-requests').subscribe({
        next: (list) =>
          this.add({
            key: 'roles',
            module: 'Administration',
            severity: 'info',
            title: 'Changements de rôle à approuver',
            detail: 'Administration · demandes en attente',
            count: list.length,
            link: '/roles',
          }),
      });
    }
    if (this.may('AttendanceRecord', 'SCOLARITE') && this.months().length === 0) {
      this.loadMonths();
    }
    if (this.may('Student', 'SCOLARITE')) {
      this.api.get<PageResponse<Student>>('/scolarite/students', { size: 1 }).subscribe({
        next: (page) => this.students.set(page.totalElements),
      });
    }
    if (this.may('Teacher', 'PEDAGOGIE')) {
      this.api.get<unknown[]>('/pedagogie/teachers').subscribe({ next: (list) => this.teachers.set(list.length) });
    }
    this.api.get<NewsItem[]>('/me/news').subscribe({
      next: (list) => this.news.set(list.slice(0, 4)),
    });
  }

  /** Asks the absence overview for each of the last six months, then draws the curve once all have answered. */
  private loadMonths(): void {
    const today = new Date();
    const months = Array.from({ length: 6 }, (_, i) => new Date(today.getFullYear(), today.getMonth() - 5 + i, 1));
    const result: MonthPoint[] = months.map((m) => ({
      label: m.toLocaleDateString('fr-FR', { month: 'short' }),
      absence: null,
      calls: null,
    }));
    let left = months.length;
    months.forEach((start, i) => {
      const end = new Date(start.getFullYear(), start.getMonth() + 1, 0);
      const to = end > today ? today : end;
      this.api
        .get<{
          callsDue: number;
          callsDone: number;
          overall: { percent: number; lines: number };
        }>('/assiduite/absence-pilot', { from: isoDate(start), to: isoDate(to) })
        .subscribe({
          next: (p) => {
            result[i].absence = p.overall.lines > 0 ? Math.round(p.overall.percent) : null;
            result[i].calls = p.callsDue > 0 ? Math.round((p.callsDone / p.callsDue) * 100) : null;
          },
          complete: () => {
            if (--left === 0) {
              this.months.set(result);
            }
          },
          error: () => {
            if (--left === 0) {
              this.months.set(result);
            }
          },
        });
    });
  }
}
