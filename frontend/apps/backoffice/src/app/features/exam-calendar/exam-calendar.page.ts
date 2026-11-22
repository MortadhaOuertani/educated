import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ASSESSMENT_TYPE, ApiService, SessionService, errorMessage, shortTime } from '@edu/core';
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

/**
 * Calendrier des examens: exam sessions, their exams with rooms and invigilators, and the publication that shows
 * them to students and teachers. The server refuses a room or an invigilator used twice at the same time.
 */
@Component({
  selector: 'edu-exam-calendar-page',
  imports: [DatePipe, FormsModule],
  templateUrl: './exam-calendar.page.html',
})
export class ExamCalendarPage {
  protected readonly session = inject(SessionService);
  private readonly api = inject(ApiService);
  protected readonly year = inject(CurrentYearService);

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

  constructor() {
    this.year.load();
    this.loadSessions();
    this.api.get<TeacherOption[]>('/pedagogie/teachers').subscribe({
      next: (list) => this.teachers.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.api.get<RoomOption[]>('/parametrage/rooms').subscribe({
      next: (list) => this.rooms.set(list),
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

  protected createSession(): void {
    this.api.post<ExamSession>('/examens/exam-sessions', this.newSession).subscribe({
      next: (created) => {
        this.newSession = { name: '', sessionType: 'MAIN', academicPeriodId: '', startDate: '', endDate: '' };
        this.done('Session créée : ajoutez ses examens.');
        this.loadSessions();
        this.open(created);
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
    const invigilators = [];
    if (e.headId) {
      invigilators.push({ teacherId: e.headId, roomId: e.roomId || null, role: 'HEAD_INVIGILATOR' });
    }
    if (e.secondId && e.secondId !== e.headId) {
      invigilators.push({ teacherId: e.secondId, roomId: e.roomId || null, role: 'INVIGILATOR' });
    }
    const body = {
      studyPlanSubjectId: e.studyPlanSubjectId,
      assessmentType: e.assessmentType,
      examDate: e.examDate,
      startTime: e.startTime,
      endTime: e.endTime,
      schoolClassIds: [e.classId],
      rooms: e.roomId ? [{ roomId: e.roomId, schoolClassId: e.classId }] : [],
      invigilators,
    };
    this.api.post(`/examens/exam-sessions/${examSession.id}/exams`, body).subscribe({
      next: () => {
        this.done('Examen ajouté au calendrier.');
        this.loadExams(examSession.id);
      },
      error: (err) => this.error.set(errorMessage(err)),
    });
  }

  protected publish(examSession: ExamSession): void {
    this.api.post<ExamSession>(`/examens/exam-sessions/${examSession.id}/publish`, {}).subscribe({
      next: (updated) => {
        this.done('Calendrier publié : apprenants et surveillants sont prévenus.');
        this.selected.set(updated);
        this.loadSessions();
        this.loadExams(updated.id);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private done(message: string): void {
    this.error.set(null);
    this.notice.set(message);
  }

  private loadSessions(): void {
    this.api.get<ExamSession[]>('/examens/exam-sessions').subscribe({
      next: (list) => this.sessions.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadExams(sessionId: string): void {
    this.api.get<Exam[]>(`/examens/exam-sessions/${sessionId}/exams`).subscribe({
      next: (list) => this.exams.set(list),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
