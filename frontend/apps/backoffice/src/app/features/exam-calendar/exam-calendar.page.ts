import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ASSESSMENT_TYPE, ApiService, SessionService, errorMessage, shortTime, activeOnly } from '@edu/core';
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
} from '@edu/ui';
import { CurrentYearService } from '../../core/current-year.service';
import {
  EXAM_SESSION_TYPE,
  Exam,
  ExamSession,
  RoomOption,
  SubjectOption,
  TeacherOption,
  sortExams,
  uniqueSubjects,
} from './exam-calendar.model';
import { RecordActions } from '../../shared/record-actions.service';
import { day, hour } from '../../shared/record-text';

/**
 * Examens: exam sessions, their exams with rooms and invigilators, and the publication that shows them to students and
 * teachers. The server refuses a room or an invigilator used twice at the same time.
 * Calendrier des examens (route data `calendar`) is the same page without the lists: one session.
 */
@Component({
  selector: 'edu-exam-calendar-page',
  imports: [
    EmptyStateComponent,
    RowActionsComponent,
    NgTemplateOutlet,
    RecordActionsDirective,
    RecordViewsComponent,
    ComboboxComponent,
    DatePipe,
    FormsModule,
    IconComponent,
    ModalComponent,
    FilterBarComponent,
  ],
  templateUrl: './exam-calendar.page.html',
})
export class ExamCalendarPage {
  protected readonly session = inject(SessionService);
  private readonly api = inject(ApiService);
  protected readonly act = inject(RecordActions);
  protected readonly year = inject(CurrentYearService);

  protected readonly calendar = inject(ActivatedRoute).snapshot.data['calendar'] === true;
  protected readonly title = this.calendar ? 'Calendrier des examens' : 'Examens';

  protected readonly sessionTypes = EXAM_SESSION_TYPE;
  protected readonly assessmentLabels = ASSESSMENT_TYPE;
  protected readonly time = shortTime;
  protected readonly sessions = signal<ExamSession[]>([]);
  protected readonly selected = signal<ExamSession | null>(null);
  protected readonly exams = signal<Exam[]>([]);
  protected readonly subjects = signal<SubjectOption[]>([]);
  protected readonly teachers = signal<TeacherOption[]>([]);
  protected readonly rooms = signal<RoomOption[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly sortedExams = computed(() => sortExams(this.exams()));
  protected readonly sessionFields = computed<FilterField[]>(() => [
    { key: 'name', label: 'Session' },
    { key: 'sessionType', label: 'Type', type: 'select', options: optionsOf(EXAM_SESSION_TYPE) },
    {
      key: 'academicPeriodId',
      label: 'Semestre',
      type: 'select',
      options: this.periods().map((p) => ({ value: p.id, label: p.code })),
    },
    { key: 'startDate', label: 'Début', type: 'date' },
    { key: 'endDate', label: 'Fin', type: 'date' },
    {
      key: 'published',
      label: 'État',
      type: 'select',
      options: [
        { value: 'true', label: 'Publié' },
        { value: 'false', label: 'En préparation' },
      ],
    },
  ]);
  protected readonly sessionFilters = signal<FilterValues>({});
  protected readonly shownSessions = computed(() =>
    applyFilters(this.sessions(), this.sessionFields(), this.sessionFilters()),
  );
  protected readonly sessionCard = (s: ReturnType<typeof this.shownSessions>[number]): RecordCard => ({
    title: s.name,
    subtitle: EXAM_SESSION_TYPE[s.sessionType] ?? s.sessionType,
    status: s.published ? { label: 'Publié', tone: 'success' } : { label: 'En préparation', tone: 'info' },
    facts: [
      ['Du', day(s.startDate)],
      ['Au', day(s.endDate)],
    ],
  });
  protected readonly examFields: FilterField[] = [
    { key: 'examDate', label: 'Date', type: 'date' },
    { key: 'subjectName', label: 'Épreuve' },
    { key: 'assessmentType', label: 'Type', type: 'select', options: optionsOf(ASSESSMENT_TYPE) },
    { key: 'classCodes', label: 'Classe' },
    { key: 'roomCodes', label: 'Salle' },
    { key: 'invigilators', label: 'Surveillant' },
  ];
  protected readonly examFilters = signal<FilterValues>({});
  protected readonly shownExams = computed(() =>
    applyFilters(this.sortedExams(), this.examFields, this.examFilters(), (exam, key) => {
      const value = exam[key as keyof Exam];
      return Array.isArray(value) ? value.join(', ') : value;
    }),
  );
  protected readonly examCard = (e: ReturnType<typeof this.shownExams>[number]): RecordCard => ({
    title: e.subjectName,
    subtitle: `${hour(e.startTime)} à ${hour(e.endTime)}`,
    group: e.classCodes.join(', ') || 'Sans classe',
    span: { start: e.examDate, end: e.examDate },
    facts: [
      ['Le', day(e.examDate)],
      ['Salles', e.roomCodes.join(', ')],
      ['Surveillants', e.invigilators.join(', ')],
    ],
  });
  protected readonly creatingSession = signal(false);
  protected readonly creatingExam = signal(false);
  protected readonly periods = computed(() => this.year.year()?.periods ?? []);

  protected newSession = { name: '', sessionType: 'MAIN', academicPeriodId: '', startDate: '', endDate: '' };
  protected newExam = {
    classId: '',
    studyPlanSubjectId: '',
    assessmentType: 'EXAM',
    examDate: '',
    startTime: '09:00',
    endTime: '10:30',
    roomId: '',
    headId: '',
    secondId: '',
  };

  protected editId: string | null = null;
  /** Classes, rooms and invigilators of the exam being edited beyond the ones the form shows: they stay. */
  private otherClasses: string[] = [];
  private otherRooms: string[] = [];
  private otherInvigilators: string[] = [];

  constructor() {
    this.year.load();
    this.loadSessions();
    this.api.get<TeacherOption[]>('/pedagogie/teachers').subscribe({
      next: (list) => this.teachers.set(activeOnly(list)),
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.api.get<RoomOption[]>('/parametrage/rooms').subscribe({
      next: (list) => this.rooms.set(activeOnly(list)),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected teacherLabel(t: TeacherOption): string {
    return `${(t.person.lastName ?? '').toUpperCase()} ${t.person.firstName ?? ''}`.trim();
  }

  protected open(examSession: ExamSession): void {
    this.selected.set(examSession);
    this.notice.set(null);
    this.loadExams(examSession.id);
  }

  protected openById(id: string): void {
    const found = this.sessions().find((s) => s.id === id);
    if (found) {
      this.open(found);
    }
  }

  protected openSession(s?: ExamSession): void {
    this.editId = s?.id ?? null;
    this.newSession = {
      name: s?.name ?? '',
      sessionType: s?.sessionType ?? 'MAIN',
      academicPeriodId: s?.academicPeriodId ?? '',
      startDate: s?.startDate ?? '',
      endDate: s?.endDate ?? '',
    };
    this.creatingSession.set(true);
  }

  protected createSession(): void {
    this.save<ExamSession>('/examens/exam-sessions', '/examens/exam-sessions', this.newSession, (saved) => {
      this.creatingSession.set(false);
      this.loadSessions();
      this.open(saved);
    });
  }

  protected openExam(e?: Exam): void {
    this.editId = e?.id ?? null;
    if (e) {
      this.selectExamClass(e.classIds[0] ?? '');
    }
    this.newExam = {
      classId: e?.classIds[0] ?? '',
      studyPlanSubjectId: e?.studyPlanSubjectId ?? '',
      assessmentType: e?.assessmentType ?? 'EXAM',
      examDate: e?.examDate ?? '',
      startTime: e ? shortTime(e.startTime) : '09:00',
      endTime: e ? shortTime(e.endTime) : '10:30',
      roomId: e?.roomIds[0] ?? '',
      headId: e?.invigilatorIds[0] ?? '',
      secondId: e?.invigilatorIds[1] ?? '',
    };
    this.otherClasses = e?.classIds.slice(1) ?? [];
    this.otherRooms = e?.roomIds.slice(1) ?? [];
    this.otherInvigilators = e?.invigilatorIds.slice(2) ?? [];
    this.creatingExam.set(true);
  }

  /** Creates, or saves the record being edited. */
  private save<T>(createPath: string, editPath: string, body: object, done: (saved: T) => void): void {
    const request = this.editId
      ? this.api.put<T>(`${editPath}/${this.editId}`, body)
      : this.api.post<T>(createPath, body);
    request.subscribe({
      next: (saved) => {
        this.done('Enregistré.');
        done(saved);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected selectExamClass(classId: string): void {
    this.newExam.classId = classId;
    this.newExam.studyPlanSubjectId = '';
    this.api.get<SubjectOption[]>('/pedagogie/assignments', { schoolClassId: classId }).subscribe({
      next: (list) => this.subjects.set(uniqueSubjects(list)),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected createExam(examSession: ExamSession): void {
    const e = this.newExam;
    const invigilators: { teacherId: string; roomId: string | null; role: string }[] = [];
    if (e.headId) {
      invigilators.push({ teacherId: e.headId, roomId: e.roomId || null, role: 'HEAD_INVIGILATOR' });
    }
    if (e.secondId && e.secondId !== e.headId) {
      invigilators.push({ teacherId: e.secondId, roomId: e.roomId || null, role: 'INVIGILATOR' });
    }
    this.otherInvigilators.forEach((teacherId) => invigilators.push({ teacherId, roomId: null, role: 'INVIGILATOR' }));
    const body = {
      studyPlanSubjectId: e.studyPlanSubjectId,
      assessmentType: e.assessmentType,
      examDate: e.examDate,
      startTime: e.startTime,
      endTime: e.endTime,
      schoolClassIds: [e.classId, ...this.otherClasses],
      rooms: [
        ...(e.roomId ? [{ roomId: e.roomId, schoolClassId: e.classId }] : []),
        ...this.otherRooms.map((roomId) => ({ roomId, schoolClassId: null })),
      ],
      invigilators,
    };
    this.save(`/examens/exam-sessions/${examSession.id}/exams`, '/examens/exams', body, () => {
      this.creatingExam.set(false);
      this.loadExams(examSession.id);
    });
  }

  private done(message: string): void {
    this.error.set(null);
    this.notice.set(message);
  }

  private loadSessions(): void {
    this.api.get<ExamSession[]>('/examens/exam-sessions').subscribe({
      next: (list) => {
        this.sessions.set(list);
        this.selected.update((open) => list.find((s) => s.id === open?.id) ?? open);
        if (this.calendar && !this.selected() && list.length > 0) {
          this.open(list[0]);
        }
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadExams(sessionId: string): void {
    this.api.get<Exam[]>(`/examens/exam-sessions/${sessionId}/exams`).subscribe({
      next: (list) => this.exams.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  protected sessionActions(s: ExamSession): (RowAction | null)[] {
    const ref = { type: 'ExamSession', id: s.id, what: `la session « ${s.name} »` };
    const done = () => this.loadSessions();
    const locked = s.published ? 'dépubliez-la d’abord' : null;
    return [
      { kind: 'view', label: 'Voir les examens', run: () => this.open(s) },
      this.act.edit(ref, () => this.openSession(s), locked),
      s.published
        ? this.act.state(ref, 'unpublish', 'UNPUBLISH', done, {
            confirm: `Dépublier ${ref.what} ? Apprenants et surveillants ne verront plus ce calendrier.`,
          })
        : this.act.call(ref, 'publish', () => this.api.post(`/examens/exam-sessions/${s.id}/publish`, {}), done, {
            confirm: `Publier ${ref.what} ? Apprenants et surveillants seront prévenus.`,
          }),
      this.act.remove(
        ref,
        () => {
          this.selected.set(null);
          done();
        },
        locked,
      ),
    ];
  }

  protected examActions(e: Exam, s: ExamSession): (RowAction | null)[] {
    const ref = { type: 'Exam', id: e.id, what: `l’examen de ${e.subjectName}` };
    const locked = s.published ? 'calendrier publié' : null;
    return [
      this.act.edit(ref, () => this.openExam(e), locked),
      this.act.remove(ref, () => this.loadExams(s.id), locked),
    ];
  }
}
