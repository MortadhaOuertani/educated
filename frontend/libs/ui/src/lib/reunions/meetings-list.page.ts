import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService, SessionService, errorMessage } from '@edu/core';
import { ConfirmService } from '../confirm/confirm.service';
import { EmptyStateComponent } from '../empty-state/empty-state.component';
import { IconComponent } from '../icon/icon.component';
import { toastSignal } from '../toast/toast.service';
import { MeetingLineComponent } from './meeting-line.component';
import {
  CATEGORY_LABEL,
  Department,
  MINUTES_LABEL,
  MeetingCategory,
  MeetingRow,
  MeetingStatus,
  MeetingType,
  MinutesStatus,
  RaaTag,
  STATUS_LABEL,
  StructuralProject,
  query,
  saveBlob,
} from './reunions.model';

interface Year {
  id: string;
  code: string;
  startDate: string;
  endDate: string;
}

/**
 * Every meeting the person may see, with filters and exports (« Réunions », mode "all"), or the archive (« Archives »,
 * mode "archives"): one academic year at a time, by comité (type), département or projet, with a search in the
 * titles, descriptions, ordres du jour and comptes rendus, and the retention of old meetings.
 */
@Component({
  selector: 'edu-meetings-list-page',
  imports: [FormsModule, RouterLink, IconComponent, EmptyStateComponent, MeetingLineComponent],
  templateUrl: './meetings-list.page.html',
})
export class MeetingsListPage {
  private readonly api = inject(ApiService);
  protected readonly session = inject(SessionService);
  private readonly confirm = inject(ConfirmService);

  /** From the route data. */
  readonly mode = input<'all' | 'archives'>('all');

  protected readonly error = toastSignal('error');
  protected readonly notice = toastSignal('success');
  protected readonly rows = signal<MeetingRow[] | null>(null);
  protected readonly types = signal<MeetingType[]>([]);
  protected readonly projects = signal<StructuralProject[]>([]);
  protected readonly departments = signal<Department[]>([]);
  protected readonly tags = signal<RaaTag[]>([]);
  protected readonly years = signal<Year[]>([]);
  protected readonly expired = signal<MeetingRow[] | null>(null);

  protected readonly categories = Object.keys(CATEGORY_LABEL) as MeetingCategory[];
  protected readonly categoryLabel = CATEGORY_LABEL;
  protected readonly statuses = Object.keys(STATUS_LABEL) as MeetingStatus[];
  protected readonly statusLabel = STATUS_LABEL;
  protected readonly minutesStatuses = Object.keys(MINUTES_LABEL) as MinutesStatus[];
  protected readonly minutesLabel = MINUTES_LABEL;

  /** Those with Meeting READ see every meeting; the others the ones they take part in. */
  protected readonly seesAll = computed(() => this.session.can('Meeting', 'READ'));
  protected readonly canPurge = computed(() => this.session.can('Meeting', 'DELETE'));
  protected readonly archives = computed(() => this.mode() === 'archives');

  protected f = {
    scope: 'mine',
    q: '',
    typeId: '',
    category: '',
    status: '',
    departmentId: '',
    projectId: '',
    tagId: '',
    minutesStatus: '',
    academicYearId: '',
    from: '',
    to: '',
  };
  /** Archive: how the year is grouped. */
  protected groupBy: 'type' | 'department' | 'project' = 'type';

  protected readonly groups = computed(() => {
    const rows = this.rows() ?? [];
    const by = new Map<string, MeetingRow[]>();
    for (const r of rows) {
      const key =
        this.groupBy === 'type'
          ? `${r.typeCode} · ${r.typeLabel}`
          : this.groupBy === 'department'
            ? (r.departmentName ?? 'Sans département')
            : (r.projectName ?? 'Sans projet');
      by.set(key, [...(by.get(key) ?? []), r]);
    }
    return [...by.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([label, meetings]) => ({ label, meetings }));
  });

  constructor() {
    this.api.get<MeetingType[]>('/reunions/types').subscribe((t) => this.types.set(t));
    this.api.get<StructuralProject[]>('/reunions/projects').subscribe((p) => this.projects.set(p));
    this.api.get<Department[]>('/reunions/departments').subscribe((d) => this.departments.set(d));
    this.api.get<RaaTag[]>('/reunions/tags').subscribe((t) => this.tags.set(t));
    effect(() => {
      if (this.seesAll()) {
        this.f.scope = 'all';
      }
      if (this.archives()) {
        this.api.get<Year[]>('/reunions/academic-years').subscribe((y) => {
          this.years.set(y);
          this.f.academicYearId = y.find((x) => x.startDate <= today() && today() <= x.endDate)?.id ?? y[0]?.id ?? '';
          this.load();
        });
      } else {
        this.load();
      }
    });
  }

  protected load(): void {
    this.rows.set(null);
    this.api.get<MeetingRow[]>('/reunions/meetings', query(this.f)).subscribe({
      next: (r) => this.rows.set(r),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected reset(): void {
    const scope = this.f.scope;
    const year = this.f.academicYearId;
    this.f = { scope, q: '', typeId: '', category: '', status: '', departmentId: '', projectId: '', tagId: '', minutesStatus: '', academicYearId: this.archives() ? year : '', from: '', to: '' };
    this.load();
  }

  protected export(kind: 'meetings' | 'raa'): void {
    this.api.getBlob(`/reunions/exports/${kind}.csv`, query(this.f)).subscribe({
      next: (b) => saveBlob(b, kind === 'raa' ? 'raa.csv' : 'reunions.csv'),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected showExpired(): void {
    this.api.get<{ count: number; meetings: MeetingRow[] }>('/reunions/retention').subscribe({
      next: (r) => this.expired.set(r.meetings),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected async purge(): Promise<void> {
    const n = this.expired()?.length ?? 0;
    const ok = await this.confirm.ask({
      title: 'Appliquer la durée de conservation',
      message: `${n} réunion(s) ont dépassé la durée de conservation de leur type : elles et tout ce qui s'y rattache seront archivés (retirés des listes).`,
      confirmLabel: 'Archiver',
      danger: true,
    });
    if (ok) {
      this.api.post<{ count: number }>('/reunions/retention/apply', {}).subscribe({
        next: (r) => {
          this.notice.set(`${r.count} réunion(s) archivée(s).`);
          this.expired.set(null);
          this.load();
        },
        error: (e) => this.error.set(errorMessage(e)),
      });
    }
  }
}

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
