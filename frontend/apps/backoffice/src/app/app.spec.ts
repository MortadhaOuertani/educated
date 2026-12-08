import { slotProblem } from './features/time-slots/time-slots.model';
import { of, Subject } from 'rxjs';
import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { Operation, SessionService, ApiService, LiveService } from '@edu/core';
import { buildNav, requirePermission, sectionOfUrl, sectionsOf } from './core/access';
import { App } from './app';
import { nextStatuses } from './features/document-requests/document-requests.model';
import { planRest, remainingAmount } from './features/finances/finances.model';

/** What the "Scolarité" system role gets from the backend. */
const scolariteRights: Record<string, Operation[]> = {
  Student: ['READ', 'WRITE', 'CREATE', 'NAVIGATE'],
  DocumentRequest: ['READ', 'WRITE', 'CREATE', 'NAVIGATE'],
};

function fakeSession(administrative: boolean, permissions: Record<string, Operation[]>, hidden: string[] = []) {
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
    isSectionVisible: (link: string) => administrative || !hidden.includes(link),
  };
}

describe('back-office', () => {
  it('shows only the screens the role allows', () => {
    const session = fakeSession(false, scolariteRights);
    const labels = buildNav(session.can).map((item) => item.label);
    // Everyone has their own meetings and actions; the other Réunions screens need their rights.
    expect(labels).toEqual(['Tableau de bord', 'Étudiants', 'Demandes de documents', 'Mes réunions', 'Suivi des actions']);
  });

  it('shows the Réunions screens of the rights, and none when the role hides the module', () => {
    const manager = fakeSession(false, { Meeting: ['READ'], Decision: ['READ'] });
    const labels = buildNav(manager.can).map((item) => item.label);
    expect(labels).toEqual(
      expect.arrayContaining(['Mes réunions', 'Suivi des actions', 'Toutes les réunions', 'Décisions', 'Pilotage', 'Archives']),
    );
    expect(labels).not.toContain('Types de réunions');
    const hidden = buildNav(manager.can, (module) => module !== 'REUNIONS').map((item) => item.label);
    expect(hidden).not.toContain('Mes réunions');
    expect(sectionOfUrl('/reunions/42/modifier')).toBe('/reunions');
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
    const open = (type: string, url: string) =>
      TestBed.runInInjectionContext(() => requirePermission(type, 'READ')({} as never, { url } as never));
    expect(open('Student', '/apprenants/42')).toBe(true);
    const refused = open('Role', '/roles');
    expect(refused instanceof UrlTree && TestBed.inject(Router).serializeUrl(refused)).toBe('/');
  });

  it('sends users back to the dashboard from a section their role hides', () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: SessionService, useValue: fakeSession(false, scolariteRights, ['/demandes']) },
      ],
    });
    const open = (url: string) =>
      TestBed.runInInjectionContext(() => requirePermission('DocumentRequest', 'READ')({} as never, { url } as never));
    expect(open('/demandes') instanceof UrlTree).toBe(true);
    expect(TestBed.runInInjectionContext(() => requirePermission('Student', 'READ')({} as never, { url: '/apprenants' } as never))).toBe(true);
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
    const financeOnly = fakeSession(false, { StudentFeePlan: ['READ'], Installment: ['READ'] });
    const labels = buildNav(financeOnly.can).map((item) => item.label);
    expect(labels).toContain("Compte d'un apprenant");
    expect(labels).toContain('Échéances en retard');
    expect(labels).not.toContain('Frais par niveau');
    expect(labels).not.toContain('Toutes les évaluations');
    expect(labels).not.toContain('Étudiants');
  });

  it('hides the screens of the modules the role does not show, even with the right to read them', () => {
    const financeOnly = fakeSession(false, { StudentFeePlan: ['READ'], Student: ['READ'] });
    const labels = buildNav(financeOnly.can, (module) => module === 'FINANCES').map((item) => item.label);
    expect(labels).toContain("Compte d'un apprenant");
    expect(labels).not.toContain('Étudiants');
  });

  it('shows only the finance lists a role reads (the fees and the teacher payments)', () => {
    const feesOnly = fakeSession(false, { FeeSchedule: ['READ'], TeacherPayment: ['READ'] });
    const labels = buildNav(feesOnly.can, (module) => module === 'FINANCES').map((item) => item.label);
    expect(labels).toEqual(['Tableau de bord', 'Frais par niveau', 'Paiements du semestre']);
  });

  it('opens each section with its own object: statements, tranches, request sessions, mentions, units', () => {
    const can = (type: string, op: Operation) =>
      op === 'READ' &&
      ['TeacherStatement', 'PaymentPeriod', 'InternshipCampaign', 'DefenseMention', 'TeachingUnit'].includes(type);
    const labels = buildNav(can, (module) => module !== 'REUNIONS').map((item) => item.label);
    expect(labels).toEqual([
      'Tableau de bord',
      'Sessions de demande',
      'Mentions',
      'Unités',
      'Tranches de paiement',
      'États de réalisation',
      'Heures supplémentaires',
    ]);
  });

  it('leaves out the sections the role hides, even with the right to read them', () => {
    const can = (type: string, op: Operation) => op === 'READ' && ['Defense', 'DefenseMention'].includes(type);
    const labels = buildNav(can, () => true, (link) => link !== '/mentions').map((item) => item.label);
    expect(labels).toContain('Soutenances');
    expect(labels).not.toContain('Mentions');
  });

  it('finds the section of a page, its detail pages included', () => {
    expect(sectionOfUrl('/mentions')).toBe('/mentions');
    expect(sectionOfUrl('/honoraires/etats/t1/2026-11?x=1')).toBe('/honoraires/etats');
    expect(sectionOfUrl('/apprenants/42')).toBe('/apprenants');
    expect(sectionOfUrl('/finances-autre')).toBeNull();
    expect(sectionOfUrl('/')).toBeNull();
  });

  it('lists the sections of a module with the object each one needs', () => {
    const stages = sectionsOf('STAGES');
    expect(stages.map((s) => s.link)).toContain('/sessions-stage');
    expect(stages.find((s) => s.link === '/sessions-stage')?.entityType).toBe('InternshipCampaign');
    expect(stages.every((s) => s.link.startsWith('/'))).toBe(true);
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

  it('opens the student account to the roles that read the accounts, not to the payments right alone', () => {
    expect(buildNav((type, op) => type === 'Payment' && op === 'READ').map((i) => i.label)).not.toContain(
      "Compte d'un apprenant",
    );
    const can = (type: string, op: Operation) => type === 'StudentFeePlan' && op === 'READ';
    const labels = buildNav(can).map((item) => item.label);
    expect(labels).toContain("Compte d'un apprenant");
    expect(labels).not.toContain('Enseignants');
    expect(labels).not.toContain('Étudiants');
  });
});
