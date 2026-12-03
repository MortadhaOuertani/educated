import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of } from 'rxjs';
import {
  ApiService,
  PageResponse,
  STUDENT_STATUS,
  SessionService,
  Student,
  StudentStatus,
  errorMessage,
} from '@edu/core';
import { ConfirmService, ModalComponent } from '@edu/ui';
import {
  StudentFormComponent,
  studentBody,
  studentDraft,
  studentDraftValid,
} from '../../shared/student-form.component';
import { AX_ICON, avatarOf, downloadCsv, initialsOf, pageWindow, plural, shortDate, today } from '../../shared/ax-list';

/** GET /api/administration/student-access: a student's sign-in account and whether it is blocked. */
interface Access {
  studentId: string;
  userId: string;
  username: string;
  active: boolean;
  blockedReason: string | null;
  blockedAt: string | null;
}

type Filter = 'all' | StudentStatus | 'BLOCKED';

interface Head {
  key: string;
  label: string;
  sort: string | null;
}

const HEADS: Head[] = [
  { key: 'num', label: 'N°', sort: 'recordNumber' },
  { key: 'mat', label: 'Matricule', sort: 'matricule' },
  { key: 'name', label: 'Étudiant', sort: 'lastName' },
  { key: 'id', label: 'Pièce', sort: 'idNumber' },
  { key: 'admission', label: 'Admission', sort: 'admissionDate' },
  { key: 'access', label: 'Accès', sort: null },
  { key: 'status', label: 'Statut', sort: 'status' },
];

const STATUS_PILL: Record<StudentStatus, string> = {
  ACTIVE: 'ax-pill-green',
  SUSPENDED: 'ax-pill-amber',
  EXCLUDED: 'ax-pill-red',
  GRADUATED: 'ax-pill-blue',
  WITHDRAWN: 'ax-pill-grey',
};

/**
 * Étudiants, in the « États de réalisation » design: the list is paged, sorted and searched on the server; counters
 * filter by status or by blocked access. One or many students are blocked (with a reason they see) or unblocked,
 * change status, are exported to CSV or deleted; a student is created or edited in a pop-up.
 */
@Component({
  selector: 'edu-students-page',
  imports: [FormsModule, ModalComponent, RouterLink, StudentFormComponent],
  templateUrl: './students.page.html',
})
export class StudentsPage {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  protected readonly session = inject(SessionService);

  protected readonly icon = AX_ICON;
  protected readonly heads = HEADS;
  protected readonly statusLabel = STUDENT_STATUS;
  protected readonly statusPill = STATUS_PILL;
  protected readonly statuses = Object.entries(STUDENT_STATUS) as [StudentStatus, string][];
  protected readonly initials = initialsOf;
  protected readonly avatar = avatarOf;
  protected readonly date = shortDate;
  protected readonly cols = '38px 56px 110px minmax(220px, 1.6fr) 110px 110px 120px 100px 150px';

  protected readonly rows = signal<Student[] | null>(null);
  protected readonly total = signal(0);
  protected readonly counts = signal<Record<string, number>>({});
  protected readonly access = signal<Map<string, Access>>(new Map());
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected readonly q = signal('');
  protected readonly filter = signal<Filter>('all');
  protected readonly sort = signal<{ key: string; dir: 1 | -1 }>({ key: 'lastName', dir: 1 });
  protected readonly page = signal(1);
  protected readonly pageSize = signal(25);
  protected readonly selected = signal<Record<string, Student>>({});
  protected readonly expanded = signal<string | null>(null);

  /** Pop-ups: block (reason), status, create or edit. */
  protected readonly blocking = signal<Student[] | null>(null);
  protected blockReason = '';
  protected readonly blockError = signal<string | null>(null);
  protected readonly statusOf = signal<Student[] | null>(null);
  protected newStatus: StudentStatus = 'ACTIVE';
  protected readonly creating = signal(false);
  protected editId: string | null = null;
  private edited: Student | null = null;
  protected newStudent = studentDraft();
  protected readonly draftValid = studentDraftValid;
  protected readonly createError = signal<string | null>(null);

  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  protected readonly blockedCount = computed(() => [...this.access().values()].filter((a) => !a.active).length);
  protected readonly kpis = computed(() => {
    const c = this.counts();
    return [
      { id: 'all' as Filter, label: 'Étudiants', value: c['all'] ?? 0, hint: 'Tous les dossiers', icon: AX_ICON.users, tone: 'blue' },
      { id: 'ACTIVE' as Filter, label: 'Actifs', value: c['ACTIVE'] ?? 0, hint: 'En cours d’études', icon: AX_ICON.check, tone: 'green' },
      { id: 'SUSPENDED' as Filter, label: 'Suspendus', value: c['SUSPENDED'] ?? 0, hint: 'Statut suspendu', icon: AX_ICON.clock, tone: 'amber' },
      { id: 'BLOCKED' as Filter, label: 'Accès bloqué', value: this.blockedCount(), hint: 'Ne peuvent plus se connecter', icon: AX_ICON.lock, tone: 'red' },
    ];
  });
  protected readonly chips = computed(() => {
    const c = this.counts();
    return [
      { id: 'all' as Filter, label: 'Tous', dot: '#8A93A6', count: c['all'] ?? 0 },
      ...this.statuses.map(([s, label]) => ({
        id: s as Filter,
        label,
        dot: { ACTIVE: '#1E8E5A', SUSPENDED: '#D99A1E', EXCLUDED: '#C8323C', GRADUATED: '#2C5AD6', WITHDRAWN: '#8A93A6' }[s],
        count: c[s] ?? 0,
      })),
      { id: 'BLOCKED' as Filter, label: 'Accès bloqué', dot: '#B4232F', count: this.blockedCount() },
    ];
  });

  protected readonly selection = computed(() => Object.values(this.selected()));
  protected readonly selBlock = computed(() => this.selection().filter((s) => this.access().get(s.id)?.active));
  protected readonly selUnblock = computed(() => this.selection().filter((s) => this.access().get(s.id)?.active === false));
  protected readonly allChecked = computed(() => {
    const rows = this.rows() ?? [];
    return rows.length > 0 && rows.every((r) => this.selected()[r.id]);
  });
  protected readonly anyFilter = computed(() => !!this.q() || this.filter() !== 'all');
  protected readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  protected readonly pages = computed(() => pageWindow(this.page(), this.pageCount()));
  protected readonly pageText = computed(() => {
    const t = this.total();
    if (t === 0) {
      return 'Aucun étudiant';
    }
    const from = (this.page() - 1) * this.pageSize() + 1;
    return `${from}–${Math.min(t, this.page() * this.pageSize())} sur ${t}`;
  });

  constructor() {
    this.reload();
  }

  private params(paged: boolean): Record<string, string> {
    const p: Record<string, string> = {};
    if (this.q().trim()) {
      p['q'] = this.q().trim();
    }
    const f = this.filter();
    if (f !== 'all' && f !== 'BLOCKED') {
      p['status'] = f;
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
    this.loadAccess();
    this.loadCounts();
    if (this.filter() === 'BLOCKED') {
      this.loadBlocked();
      return;
    }
    this.api.get<PageResponse<Student>>('/scolarite/students', this.params(true)).subscribe({
      next: (r) => {
        this.rows.set(r.content);
        this.total.set(r.totalElements);
        this.error.set(null);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadAccess(): void {
    this.api.get<Access[]>('/administration/student-access').subscribe({
      next: (list) => this.access.set(new Map(list.map((a) => [a.studentId, a]))),
      error: () => this.access.set(new Map()),
    });
  }

  /** How many students in each status (one small count request per status). */
  private loadCounts(): void {
    const keys = ['all', ...this.statuses.map(([s]) => s)];
    forkJoin(
      keys.map((k) =>
        this.api
          .get<PageResponse<Student>>('/scolarite/students', k === 'all' ? { page: 0, size: 1 } : { status: k, page: 0, size: 1 })
          .pipe(
            map((r) => r.totalElements),
            catchError(() => of(0)),
          ),
      ),
    ).subscribe((values) => this.counts.set(Object.fromEntries(keys.map((k, i) => [k, values[i]]))));
  }

  /** The blocked students: few, fetched one by one from the access list. */
  private loadBlocked(): void {
    const ids = [...this.access().values()].filter((a) => !a.active).map((a) => a.studentId);
    const wait = this.access().size === 0;
    if (wait) {
      this.api.get<Access[]>('/administration/student-access').subscribe((list) => {
        this.access.set(new Map(list.map((a) => [a.studentId, a])));
        this.fetchStudents(list.filter((a) => !a.active).map((a) => a.studentId));
      });
      return;
    }
    this.fetchStudents(ids);
  }

  private fetchStudents(ids: string[]): void {
    const q = this.q().trim().toLowerCase();
    const shown = ids.slice(0, 200);
    if (shown.length === 0) {
      this.rows.set([]);
      this.total.set(0);
      return;
    }
    forkJoin(shown.map((id) => this.api.get<Student>(`/scolarite/students/${id}`).pipe(catchError(() => of(null))))).subscribe(
      (list) => {
        const rows = list
          .filter((s): s is Student => !!s)
          .filter((s) => !q || `${s.matricule} ${s.person.lastName} ${s.person.firstName} ${s.person.email}`.toLowerCase().includes(q));
        this.rows.set(rows);
        this.total.set(rows.length);
      },
    );
  }

  protected search(value: string): void {
    this.q.set(value);
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.page.set(1);
      this.reload();
    }, 300);
  }

  protected pick(filter: Filter): void {
    this.filter.set(this.filter() === filter && filter !== 'all' ? 'all' : filter);
    this.page.set(1);
    this.reload();
  }

  protected clearFilters(): void {
    this.q.set('');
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

  protected toggle(s: Student): void {
    this.selected.update((sel) => {
      const next = { ...sel };
      if (next[s.id]) {
        delete next[s.id];
      } else {
        next[s.id] = s;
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

  protected name(s: Student): string {
    return `${(s.person.lastName ?? '').toUpperCase()} ${s.person.firstName ?? ''}`.trim();
  }

  protected idNumber(s: Student): string {
    return s.person.nationalIdNumber || s.person.passportNumber || '—';
  }

  // ---- Access ----

  protected openBlock(students: Student[]): void {
    this.blockReason = '';
    this.blockError.set(null);
    this.blocking.set(students);
  }

  protected block(): void {
    const students = this.blocking();
    if (!students) {
      return;
    }
    if (!this.blockReason.trim()) {
      this.blockError.set('Indiquez le motif : l’étudiant le verra en se connectant.');
      return;
    }
    this.blocking.set(null);
    this.accessCall('block', students, this.blockReason.trim());
  }

  protected async unblock(students: Student[]): Promise<void> {
    const one = students.length === 1;
    const ok = await this.confirm.ask({
      title: one ? `Débloquer ${this.name(students[0])}` : `Débloquer ${students.length} étudiants`,
      message: one ? 'L’étudiant pourra de nouveau se connecter à son espace.' : 'Ces étudiants pourront de nouveau se connecter.',
      confirmLabel: 'Débloquer',
    });
    if (ok) {
      this.accessCall('unblock', students, null);
    }
  }

  private accessCall(action: 'block' | 'unblock', students: Student[], reason: string | null): void {
    this.busy.set(true);
    this.api
      .post<{ changed: number; withoutAccount: string[] }>(`/administration/student-access/${action}`, {
        studentIds: students.map((s) => s.id),
        reason,
      })
      .subscribe({
        next: (r) => {
          this.busy.set(false);
          this.selected.set({});
          const verb = action === 'block' ? 'bloqué' : 'débloqué';
          let text = `${plural(r.changed, 'accès')} ${verb}${r.changed > 1 ? 's' : ''}.`;
          if (r.withoutAccount.length > 0) {
            text += ` ${plural(r.withoutAccount.length, 'étudiant')} sans compte de connexion, laissé${r.withoutAccount.length > 1 ? 's' : ''} tel${r.withoutAccount.length > 1 ? 's' : ''} quel${r.withoutAccount.length > 1 ? 's' : ''}.`;
          }
          this.notice.set(text);
          this.reload();
        },
        error: (e) => {
          this.busy.set(false);
          this.error.set(errorMessage(e));
        },
      });
  }

  // ---- Sign-in details ----

  /** Emails a new temporary password: the student chooses their own at the next sign-in. */
  protected async sendAccess(students: Student[]): Promise<void> {
    const one = students.length === 1;
    const ok = await this.confirm.ask({
      title: one ? `Envoyer les accès de ${this.name(students[0])}` : `Envoyer les accès de ${students.length} étudiants`,
      message:
        'Chaque étudiant reçoit par email son identifiant et un mot de passe provisoire. Il choisira un nouveau mot de passe à la connexion ; l’ancien ne fonctionnera plus.',
      confirmLabel: 'Envoyer les accès',
    });
    if (!ok) {
      return;
    }
    this.busy.set(true);
    this.api
      .post<{ sent: number; withoutAccount: string[]; withoutEmail: string[]; blocked: string[]; failed: string[] }>(
        '/administration/student-access/send',
        { studentIds: students.map((s) => s.id) },
      )
      .subscribe({
        next: (r) => {
          this.busy.set(false);
          this.selected.set({});
          const parts = [`${plural(r.sent, 'email')} envoyé${r.sent > 1 ? 's' : ''}.`];
          const skipped: [string[], string][] = [
            [r.withoutAccount, 'sans compte de connexion'],
            [r.withoutEmail, 'sans adresse email'],
            [r.blocked, 'à l’accès bloqué'],
            [r.failed, 'en échec (réessayez)'],
          ];
          for (const [ids, why] of skipped) {
            if (ids.length > 0) {
              parts.push(`${plural(ids.length, 'étudiant')} ${why}.`);
            }
          }
          (r.sent === 0 ? this.error : this.notice).set(parts.join(' '));
        },
        error: (e) => {
          this.busy.set(false);
          this.error.set(errorMessage(e));
        },
      });
  }

  // ---- Status ----

  protected openStatus(students: Student[]): void {
    this.newStatus = students.length === 1 ? students[0].status : 'ACTIVE';
    this.statusOf.set(students);
  }

  protected saveStatus(): void {
    const students = this.statusOf();
    if (!students) {
      return;
    }
    this.statusOf.set(null);
    this.busy.set(true);
    forkJoin(
      students.map((s) =>
        this.api.put(`/scolarite/students/${s.id}/status`, { status: this.newStatus }).pipe(
          map(() => true),
          catchError(() => of(false)),
        ),
      ),
    ).subscribe((results) => {
      this.busy.set(false);
      this.selected.set({});
      const done = results.filter(Boolean).length;
      this.notice.set(`Statut « ${this.statusLabel[this.newStatus]} » enregistré pour ${plural(done, 'étudiant')}.`);
      this.reload();
    });
  }

  // ---- Create, edit, delete, export ----

  protected startCreate(student?: Student): void {
    this.editId = student?.id ?? null;
    this.edited = student ?? null;
    this.newStudent = studentDraft(student);
    this.createError.set(null);
    this.creating.set(true);
  }

  protected create(): void {
    const body = studentBody(this.newStudent, this.edited ?? undefined);
    if (this.editId) {
      this.api.put<Student>(`/scolarite/students/${this.editId}`, body).subscribe({
        next: () => {
          this.creating.set(false);
          this.notice.set('Étudiant enregistré.');
          this.reload();
        },
        error: (e) => this.createError.set(errorMessage(e)),
      });
      return;
    }
    this.api.post<Student>('/scolarite/students', body).subscribe({
      next: (student) => void this.router.navigate(['/apprenants', student.id]),
      error: (e) => this.createError.set(errorMessage(e)),
    });
  }

  protected async remove(students: Student[]): Promise<void> {
    const one = students.length === 1;
    const ok = await this.confirm.ask({
      title: one ? `Supprimer ${this.name(students[0])}` : `Supprimer ${students.length} étudiants`,
      message:
        (one ? 'Le dossier disparaîtra de la liste.' : 'Ces dossiers disparaîtront de la liste.') +
        ' Un étudiant qui a des inscriptions, des demandes ou des sanctions ne peut pas être supprimé : changez plutôt son statut.',
      confirmLabel: 'Supprimer',
      danger: true,
    });
    if (!ok) {
      return;
    }
    this.busy.set(true);
    forkJoin(
      students.map((s) =>
        this.api.delete(`/archive/Student/${s.id}`).pipe(
          map(() => true),
          catchError(() => of(false)),
        ),
      ),
    ).subscribe((results) => {
      this.busy.set(false);
      this.selected.set({});
      const done = results.filter(Boolean).length;
      this.notice.set(`${plural(done, 'étudiant')} supprimé${done > 1 ? 's' : ''}.`);
      if (done < results.length) {
        this.error.set(`${results.length - done} étudiant(s) ont un historique et n’ont pas été supprimés : changez leur statut.`);
      }
      this.reload();
    });
  }

  protected exportSelection(): void {
    this.csv(this.selection(), `etudiants-selection-${today()}.csv`);
  }

  /** Every student matching the search and filter, fetched 100 at a time. */
  protected exportAll(): void {
    if (this.filter() === 'BLOCKED') {
      this.csv(this.rows() ?? [], `etudiants-bloques-${today()}.csv`);
      return;
    }
    this.busy.set(true);
    const all: Student[] = [];
    const next = (page: number) =>
      this.api.get<PageResponse<Student>>('/scolarite/students', { ...this.params(false), page, size: 100 }).subscribe({
        next: (r) => {
          all.push(...r.content);
          if (page + 1 < r.totalPages) {
            next(page + 1);
          } else {
            this.busy.set(false);
            this.csv(all, `etudiants-${today()}.csv`);
          }
        },
        error: (e) => {
          this.busy.set(false);
          this.error.set(errorMessage(e));
        },
      });
    next(0);
  }

  private csv(rows: Student[], file: string): void {
    downloadCsv(
      file,
      ['N°', 'Matricule', 'Nom', 'Prénom', 'Email', 'Mobile', 'CIN', 'Passeport', 'Né(e) le', 'Admission', 'Statut', 'Accès', 'Motif du blocage'],
      rows.map((s) => {
        const a = this.access().get(s.id);
        return [
          s.recordNumber ?? '',
          s.matricule,
          s.person.lastName,
          s.person.firstName,
          s.person.email,
          s.person.mobile,
          s.person.nationalIdNumber,
          s.person.passportNumber,
          s.person.birthDate,
          s.admissionDate,
          this.statusLabel[s.status],
          !a ? 'Sans compte' : a.active ? 'Actif' : 'Bloqué',
          a?.blockedReason ?? '',
        ];
      }),
    );
  }
}
