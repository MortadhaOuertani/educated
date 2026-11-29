import { of, Subject } from 'rxjs';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { UNITEK_CONFIG, SessionService, ApiService, LiveService } from '@edu/core';
import { App } from './app';
import { countByStatus } from './features/attendance/attendance.model';
import { AttendancePage } from './features/attendance/attendance.page';
import { gradeProblem } from './features/grades/grades.model';
import { sessionsAfter, sessionsOn, upcomingInvigilations } from './features/home/home.model';
import { HomePage } from './features/home/home.page';
import { statesById, toCalendarEvents } from './features/sessions/sessions.model';
import { isoDate } from '@edu/core';

function fakeSession(personType: string) {
  return {
    status: signal('ready'),
    error: signal(null),
    me: signal({ personType }),
    establishments: signal([]),
    selectedEstablishmentId: signal(null),
    displayName: computed(() => 'Demo Teacher'),
    otherPortals: computed(() => []),
    logout: vi.fn(),
  };
}

describe('teacher portal', () => {
  function render(personType: string): string {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: SessionService, useValue: fakeSession(personType) },
        { provide: ApiService, useValue: { get: (path: string) => of(path.endsWith('count') ? { count: 0 } : []) } },
        {
          provide: LiveService,
          useValue: {
            start: () => undefined,
            notifications: new Subject(),
            chatMessages: new Subject(),
            work: new Subject(),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    return fixture.nativeElement.textContent as string;
  }

  it('opens for teachers', () => {
    expect(render('TEACHER')).not.toContain('Espace réservé aux enseignants');
  });

  it('is closed to other accounts', () => {
    expect(render('STUDENT')).toContain('Espace réservé aux enseignants');
  });

  it('counts present, absent and late students', () => {
    const counts = countByStatus([
      {
        studentId: 'a',
        matricule: null,
        fullName: 'A',
        status: 'PRESENT',
        lateMinutes: null,
      },
      {
        studentId: 'b',
        matricule: null,
        fullName: 'B',
        status: 'ABSENT',
        lateMinutes: null,
      },
      {
        studentId: 'c',
        matricule: null,
        fullName: 'C',
        status: 'LATE',
        lateMinutes: 10,
      },
      {
        studentId: 'd',
        matricule: null,
        fullName: 'D',
        status: 'ABSENT',
        lateMinutes: null,
      },
    ]);
    expect(counts).toEqual({ PRESENT: 1, ABSENT: 2, LATE: 1 });
  });

  it('checks grades like the backend', () => {
    expect(gradeProblem(14, null, 20)).toBeNull();
    expect(gradeProblem(null, 'EXEMPTED', 20)).toBeNull();
    expect(gradeProblem(25, null, 20)).toContain('entre 0 et 20');
    expect(gradeProblem(12, 'FRAUD', 20)).toContain('pas les deux');
  });

  it('loads the call sheet of the session and shows who is absent', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: UNITEK_CONFIG,
          useValue: {
            issuer: 'x',
            clientId: 'x',
            apiUrl: '/api',
            portal: 'TEACHER',
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(AttendancePage);
    fixture.componentRef.setInput('id', 's1');
    fixture.detectChanges();
    const backend = TestBed.inject(HttpTestingController);
    backend.expectOne('/api/teacher/sessions/s1/attendance').flush({
      sessionId: 's1',
      date: '2026-11-16',
      startTime: '08:30:00',
      endTime: '10:00:00',
      subjectName: 'Architecture logicielle',
      status: 'DRAFT',
      editableUntil: null,
      editable: true,
      records: [
        {
          studentId: 'st1',
          matricule: 'DEMO-0001',
          fullName: 'STUDENT Demo',
          status: 'ABSENT',
          lateMinutes: null,
        },
      ],
    });
    fixture.detectChanges();
    await fixture.whenStable();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Appel · Architecture logicielle');
    expect(text).toContain('Absents : 1');
    expect(text).toContain("Confirmer l'appel");
    backend.verify();
  });

  it('picks the sessions of today and the next ones, without cancelled sessions', () => {
    const session = (id: string, date: string, startTime: string, status = 'SCHEDULED') => ({
      id,
      date,
      startTime,
      endTime: '10:00:00',
      status,
      subjectName: 'Architecture',
      classCode: 'B',
      roomCode: 'B-213',
    });
    const sessions = [
      session('b', '2026-11-23', '10:15:00'),
      session('a', '2026-11-23', '08:30:00'),
      session('c', '2026-11-23', '12:00:00', 'CANCELLED'),
      session('d', '2026-11-25', '08:30:00'),
    ];
    expect(sessionsOn(sessions, '2026-11-23').map((s) => s.id)).toEqual(['a', 'b']);
    expect(sessionsAfter(sessions, '2026-11-23', 5).map((s) => s.id)).toEqual(['d']);
  });

  it('keeps only the coming invigilations, soonest first', () => {
    const exam = (examId: string, examDate: string) => ({
      examId,
      subjectName: 'BD',
      examDate,
      startTime: '09:00:00',
      endTime: '10:30:00',
      roomCode: 'AMPHI-A',
      role: 'INVIGILATOR',
    });
    const items = [exam('late', '2027-01-20'), exam('past', '2026-10-01'), exam('soon', '2027-01-11')];
    expect(upcomingInvigilations(items, '2026-11-21', 3).map((i) => i.examId)).toEqual(['soon', 'late']);
  });

  it('shows the home page with the coming sessions and what is waiting', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SessionService, useValue: fakeSession('TEACHER') },
        {
          provide: LiveService,
          useValue: {
            start: () => undefined,
            notifications: new Subject(),
            chatMessages: new Subject(),
            work: new Subject(),
          },
        },
        { provide: UNITEK_CONFIG, useValue: { issuer: 'x', clientId: 'x', apiUrl: '/api', portal: 'TEACHER' } },
      ],
    });
    const fixture = TestBed.createComponent(HomePage);
    fixture.detectChanges();
    const backend = TestBed.inject(HttpTestingController);
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    backend
      .expectOne((r) => r.url === '/api/teacher/sessions')
      .flush([
        {
          id: 's1',
          date: isoDate(tomorrow),
          startTime: '08:30:00',
          endTime: '10:00:00',
          status: 'SCHEDULED',
          subjectName: 'Architecture logicielle',
          classCode: 'ING-5-S-GLSI-B',
          roomCode: 'B-213',
        },
      ]);
    backend.expectOne('/api/teacher/invigilations').flush([]);
    backend
      .expectOne('/api/teacher/internships')
      .flush([{ id: 'i1', studentName: 'TRABELSI Mohamed', title: 'PFE', status: 'DEFENSE_REQUESTED' }]);
    fixture.detectChanges();
    await fixture.whenStable();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Architecture logicielle');
    expect(text).toContain('Soutenances à autoriser');
    expect(text).not.toContain('prochains modules');
    backend.verify();
  });

  it('indexes the call states by session', () => {
    const byId = statesById([
      { sessionId: 'a', state: 'DONE' },
      { sessionId: 'b', state: 'OVERDUE' },
    ]);
    expect(byId['a']).toBe('DONE');
    expect(byId['b']).toBe('OVERDUE');
    expect(byId['c']).toBeUndefined();
  });

  it('colours each session of the calendar by its state', () => {
    const session = (id: string, status = 'SCHEDULED', makeUp = false) => ({
      id,
      date: '2026-11-23',
      startTime: '08:30:00',
      endTime: '10:00:00',
      status,
      makeUp,
      teachingAssignmentId: 'a1',
      subjectName: 'Architecture logicielle',
      classCode: 'ING-5-S-GLSI-B',
      roomCode: 'B-213',
    });
    const events = toCalendarEvents(
      [
        session('done'),
        session('late'),
        session('todo'),
        session('future'),
        session('cancel', 'CANCELLED'),
        session('extra', 'SCHEDULED', true),
      ],
      { done: 'DONE', late: 'OVERDUE', todo: 'TO_DO', cancel: 'DONE' },
    );
    expect(events.map((e) => e.tone)).toEqual(['green', 'red', 'amber', 'blue', 'cancelled', 'violet']);
    expect(events[0].title).toBe('Architecture logicielle · ING-5-S-GLSI-B · B-213');
  });
});
