import { Subject } from 'rxjs';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { UNITEK_CONFIG, SessionService, LiveService } from '@edu/core';
import { App } from './app';
import { AbsencesPage } from './features/absences/absences.page';
import { DocumentRequestsPage } from './features/document-requests/document-requests.page';
import { proofProblem } from './shared/proof-file';
import { PaymentsPage } from './features/payments/payments.page';
import { toCalendarEvents } from './features/timetable/timetable.model';
import { claimSubject } from './features/claims/claims.page';
import { photoProblem, profileForm } from './features/profile/profile.page';
import { internshipStep, weeksBetween } from './features/internship/internship.model';
import { accountSums } from './features/payments/payments.model';

function fakeSession(personType: string | null) {
  return {
    status: signal('ready'),
    error: signal(null),
    me: signal({ personType }),
    establishments: signal([]),
    selectedEstablishmentId: signal(null),
    displayName: computed(() => 'Demo Student'),
    otherPortals: computed(() => []),
    logout: vi.fn(),
  };
}

describe('student portal', () => {
  function setUp(personType: string | null) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SessionService, useValue: fakeSession(personType) },
        {
          provide: LiveService,
          useValue: {
            start: () => undefined,
            notifications: new Subject(),
            chatMessages: new Subject(),
            work: new Subject(),
          },
        },
        {
          provide: UNITEK_CONFIG,
          useValue: {
            issuer: 'x',
            clientId: 'x',
            apiUrl: '/api',
            portal: 'STUDENT',
          },
        },
      ],
    });
  }

  it('is only open to students', () => {
    setUp('STAFF');
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Espace réservé aux étudiants');
  });

  it('lists my document requests with French status labels', async () => {
    setUp('STUDENT');
    const fixture = TestBed.createComponent(DocumentRequestsPage);
    const backend = TestBed.inject(HttpTestingController);
    backend.expectOne('/api/scolarite/document-types').flush([
      {
        id: 't1',
        code: 'RELEVE_NOTES',
        label: { fr: 'Relevé des notes' },
        language: 'FR',
      },
    ]);
    backend.expectOne('/api/student/document-requests').flush([
      {
        id: 'r1',
        documentType: {
          id: 't1',
          label: { fr: 'Relevé des notes' },
          language: 'FR',
        },
        status: 'IN_PROGRESS',
        requestedAt: '2026-11-20T10:00:00Z',
      },
    ]);
    fixture.detectChanges();
    await fixture.whenStable();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Relevé des notes');
    expect(text).toContain('En traitement');
    backend.verify();
  });

  it('refuses proofs that are too large or of the wrong type', () => {
    expect(proofProblem(null)).toBeNull();
    expect(proofProblem(new File(['x'], 'a.pdf', { type: 'application/pdf' }))).toBeNull();
    expect(proofProblem(new File(['x'], 'a.exe', { type: 'application/x-msdownload' }))).toContain('PDF');
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.pdf', {
      type: 'application/pdf',
    });
    expect(proofProblem(big)).toContain('5 Mo');
  });

  it('shows the class sessions in the calendar, coloured by kind', () => {
    const session = (id: string, sessionType: string, status = 'SCHEDULED', makeUp = false) => ({
      id,
      date: '2026-11-16',
      startTime: '08:30:00',
      endTime: '10:00:00',
      sessionType,
      status,
      makeUp,
      cancellationReason: null,
      subjectName: 'Architecture logicielle',
      teacherName: 'Demo Teacher',
      roomCode: 'B-213',
    });
    const events = toCalendarEvents([
      session('a', 'LECTURE'),
      session('b', 'TUTORIAL'),
      session('c', 'LAB'),
      session('d', 'PROJECT'),
      session('e', 'LAB', 'SCHEDULED', true),
      session('f', 'LECTURE', 'CANCELLED'),
    ]);
    expect(events.map((e) => e.tone)).toEqual(['blue', 'green', 'cyan', 'amber', 'violet', 'cancelled']);
    expect(events[0].title).toBe('Architecture logicielle · Cours · B-213');
    expect(events[0].startTime).toBe('08:30:00');
  });

  it('marks a subject with a high absence rate as critical', async () => {
    setUp('STUDENT');
    const fixture = TestBed.createComponent(AbsencesPage);
    const backend = TestBed.inject(HttpTestingController);
    backend.expectOne('/api/student/absences').flush({
      absences: [
        {
          recordId: 'a1',
          date: '2026-11-16',
          startTime: '08:30:00',
          subjectName: 'Architecture logicielle',
          status: 'ABSENT',
          lateMinutes: null,
          justified: false,
        },
      ],
      statistics: [
        {
          teachingAssignmentId: 't1',
          subjectName: 'Architecture logicielle',
          sessions: 2,
          unjustifiedAbsences: 1,
          absencePercent: 50,
          level: 'CRITICAL',
        },
      ],
    });
    backend.expectOne('/api/student/absence-requests').flush([]);
    backend
      .expectOne('/api/student/entry-tickets')
      .flush([{ id: 't1', reason: 'LATE_ARRIVAL', validForDate: '2026-11-17', note: 'Retard de 20 minutes' }]);
    fixture.detectChanges();
    await fixture.whenStable();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Critique');
    expect(text).toContain('Non justifiée');
    expect(text).toContain('Retard de 20 minutes');
    backend.verify();
  });

  it('only loads payments when the section is switched on', async () => {
    setUp('STUDENT');
    const fixture = TestBed.createComponent(PaymentsPage);
    const backend = TestBed.inject(HttpTestingController);
    backend
      .expectOne((r) => r.url === '/api/parametrage/feature-toggles')
      .flush([{ featureKey: 'student.payments', enabled: true }]);
    backend.expectOne('/api/student/payments').flush({
      plans: [
        {
          id: 'p1',
          totalAmount: 6300,
          paidAmount: 630,
          status: 'ACTIVE',
          installments: [
            {
              id: 'i1',
              number: 1,
              dueDate: '2026-09-15',
              amount: 630,
              paidAmount: 630,
              status: 'PAID',
            },
          ],
        },
      ],
      payments: [],
    });
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toContain('Payée');
    backend.verify();
  });
});

describe('student portal helpers', () => {
  it('names a complaint by its topic so the staff sort them', () => {
    expect(claimSubject('Note', '  Examen de BD ')).toBe('Réclamation · Note · Examen de BD');
  });

  it('accepts a profile photo only as a small image', () => {
    expect(photoProblem({ type: 'image/png', size: 300_000 })).toBeNull();
    expect(photoProblem({ type: 'application/pdf', size: 1000 })).toContain('JPG');
    expect(photoProblem({ type: 'image/jpeg', size: 3 * 1024 * 1024 })).toContain('2 Mo');
  });

  it('sums an account with its bourse and finds the next installment', () => {
    const i = (id: string, dueDate: string, status: 'PAID' | 'DUE' | 'OVERDUE') => ({
      id, number: 1, dueDate, amount: 100, paidAmount: status === 'PAID' ? 100 : 0, status,
    });
    const sums = accountSums({
      plans: [{ id: 'p', totalAmount: 400, paidAmount: 100, status: 'ACTIVE', scholarshipAmount: 120,
        installments: [i('a', '2026-10-01', 'PAID'), i('c', '2027-02-01', 'DUE'), i('b', '2026-12-01', 'OVERDUE')] }],
      payments: [],
    });
    expect(sums).toMatchObject({ total: 400, scholarship: 120, paid: 100, rest: 180 });
    expect(sums.next?.id).toBe('b');
  });
});

describe('Mon stage and Mon profil helpers', () => {
  it('places an internship on its step, a refusal on the first', () => {
    expect(internshipStep('PENDING_APPROVAL')).toBe(0);
    expect(internshipStep('REFUSED')).toBe(0);
    expect(internshipStep('AUTHORIZED_BY_SUPERVISOR')).toBe(2);
    expect(internshipStep('AUTHORIZED_TO_DEFEND')).toBe(4);
    expect(internshipStep('VALIDATED')).toBe(6);
  });

  it('counts the weeks of an internship, its last day included', () => {
    expect(weeksBetween('2027-07-01', '2027-07-21')).toBe(3);
    expect(weeksBetween('2027-07-01', '2027-07-20')).toBe(2);
    expect(weeksBetween('', '2027-07-20')).toBe(0);
  });

  it('copies the details into a form with every field present, without the email', () => {
    const form = profileForm({ firstName: 'Nour', lastName: null, email: 'n@x.tn', address: { line1: 'Rue 1' } as never });
    expect(form.firstName).toBe('Nour');
    expect(form.lastName).toBe('');
    expect(form.address).toMatchObject({ line1: 'Rue 1', city: null });
    expect('email' in form).toBe(false);
  });
});
