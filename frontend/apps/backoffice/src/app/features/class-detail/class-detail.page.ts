import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  ApiService,
  ENROLLMENT_STATUS,
  LocalizedText,
  SESSION_TYPE,
  SchoolClass,
  SessionService,
  errorMessage,
  activeOnly,
} from '@edu/core';
import { RecordViewsComponent, RecordCard, ComboboxComponent, ConfirmService, FilterBarComponent, FilterField, FilterValues, IconComponent, ModalComponent, applyFilters, toneOf, RowAction, RowActionsComponent, EmptyStateComponent, toastSignal } from '@edu/ui';
import { downloadCsv } from '../../shared/download-csv';
import { downloadXlsx } from '../../shared/download-xlsx';
import { ArchiveService } from '../../shared/archive.service';
import { AssignmentBoardComponent, BoardTeacher } from './assignment-board.component';
import { Assignment, Plan } from './assignment-board.model';
import { CurrentYearService } from '../../core/current-year.service';
import { RecordActions } from '../../shared/record-actions.service';

interface Level {
  id: string;
  code: string;
  name: LocalizedText;
  yearOfStudy: number;
  programId: string;
  specializationId: string | null;
}

interface Named {
  id: string;
  code: string;
  name: LocalizedText | string;
  diplomaTitle?: string | null;
}

type Teacher = BoardTeacher;

interface EnrollmentRow {
  id: string;
  studentId: string;
  matricule: string;
  studentName: string;
  idNumber: string | null;
  schoolClassId: string | null;
  groupCode: string | null;
  status: string;
}

type Tab = 'students' | 'teachers' | 'groups';

/**
 * One class: its place (diplôme, filière, spécialité, niveau, année), its editable details (name, code, capacity,
 * default room, head teacher, external id, active), and its students, teachers and groups.
 */
@Component({
  selector: 'edu-class-detail-page',
  imports: [
    EmptyStateComponent,
    RowActionsComponent,
    RecordViewsComponent,
    AssignmentBoardComponent,
    ComboboxComponent,
    DatePipe,
    FilterBarComponent,
    FormsModule,
    IconComponent,
    ModalComponent,
    RouterLink,
  ],
  templateUrl: './class-detail.page.html',
})
export class ClassDetailPage implements OnInit {
  /** From the route (/classes/:id). */
  readonly id = input.required<string>();

  protected readonly session = inject(SessionService);
  protected readonly archive = inject(ArchiveService);
  private readonly api = inject(ApiService);
  protected readonly act = inject(RecordActions);
  private readonly router = inject(Router);

  protected readonly sessionTypes = SESSION_TYPE;
  protected readonly enrollmentStatus = ENROLLMENT_STATUS;
  protected readonly tone = toneOf;

  protected readonly schoolClass = signal<SchoolClass | null>(null);
  private readonly levels = signal<Level[]>([]);
  private readonly programs = signal<Named[]>([]);
  private readonly specializations = signal<Named[]>([]);
  private readonly years = inject(CurrentYearService).years;
  protected readonly rooms = signal<Named[]>([]);
  protected readonly teachers = signal<Teacher[]>([]);
  private readonly enrollments = signal<EnrollmentRow[]>([]);
  protected readonly assignments = signal<Assignment[]>([]);
  protected readonly tab = signal<Tab>('students');
  protected readonly plans = signal<Plan[]>([]);
  /** The semesters of the class's year. */
  protected readonly classPeriods = computed(
    () => this.years().find((y) => y.id === this.schoolClass()?.academicYearId)?.periods ?? [],
  );

  // ---- Enseignants: assignments by semester ----
  protected readonly teacherSearch = signal('');
  protected readonly subjectSearch = signal('');
  /** Semesters folded in the Enseignants table. */
  protected readonly folded = signal<ReadonlySet<number>>(new Set());
  /** The assignments matching the two searches, by semester, with the semester's dates. */
  protected readonly semesterGroups = computed(() => {
    const plain = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const teacher = plain(this.teacherSearch().trim());
    const subject = plain(this.subjectSearch().trim());
    const periods = this.classPeriods();
    const groups = new Map<number, Assignment[]>();
    this.assignments()
      .filter((a) => !teacher || plain(a.teacherName ?? '').includes(teacher))
      .filter((a) => !subject || plain(`${a.subjectName.fr ?? ''} ${a.subjectCode}`).includes(subject))
      .forEach((a) => groups.set(a.semesterNumber ?? 0, [...(groups.get(a.semesterNumber ?? 0) ?? []), a]));
    return [...groups.entries()]
      .sort(([x], [y]) => x - y)
      .map(([semester, rows]) => ({
        semester,
        period: periods[semester - 1] ?? null,
        rows: rows.sort((x, y) => (x.subjectName.fr ?? '').localeCompare(y.subjectName.fr ?? '')),
      }));
  });
  /** "Affectation enseignants" (the board) and the line it opens on, if any. */
  protected readonly boardOpen = signal(false);
  protected readonly boardStart = signal<Assignment | null>(null);
  protected readonly groupCodes = computed(() =>
    this.groups()
      .map((g) => g.code)
      .filter(Boolean),
  );
  protected readonly error = toastSignal('error');
  protected readonly notice = toastSignal('success');

  protected form = {
    code: '',
    name: '',
    capacity: null as number | null,
    defaultRoomId: '',
    headTeacherId: '',
    externalId: '',
    active: true,
  };

  /** Diplôme, filière, spécialité, niveau and année of the class. */
  protected readonly facts = computed(() => {
    const c = this.schoolClass();
    const level = this.levels().find((l) => l.id === c?.studyLevelId);
    const program = this.programs().find((p) => p.id === level?.programId);
    const specialization = this.specializations().find((s) => s.id === level?.specializationId);
    return [
      { key: 'diploma', label: 'Diplôme', value: program?.diplomaTitle ?? '—' },
      { key: 'program', label: 'Filière', value: program ? nameOf(program) : '—' },
      { key: 'speciality', label: 'Spécialité', value: specialization ? nameOf(specialization) : '—' },
      { key: 'level', label: 'Niveau', value: level ? `${level.code} · ${nameOf(level)}` : '—' },
      { key: 'year', label: 'Année', value: this.years().find((y) => y.id === c?.academicYearId)?.code ?? '—' },
    ];
  });

  /** The students in this class this year (not those who left it). */
  protected readonly students = computed(() =>
    this.enrollments().filter(
      (e) => e.schoolClassId === this.id() && e.status !== 'CANCELLED' && e.status !== 'TRANSFERRED_OUT',
    ),
  );
  protected readonly studentFields = computed<FilterField[]>(() => [
    { key: 'studentName', label: 'Étudiant' },
    { key: 'matricule', label: 'Matricule' },
    { key: 'idNumber', label: 'N° pièce ident.' },
    {
      key: 'groupCode',
      label: 'Groupe',
      type: 'select',
      options: this.groups().filter((g) => g.code).map((g) => ({ value: g.code, label: g.code })),
    },
  ]);
  protected readonly studentFilters = signal<FilterValues>({});
  protected readonly shownStudents = computed(() =>
    applyFilters(this.students(), this.studentFields(), this.studentFilters()),
  );
  protected readonly studentCard = (s: ReturnType<typeof this.shownStudents>[number]): RecordCard => ({
    title: s.studentName,
    subtitle: s.matricule,
    group: s.groupCode || 'Sans groupe',
    link: ['/apprenants', s.studentId],
    facts: [
      ['N° pièce ident.', s.idNumber],
      ['Statut', this.enrollmentStatus[s.status] ?? s.status],
    ],
  });

  /** The groups of the class and how many students each has. */
  protected readonly groups = computed(() => {
    const counts = new Map<string, number>();
    this.students().forEach((s) => counts.set(s.groupCode ?? '', (counts.get(s.groupCode ?? '') ?? 0) + 1));
    return [...counts.entries()]
      .map(([code, count]) => ({ code, count }))
      .sort((a, b) => (a.code || '~').localeCompare(b.code || '~'));
  });

  // ---- Groups (practical work, its exams) and the export of the list ----
  private readonly confirm = inject(ConfirmService);
  protected readonly canGroup = this.session.can('ClassAssignment', 'CREATE');
  protected readonly busy = signal(false);
  /** The groups offered for a student: « Groupe 1 » and « Groupe 2 », and any other already used. */
  protected readonly groupChoices = computed(() =>
    [...new Set(['Groupe 1', 'Groupe 2', ...this.groupCodes()])].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true })),
  );
  protected readonly exportOpen = signal(false);
  protected exportGroup = '*';
  protected exportFormat: 'xlsx' | 'csv' = 'xlsx';

  protected setGroup(s: EnrollmentRow, group: string): void {
    if ((s.groupCode ?? '') !== group) {
      this.saveGroups({ [s.id]: group }, group ? `${s.studentName} est dans ${group}.` : `${s.studentName} n’a plus de groupe.`);
    }
  }

  /** Puts the students in two groups by name: the first half in « Groupe 1 », the rest in « Groupe 2 ». */
  protected async splitInTwo(): Promise<void> {
    const list = [...this.students()].sort((a, b) => a.studentName.localeCompare(b.studentName, 'fr'));
    const half = Math.ceil(list.length / 2);
    const ok = await this.confirm.ask({
      title: 'Répartir en 2 groupes',
      message: `Les ${list.length} étudiants, par ordre alphabétique : les ${half} premiers dans « Groupe 1 », les ${list.length - half} autres dans « Groupe 2 ». Les groupes actuels sont remplacés ; vous pourrez changer un étudiant de groupe ensuite.`,
      confirmLabel: 'Répartir',
    });
    if (ok) {
      const groups = Object.fromEntries(list.map((s, i) => [s.id, i < half ? 'Groupe 1' : 'Groupe 2']));
      this.saveGroups(groups, `Classe répartie : ${half} en Groupe 1, ${list.length - half} en Groupe 2.`);
    }
  }

  protected startExport(group: string): void {
    this.exportGroup = group || '-';
    this.exportOpen.set(true);
  }

  /** The list of the class, or of one group, or every group in its own tab, as Excel or CSV. */
  protected exportList(classCode: string): void {
    const header = ['N°', 'Étudiant', 'Matricule', 'N° pièce d’identité', 'Groupe'];
    const sorted = [...this.students()].sort((a, b) => a.studentName.localeCompare(b.studentName, 'fr'));
    const rowsOf = (list: EnrollmentRow[]) =>
      list.map((s, i) => [i + 1, s.studentName, s.matricule, s.idNumber ?? '', s.groupCode ?? '']);
    const pick = this.exportGroup;
    const slug = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9-]+/g, '-');
    if (pick === '**') {
      downloadXlsx(`${classCode}-groupes.xlsx`,
        this.groups().map((g) => ({ name: g.code || 'Sans groupe', header, rows: rowsOf(sorted.filter((s) => (s.groupCode ?? '') === g.code)) })));
    } else {
      const list = pick === '*' ? sorted : sorted.filter((s) => (s.groupCode || '-') === pick);
      const label = pick === '*' ? '' : pick === '-' ? '-sans-groupe' : '-' + slug(pick);
      const name = `${classCode}${label}`;
      if (this.exportFormat === 'csv') {
        const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
        downloadCsv(`${name}.csv`, [header, ...rowsOf(list)].map((r) => r.map(cell).join(';')).join('\r\n'));
      } else {
        downloadXlsx(`${name}.xlsx`, [{ name: pick === '*' ? classCode : pick === '-' ? 'Sans groupe' : pick, header, rows: rowsOf(list) }]);
      }
    }
    this.exportOpen.set(false);
  }

  private saveGroups(groups: Record<string, string>, done: string): void {
    const c = this.schoolClass();
    if (!c) {
      return;
    }
    this.busy.set(true);
    this.api.put(`/scolarite/school-classes/${c.id}/groups`, { groups }).subscribe({
      next: () => {
        this.busy.set(false);
        this.notice.set(done);
        this.load<EnrollmentRow[]>('/scolarite/enrollments', this.enrollments, { academicYearId: c.academicYearId });
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(errorMessage(e));
      },
    });
  }

  ngOnInit(): void {
    this.api.get<SchoolClass>(`/parametrage/school-classes/${this.id()}`).subscribe({
      next: (c) => {
        this.schoolClass.set(c);
        this.resetForm(c);
        if (this.session.can('Enrollment', 'READ')) {
          this.load<EnrollmentRow[]>('/scolarite/enrollments', this.enrollments, { academicYearId: c.academicYearId });
        }
        // The class follows the study plans of its own year.
        if (this.session.can('StudyPlan', 'READ')) {
          this.load<Plan[]>('/pedagogie/study-plans', this.plans, { academicYearId: c.academicYearId });
        }
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.load<Level[]>('/parametrage/study-levels', this.levels);
    this.load<Named[]>('/parametrage/programs', this.programs);
    this.load<Named[]>('/parametrage/specializations', this.specializations);
    this.load<Named[]>('/parametrage/rooms', { set: (list) => this.rooms.set(activeOnly(list)) });
    if (this.session.can('Teacher', 'READ')) {
      this.load<Teacher[]>('/pedagogie/teachers', this.teachers);
    }
    this.loadAssignments();
  }

  protected toggleSemester(semester: number): void {
    this.folded.update((set) => {
      const next = new Set(set);
      if (!next.delete(semester)) {
        next.add(semester);
      }
      return next;
    });
  }

  protected newAssignment(): void {
    this.boardStart.set(null);
    this.boardOpen.set(true);
  }

  protected changeTeacher(a: Assignment): void {
    this.boardStart.set(a);
    this.boardOpen.set(true);
  }

  protected loadAssignments(): void {
    if (this.session.can('TeachingAssignment', 'READ')) {
      this.load<Assignment[]>('/pedagogie/assignments', this.assignments, { schoolClassId: this.id() });
    }
  }

  protected teacherName(t: Teacher): string {
    return `${(t.person.lastName ?? '').toUpperCase()} ${t.person.firstName ?? ''}`.trim();
  }

  protected roomLabel(r: Named): string {
    const name = nameOf(r);
    return name && name !== r.code ? `${r.code} · ${name}` : r.code;
  }

  protected initials(name: string): string {
    const words = name.split(/\s+/).filter(Boolean);
    return ((words[words.length - 1]?.[0] ?? '') + (words.length > 1 ? words[0][0] : '')).toUpperCase();
  }

  protected save(): void {
    const f = this.form;
    const body = {
      code: f.code.trim(),
      name: f.name.trim() || null,
      capacity: f.capacity,
      siteId: this.schoolClass()?.siteId ?? null,
      defaultRoomId: f.defaultRoomId || null,
      headTeacherId: f.headTeacherId || null,
      externalId: f.externalId.trim() || null,
      active: f.active,
    };
    this.api.put<SchoolClass>(`/parametrage/school-classes/${this.id()}`, body).subscribe({
      next: (c) => {
        this.schoolClass.set(c);
        this.resetForm(c);
        this.error.set(null);
        this.notice.set('Classe enregistrée.');
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected async remove(): Promise<void> {
    const c = this.schoolClass();
    if (!c) {
      return;
    }
    const result = await this.archive.remove('SchoolClass', c.id, `la classe « ${c.code} »`);
    if (result === null) {
      void this.router.navigate(['/classes']);
    } else if (result !== 'cancelled') {
      this.error.set(result);
    }
  }

  private resetForm(c: SchoolClass): void {
    this.form = {
      code: c.code,
      name: c.name ?? '',
      capacity: c.capacity,
      defaultRoomId: c.defaultRoomId ?? '',
      headTeacherId: c.headTeacherId ?? '',
      externalId: c.externalId ?? '',
      active: c.active ?? true,
    };
  }

  private load<T>(path: string, target: { set(value: T): void }, params?: Record<string, string>): void {
    this.api.get<T>(path, params).subscribe({
      next: (value) => target.set(value),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected studentActions(s: ReturnType<typeof this.shownStudents>[number]): (RowAction | null)[] {
    const ref = { type: 'Enrollment', id: s.id, what: `l’inscription de ${s.studentName}` };
    return [
      { kind: 'view', label: 'Ouvrir la fiche', link: ['/apprenants', s.studentId] },
      this.act.state(ref, 'deactivate', 'CANCEL', () => this.ngOnInit(), {
        label: "Annuler l'inscription",
        confirm: `Annuler ${ref.what} ? L'étudiant quitte la classe dès aujourd'hui.`,
      }),
    ];
  }

  protected assignmentActions(a: Assignment): (RowAction | null)[] {
    const what = `l'affectation « ${a.subjectName.fr ?? a.subjectCode} » de ${a.teacherName ?? 'cette classe'}`;
    const ref = { type: 'TeachingAssignment', id: a.id, what };
    return [
      this.session.can('TeachingAssignment', 'WRITE')
        ? { kind: 'edit', label: "Changer l'enseignant", run: () => this.changeTeacher(a) }
        : null,
      this.act.remove(ref, () => this.loadAssignments()),
    ];
  }
}

const nameOf = (o: { code: string; name: LocalizedText | string }): string =>
  typeof o.name === 'string' ? o.name : (o.name.fr ?? o.code);
