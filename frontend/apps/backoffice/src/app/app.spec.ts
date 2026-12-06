import { slotProblem } from './features/time-slots/time-slots.model';
import { of, Subject } from 'rxjs';
import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { Operation, SessionService, ApiService, LiveService } from '@edu/core';
import { buildNav, requirePermission } from './core/access';
import { App } from './app';
import { nextStatuses } from './features/document-requests/document-requests.model';
import { planRest, remainingAmount } from './features/finances/finances.model';

/** What the "Scolarité" system role gets from the backend. */
const scolariteRights: Record<string, Operation[]> = {
  Student: ['READ', 'WRITE', 'CREATE', 'NAVIGATE'],
  DocumentRequest: ['READ', 'WRITE', 'CREATE', 'NAVIGATE'],
};

function fakeSession(administrative: boolean, permissions: Record<string, Operation[]>) {
  const me = signal({ administrative, permissions });
  return {
    status: signal('ready'),
    error: signal(null),
    me,
    establishments: signal([]),
    selectedEstablishmentId: signal(null),
    displayName: computed(() => 'Agent'),
    otherPortals: computed(() => []),
    logout: vi.fn(),
    can: (type: string, op: Operation) => administrative || (permissions[type] ?? []).includes(op),
    isModuleVisible: () => true,
  };
}

describe('back-office', () => {
  it('shows only the screens the role allows', () => {
    const session = fakeSession(false, scolariteRights);
    const labels = buildNav(session.can).map((item) => item.label);
    expect(labels).toEqual(['Tableau de bord', 'Étudiants', 'Demandes de documents']);
  });

  it('shows the administration screens to a Super Admin', () => {
    const labels = buildNav(fakeSession(true, {}).can).map((item) => item.label);
    expect(labels).toContain('Rôles');
    expect(labels).toContain('Utilisateurs');
  });

  it('sends users without the right back to the dashboard', () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: SessionService,
          useValue: fakeSession(false, scolariteRights),
        },
      ],
    });
    const allowed = TestBed.runInInjectionContext(() => requirePermission('Student', 'READ')({} as never, {} as never));
    const refused = TestBed.runInInjectionContext(() => requirePermission('Role', 'READ')({} as never, {} as never));
    expect(allowed).toBe(true);
    expect(refused instanceof UrlTree && TestBed.inject(Router).serializeUrl(refused)).toBe('/');
  });

  it('offers only the allowed next statuses of a document request', () => {
    expect(nextStatuses('SUBMITTED')).toEqual(['IN_PROGRESS', 'REJECTED']);
    expect(nextStatuses('IN_PROGRESS')).toEqual(['DONE', 'REJECTED']);
    expect(nextStatuses('DONE')).toEqual([]);
  });

  it('tells accounts without any back-office right that they have no access', () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: SessionService, useValue: fakeSession(false, {}) },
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
    expect(fixture.nativeElement.textContent).toContain("Aucun accès à l'espace de gestion");
  });

  it('shows a module screen only to roles allowed to read it', () => {
    const financeOnly = fakeSession(false, { Installment: ['READ'] });
    const labels = buildNav(financeOnly.can).map((item) => item.label);
    expect(labels).toContain("Compte d'un apprenant");
    expect(labels).toContain('Échéances en retard');
    expect(labels).not.toContain('Frais par niveau');
    expect(labels).not.toContain('Toutes les évaluations');
    expect(labels).not.toContain('Étudiants');
  });

  it('hides the screens of the modules the role does not show, even with the right to read them', () => {
    const financeOnly = fakeSession(false, { Installment: ['READ'], Student: ['READ'] });
    const labels = buildNav(financeOnly.can, (module) => module === 'FINANCES').map((item) => item.label);
    expect(labels).toContain("Compte d'un apprenant");
    expect(labels).not.toContain('Étudiants');
  });

  it('shows only the finance lists a role reads (the fees and the teacher payments)', () => {
    const feesOnly = fakeSession(false, { FeeSchedule: ['READ'], TeacherPayment: ['READ'] });
    const labels = buildNav(feesOnly.can, (module) => module === 'FINANCES').map((item) => item.label);
    expect(labels).toEqual([
      'Tableau de bord',
      'Frais par niveau',
      'États de réalisation',
      'Heures supplémentaires',
      'Paiements du semestre',
    ]);
  });

  it('computes what is left to pay on an installment in millimes', () => {
    expect(remainingAmount({ amount: 630, paidAmount: 370.5 })).toBe(259.5);
    expect(remainingAmount({ amount: 0.3, paidAmount: 0.1 })).toBe(0.2);
    // The bourse comes off what is left to pay, never below zero.
    const plan = { id: 'p', totalAmount: 6550, paidAmount: 220, status: 'ACTIVE', installments: [] };
    expect(planRest({ ...plan, scholarshipAmount: 1965 })).toBe(4365);
    expect(planRest({ ...plan, paidAmount: 7000 })).toBe(0);
  });

  it('checks a time slot before sending it', () => {
    const slot = { code: 'S7', startTime: '18:00', endTime: '19:30', type: 'EVENING' as const, orderIndex: null };
    expect(slotProblem(slot)).toBeNull();
    expect(slotProblem({ ...slot, code: ' ' })).toContain('code');
    expect(slotProblem({ ...slot, endTime: '17:00' })).toBe('La fin doit être après le début.');
  });

  it('opens a screen to a role given only one of the rights it lists (the student account with the payments right)', () => {
    const can = (type: string, op: Operation) => type === 'Payment' && op === 'READ';
    const labels = buildNav(can).map((item) => item.label);
    expect(labels).toContain("Compte d'un apprenant");
    expect(labels).not.toContain('Enseignants');
    expect(labels).not.toContain('Étudiants');
  });
});
