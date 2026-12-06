import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of } from 'rxjs';
import {
  ApiService,
  LocalizedText,
  PageResponse,
  STUDENT_STATUS,
  SchoolClass,
  SessionService,
  Student,
  StudentStatus,
  errorMessage,
} from '@edu/core';
import { ComboboxComponent, ConfirmService, ModalComponent, UI_SHADCN, UiBadgeTone, UiMenuItem, toastSignal } from '@edu/ui';
import { CurrentYearService } from '../../core/current-year.service';
import {
  StudentFormComponent,
  studentBody,
  studentDraft,
  studentDraftValid,
} from '../../shared/student-form.component';
import { downloadCsv, initialsOf, pageWindow, plural, shortDate, today } from '../../shared/ax-list';

/** GET /api/administration/student-access: a student's sign-in account and whether it is blocked. */
interface Access {
  studentId: string;
  userId: string;
  username: string;
  active: boolean;
  blockedReason: string | null;
  blockedAt: string | null;
}

interface ProgramOption {
  id: string;
  code: string;
  name: LocalizedText;
}

interface LevelOption extends ProgramOption {
  programId: string;
}

/** GET /api/finances/student-balances: what each student still owes (for the « solde » search). */
interface Balance {
  studentId: string;
  balance: number;
  overdue: number;
}

type SortKey =
  | 'num'
  | 'matricule'
  | 'name'
  | 'piece'
  | 'admission'
  | 'access'
  | 'status'
  | 'mobile'
  | 'birth'
  | 'gender'
  | 'nationality'
  | 'solde';

/** The search form: the list only follows it when it is sent. */
interface Search {
  q: string;
  programId: string;
  levelId: string;
  status: '' | StudentStatus;
  solde: '' | 'unpaid' | 'clear';
  classId: string;
  assigned: '' | 'true' | 'false';
  access: '' | Line['access'];
  gender: '' | 'MALE' | 'FEMALE';
  phone: string;
  email: string;
  nationality: string;
  bacYear: string;
  admissionFrom: string;
  admissionTo: string;
  birthFrom: string;
  birthTo: string;
}

/** The text and date criteria shown as tags, with how each one reads. */
const TAG_LABELS: Partial<Record<keyof Search, string>> = {
  phone: 'Tél.',
  email: 'E-mail',
  nationality: 'Nationalité',
  bacYear: 'Bac',
  admissionFrom: 'Admis depuis le',
  admissionTo: "Admis jusqu'au",
  birthFrom: 'Né(e) depuis le',
  birthTo: "Né(e) jusqu'au",
};

/** One line of the table: the columns the list always had. */
interface Line {
  student: Student;
  name: string;
  email: string;
  initials: string;
  piece: string;
  admission: string;
  access: 'Actif' | 'Bloqué' | 'Sans compte';
  accessTone: UiBadgeTone;
  status: string;
  tone: UiBadgeTone;
  balance: number | null;
  mobile: string;
  birth: string;
  gender: string;
  nationality: string;
}

const GENDER: Record<string, string> = { MALE: 'Homme', FEMALE: 'Femme' };

const TONE: Record<StudentStatus, UiBadgeTone> = {
  ACTIVE: 'success',
  SUSPENDED: 'warning',
  EXCLUDED: 'danger',
  GRADUATED: 'info',
  WITHDRAWN: 'muted',
};
const NO_LEVEL = '00000000-0000-0000-0000-000000000000';

/**
 * Étudiants, in the shadcn/ui look: a search form applied when sent, removable filter tags, bulk actions, a sortable
 * table with a ⋯ menu per row, pages. The students matching the search are read once (100 at a time, with their
 * balance for the « solde » choice); sort and pages then work in the browser.
 */
@Component({
  selector: 'edu-students-page',
  imports: [ComboboxComponent, FormsModule, ModalComponent, RouterLink, StudentFormComponent, ...UI_SHADCN],
  templateUrl: './students.page.html',
  styleUrl: './students.page.scss',
})
export class StudentsPage {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmService);
  protected readonly session = inject(SessionService);
  private readonly workingYear = inject(CurrentYearService);

  protected readonly statusLabel = STUDENT_STATUS;
  protected readonly statuses = Object.entries(STUDENT_STATUS) as [StudentStatus, string][];
  protected readonly years = this.workingYear.years;
  protected readonly plural = plural;
  /** Every column the table can show; the first seven are shown by default, the others from « Colonnes ». */
  protected readonly heads: { key: SortKey; label: string; fixed?: boolean }[] = [
    { key: 'num', label: 'N°' },
    { key: 'matricule', label: 'Matricule' },
    { key: 'name', label: 'Étudiant', fixed: true },
    { key: 'piece', label: 'Pièce' },
    { key: 'admission', label: 'Admission' },
    { key: 'access', label: 'Accès' },
    { key: 'status', label: 'Statut' },
    { key: 'mobile', label: 'Mobile' },
    { key: 'birth', label: 'Né(e) le' },
    { key: 'gender', label: 'Genre' },
    { key: 'nationality', label: 'Nationalité' },
    { key: 'solde', label: 'Solde' },
  ];
  protected readonly visibleKeys = signal<string[]>([
    'num',
    'matricule',
    'name',
    'piece',
    'admission',
    'access',
    'status',
  ]);
  protected readonly shownHeads = computed(() => this.heads.filter((h) => this.visibleKeys().includes(h.key)));
  /** The search form's extra fields, closed until « Filtres » is clicked. */
  protected readonly filtersOpen = signal(false);

  protected readonly all = signal<Student[] | null>(null);
  protected readonly access = signal<Map<string, Access>>(new Map());
  protected readonly balances = signal<Map<string, Balance>>(new Map());
  protected readonly programs = signal<ProgramOption[]>([]);
  protected readonly levels = signal<LevelOption[]>([]);
  /** The classes of the year chosen in the top bar, for the « classe » choice (narrowed by filière and niveau). */
  protected readonly classes = signal<SchoolClass[]>([]);
  protected readonly draftLevel = signal('');
  protected readonly classChoices = computed(() => {
    const level = this.draftLevel();
    const levels = new Set(this.levelChoices().map((l) => l.id));
    return this.classes().filter((c) => (level ? c.studyLevelId === level : levels.has(c.studyLevelId)));
  });
  private readonly className = computed(() => new Map(this.classes().map((c) => [c.id, c.name || c.code])));
  protected readonly error = toastSignal('error');
  protected readonly notice = toastSignal('success');
  protected readonly busy = signal(false);
  protected readonly loading = signal(false);

  /** The form being filled, and the search the list shows (the form once sent). */
  protected draft: Search = this.emptySearch();
  protected readonly applied = signal<Search>(this.emptySearch());
  protected readonly sort = signal<{ key: SortKey; dir: 1 | -1 }>({ key: 'name', dir: 1 });
  protected readonly page = signal(1);
  protected readonly pageSize = signal(25);
  protected readonly selected = signal<Record<string, Student>>({});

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

  protected readonly levelChoices = computed(() => this.levelsOf(this.draftProgram()));
  private readonly draftProgram = signal('');
  private readonly programName = computed(() => new Map(this.programs().map((p) => [p.id, p.name.fr || p.code])));
  private readonly levelById = computed(() => new Map(this.levels().map((l) => [l.id, l])));
  protected readonly yearCode = computed(() => this.workingYear.year()?.code ?? '');
  protected readonly filterCount = computed(() => {
    const a = this.applied();
    return (Object.keys(a) as (keyof Search)[]).filter((k) => k !== 'q' && a[k]).length;
  });

  /** Every student of the search, as table lines. */
  private readonly lines = computed<Line[]>(() =>
    (this.all() ?? []).map((s) => {
      const money = this.balances().get(s.id);
      const a = this.access().get(s.id);
      const p = s.person;
      return {
        student: s,
        name: this.name(s),
        email: p.email ?? '',
        initials: initialsOf(p.firstName, p.lastName),
        piece: p.nationalIdNumber || p.passportNumber || '—',
        admission: s.admissionDate ?? '',
        access: !a ? 'Sans compte' : a.active ? 'Actif' : 'Bloqué',
        accessTone: !a ? 'muted' : a.active ? 'success' : 'danger',
        status: STUDENT_STATUS[s.status],
        tone: TONE[s.status],
        balance: money ? Number(money.balance) : null,
        mobile: p.mobile ?? '',
        birth: p.birthDate ?? '',
        gender: p.gender ? (GENDER[p.gender] ?? '') : '',
        nationality: p.nationality ?? '',
      };
    }),
  );

  /** The lines of the search after the « solde » and « accès bloqué » choices (which the server cannot apply). */
  private readonly searched = computed(() => {
    const a = this.applied();
    return this.lines().filter(
      (l) =>
        (!a.access || l.access === a.access) &&
        (a.solde !== 'unpaid' || (l.balance ?? 0) > 0) &&
        (a.solde !== 'clear' || (l.balance ?? 0) <= 0),
    );
  });

  protected readonly searchedCount = computed(() => this.searched().length);

  protected readonly shown = computed(() => {
    const { key, dir } = this.sort();
    const value = (l: Line): string | number =>
      key === 'num'
        ? (l.student.recordNumber ?? 0)
        : key === 'matricule'
          ? l.student.matricule
          : key === 'piece'
            ? l.piece
            : key === 'admission'
              ? l.admission
              : key === 'access'
                ? l.access
                : key === 'status'
                  ? l.status
                  : key === 'mobile'
                    ? l.mobile
                    : key === 'birth'
                      ? l.birth
                      : key === 'gender'
                        ? l.gender
                        : key === 'nationality'
                          ? l.nationality
                          : key === 'solde'
                            ? (l.balance ?? 0)
                            : l.name;
    return [...this.searched()].sort((a, b) => {
      const x = value(a);
      const y = value(b);
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'fr')) * dir;
    });
  });

  protected readonly pageCount = computed(() => Math.max(1, Math.ceil(this.shown().length / this.pageSize())));
  protected readonly pages = computed(() => pageWindow(this.page(), this.pageCount()));
  protected readonly pageLines = computed(() => {
    const from = (Math.min(this.page(), this.pageCount()) - 1) * this.pageSize();
    return this.shown().slice(from, from + this.pageSize());
  });
  protected readonly rangeLabel = computed(() => {
    const n = this.shown().length;
    if (n === 0) {
      return 'Aucun étudiant';
    }
    const from = (Math.min(this.page(), this.pageCount()) - 1) * this.pageSize() + 1;
    return `${from}–${Math.min(n, from + this.pageSize() - 1)} sur ${n}`;
  });

  /** The search sent, as tags that remove one criterion each. */
  protected readonly tags = computed(() => {
    const a = this.applied();
    const tags: { key: keyof Search; label: string }[] = [];
    if (a.q.trim()) {
      tags.push({ key: 'q', label: `« ${a.q.trim()} »` });
    }
    if (a.programId) {
      tags.push({ key: 'programId', label: this.programName().get(a.programId) ?? 'Filière' });
    }
    if (a.levelId) {
      const l = this.levelById().get(a.levelId);
      tags.push({ key: 'levelId', label: `Niveau ${l ? l.name.fr || l.code : ''}` });
    }
    if (a.status) {
      tags.push({ key: 'status', label: STUDENT_STATUS[a.status] });
    }
    if (a.classId) {
      tags.push({ key: 'classId', label: `Classe ${this.className().get(a.classId) ?? ''}` });
    }
    if (a.assigned) {
      tags.push({ key: 'assigned', label: a.assigned === 'true' ? 'Affecté à une classe' : 'Sans classe' });
    }
    if (a.access) {
      tags.push({ key: 'access', label: `Accès : ${a.access}` });
    }
    if (a.gender) {
      tags.push({ key: 'gender', label: GENDER[a.gender] });
    }
    for (const [key, label] of Object.entries(TAG_LABELS) as [keyof Search, string][]) {
      const value = a[key];
      if (value) {
        const dated = key.endsWith('From') || key.endsWith('To');
        tags.push({ key, label: `${label} ${dated ? shortDate(value) : value}` });
      }
    }
    if (a.solde) {
      tags.push({ key: 'solde', label: a.solde === 'unpaid' ? 'Solde impayé' : 'Solde à jour' });
    }
    return tags;
  });

  protected readonly selection = computed(() => Object.values(this.selected()));
  protected readonly selBlock = computed(() => this.selection().filter((s) => this.access().get(s.id)?.active));
  protected readonly selUnblock = computed(() =>
    this.selection().filter((s) => this.access().get(s.id)?.active === false),
  );
  protected readonly allChecked = computed(() => {
    const lines = this.pageLines();
    return lines.length > 0 && lines.every((l) => this.selected()[l.student.id]);
  });

  constructor() {
    this.workingYear.load();
    this.api.get<ProgramOption[]>('/parametrage/programs').subscribe({ next: (p) => this.programs.set(p) });
    this.api.get<LevelOption[]>('/parametrage/study-levels').subscribe({ next: (l) => this.levels.set(l) });
    // Another year in the top bar: filière and niveau follow it.
    effect(() => {
      const year = this.workingYear.year();
      untracked(() => {
        this.loadClasses(year?.id);
        const a = this.applied();
        if (a.programId || a.levelId || a.classId || a.assigned) {
          this.reload();
        }
      });
    });
    this.reload();
  }

  private emptySearch(): Search {
    return {
      q: '',
      programId: '',
      levelId: '',
      status: '',
      solde: '',
      classId: '',
      assigned: '',
      access: '',
      gender: '',
      phone: '',
      email: '',
      nationality: '',
      bacYear: '',
      admissionFrom: '',
      admissionTo: '',
      birthFrom: '',
      birthTo: '',
    };
  }

  private loadClasses(academicYearId: string | undefined): void {
    if (!academicYearId) {
      this.classes.set([]);
      return;
    }
    this.api.get<SchoolClass[]>('/parametrage/school-classes', { academicYearId }).subscribe({
      next: (list) => this.classes.set(list),
      error: () => this.classes.set([]),
    });
  }

  private levelsOf(programId: string): LevelOption[] {
    return this.levels().filter((l) => !programId || l.programId === programId);
  }

  // ---- Search ----

  protected setDraftProgram(programId: string): void {
    this.draft.programId = programId;
    this.draft.levelId = '';
    this.draft.classId = '';
    this.draftProgram.set(programId);
    this.draftLevel.set('');
  }

  protected setDraftLevel(levelId: string): void {
    this.draft.levelId = levelId;
    this.draft.classId = '';
    this.draftLevel.set(levelId);
  }

  protected submit(event: Event): void {
    event.preventDefault();
    const d = this.draft;
    this.applied.set({
      ...d,
      q: d.q.trim(),
      phone: d.phone.trim(),
      email: d.email.trim(),
      nationality: d.nationality.trim(),
    });
    this.page.set(1);
    this.selected.set({});
    this.reload();
  }

  protected resetSearch(): void {
    this.draft = this.emptySearch();
    this.draftProgram.set('');
    this.draftLevel.set('');
    this.applied.set(this.emptySearch());
    this.page.set(1);
    this.reload();
  }

  protected removeTag(key: keyof Search): void {
    const cleared = { ...this.applied(), [key]: '' };
    if (key === 'programId' || key === 'levelId') {
      cleared.levelId = key === 'programId' ? '' : cleared.levelId;
      cleared.classId = '';
    }
    this.applied.set(cleared);
    this.draft = { ...cleared };
    this.draftProgram.set(cleared.programId);
    this.draftLevel.set(cleared.levelId);
    this.page.set(1);
    this.reload();
  }

  /** The server's part of the search: text, status, and filière/niveau through the year's enrollments. */
  private params(): Record<string, string> {
    const a = this.applied();
    const p: Record<string, string> = {};
    if (a.q) {
      p['q'] = a.q;
    }
    if (a.status) {
      p['status'] = a.status;
    }
    // Criteria the list endpoint matches itself: text contains, a date is a range.
    const direct: [keyof Search, string][] = [
      ['phone', 'phone'],
      ['email', 'email'],
      ['nationality', 'nationality'],
      ['gender', 'gender'],
      ['bacYear', 'baccalaureateYear'],
      ['admissionFrom', 'admissionDateFrom'],
      ['admissionTo', 'admissionDateTo'],
      ['birthFrom', 'birthDateFrom'],
      ['birthTo', 'birthDateTo'],
    ];
    for (const [key, param] of direct) {
      if (a[key]) {
        p[param] = a[key];
      }
    }
    if (a.classId) {
      p['classId'] = a.classId;
    } else if (a.assigned) {
      p['assigned'] = a.assigned;
    }
    const levelIds = a.levelId ? [a.levelId] : a.programId ? this.levelsOf(a.programId).map((l) => l.id) : [];
    if (a.programId && levelIds.length === 0) {
      levelIds.push(NO_LEVEL);
    }
    if (levelIds.length > 0) {
      p['levelIds'] = levelIds.join(',');
    }
    if (levelIds.length > 0 || a.classId || a.assigned) {
      p['yearId'] = this.yearId();
    }
    return p;
  }

  /** Filière and niveau look at the enrollments of the year chosen in the top bar. */
  private yearId(): string {
    return this.workingYear.year()?.id || '';
  }

  protected reload(): void {
    this.loadAccess();
    this.loading.set(true);
    const params = this.params();
    const page = (n: number) =>
      this.api.get<PageResponse<Student>>('/scolarite/students', { ...params, page: n, size: 100 });
    page(0).subscribe({
      next: (first) => {
        const rest = Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, i) => page(i + 1));
        (rest.length ? forkJoin(rest) : of([])).subscribe({
          next: (more) => {
            this.all.set([...first.content, ...more.flatMap((r) => r.content)]);
            this.loading.set(false);
          },
          error: (e) => this.failed(e),
        });
      },
      error: (e) => this.failed(e),
    });
    this.loadYearData();
  }

  private failed(e: unknown): void {
    this.loading.set(false);
    this.all.set([]);
    this.error.set(errorMessage(e));
  }

  /** Every student's balance, in one call, for the « solde » choice of the search. */
  private loadYearData(): void {
    if (this.session.can('StudentFeePlan', 'READ')) {
      this.api.get<Balance[]>('/finances/student-balances').subscribe({
        next: (list) => this.balances.set(new Map(list.map((b) => [b.studentId, b]))),
        error: () => this.balances.set(new Map()),
      });
    }
  }

  private loadAccess(): void {
    this.api.get<Access[]>('/administration/student-access').subscribe({
      next: (list) => this.access.set(new Map(list.map((a) => [a.studentId, a]))),
      error: () => this.access.set(new Map()),
    });
  }

  // ---- Table ----

  protected sortBy(key: SortKey): void {
    const s = this.sort();
    this.sort.set({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : 1 });
  }

  protected ariaSort(key: SortKey): 'ascending' | 'descending' | 'none' {
    const s = this.sort();
    return s.key !== key ? 'none' : s.dir === 1 ? 'ascending' : 'descending';
  }

  protected arrow(key: SortKey): string {
    const s = this.sort();
    return s.key !== key ? '↕' : s.dir === 1 ? '↑' : '↓';
  }

  protected goTo(page: number): void {
    this.page.set(Math.min(Math.max(1, page), this.pageCount()));
  }

  protected setPageSize(size: string): void {
    this.pageSize.set(Number(size));
    this.page.set(1);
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
    const lines = this.pageLines();
    const all = this.allChecked();
    this.selected.update((sel) => {
      const next = { ...sel };
      lines.forEach((l) => (all ? delete next[l.student.id] : (next[l.student.id] = l.student)));
      return next;
    });
  }

  protected readonly date = shortDate;

  protected money(n: number): string {
    return `${n.toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} DT`;
  }

  /** The ⋯ menu of a row: the actions the person may take. */
  protected menu(l: Line): UiMenuItem[] {
    const s = l.student;
    const write = this.session.can('Student', 'WRITE');
    const a = this.access().get(s.id);
    const items: (UiMenuItem | null)[] = [
      { label: 'Voir le dossier', run: () => void this.router.navigate(['/apprenants', s.id]) },
      write ? { label: 'Modifier', run: () => this.startCreate(s) } : null,
      write ? { label: 'Envoyer les accès', run: () => void this.sendAccess([s]) } : null,
      write ? { label: 'Changer le statut', run: () => this.openStatus([s]) } : null,
      write && a?.active ? { label: 'Bloquer l’accès…', run: () => this.openBlock([s]) } : null,
      write && a && !a.active ? { label: 'Débloquer l’accès', run: () => void this.unblock([s]) } : null,
      this.session.can('Student', 'DELETE')
        ? { label: 'Supprimer…', run: () => void this.remove([s]), danger: true, separated: true }
        : null,
    ];
    return items.filter((i): i is UiMenuItem => !!i);
  }

  protected name(s: Student): string {
    return `${s.person.firstName ?? ''} ${(s.person.lastName ?? '').toUpperCase()}`.trim();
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
      message: one
        ? 'L’étudiant pourra de nouveau se connecter à son espace.'
        : 'Ces étudiants pourront de nouveau se connecter.',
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
      title: one
        ? `Envoyer les accès de ${this.name(students[0])}`
        : `Envoyer les accès de ${students.length} étudiants`,
      message:
        'Chaque étudiant reçoit par email son identifiant et un mot de passe provisoire. Il choisira un nouveau mot de passe à la connexion ; l’ancien ne fonctionnera plus. Un étudiant sans compte en reçoit un, avec son matricule comme identifiant.',
      confirmLabel: 'Envoyer les accès',
    });
    if (!ok) {
      return;
    }
    this.busy.set(true);
    this.api
      .post<{
        sent: number;
        created: number;
        withoutAccount: string[];
        withoutEmail: string[];
        blocked: string[];
        taken: string[];
        failed: string[];
      }>('/administration/student-access/send', { studentIds: students.map((s) => s.id) })
      .subscribe({
        next: (r) => {
          this.busy.set(false);
          this.selected.set({});
          const parts = [`${plural(r.sent, 'email')} envoyé${r.sent > 1 ? 's' : ''}.`];
          if (r.created > 0) {
            parts.push(`${plural(r.created, 'compte')} créé${r.created > 1 ? 's' : ''}.`);
          }
          const skipped: [string[], string][] = [
            [r.withoutAccount, 'introuvable'],
            [r.withoutEmail, 'sans adresse email'],
            [r.blocked, 'à l’accès bloqué'],
            [r.taken, 'dont l’email ou le matricule est déjà utilisé par un autre compte'],
            [r.failed, 'en échec (réessayez)'],
          ];
          for (const [ids, why] of skipped) {
            if (ids.length > 0) {
              parts.push(`${plural(ids.length, 'étudiant')} ${why}.`);
            }
          }
          (r.sent === 0 ? this.error : this.notice).set(parts.join(' '));
          if (r.created > 0) {
            this.loadAccess();
          }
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
        this.error.set(
          `${results.length - done} étudiant(s) ont un historique et n’ont pas été supprimés : changez leur statut.`,
        );
      }
      this.reload();
    });
  }

  protected exportSelection(): void {
    this.csv(this.selection(), `etudiants-selection-${today()}.csv`);
  }

  /** The students of the search, as shown (every page). */
  protected exportAll(): void {
    this.csv(
      this.shown().map((l) => l.student),
      `etudiants-${today()}.csv`,
    );
  }

  private csv(rows: Student[], file: string): void {
    downloadCsv(
      file,
      [
        'N°',
        'Matricule',
        'Nom',
        'Prénom',
        'Email',
        'Mobile',
        'CIN',
        'Passeport',
        'Né(e) le',
        'Admission',
        'Statut',
        'Accès',
        'Motif du blocage',
      ],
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
