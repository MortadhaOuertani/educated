import { notificationLink, portalPages } from './notifications.model';

const student = portalPages([
  {
    path: '',
    children: [
      { path: '' },
      { path: 'emploi-du-temps' },
      { path: 'absences' },
      { path: 'notes' },
      { path: 'paiements' },
      { path: 'messages' },
      { path: 'actualites' },
      { path: '**' },
    ],
  },
]);
const teacher = portalPages([{ path: 'seances' }, { path: 'seances/:id/appel' }, { path: 'etats' }, { path: 'messages' }]);

describe('portalPages', () => {
  it('lists the fixed pages, nested or not, without parameters or wildcards', () => {
    expect([...student]).toEqual(['/', '/emploi-du-temps', '/absences', '/notes', '/paiements', '/messages', '/actualites']);
    expect(teacher.has('/seances/:id/appel')).toBe(false);
  });
});

describe('notificationLink', () => {
  it('keeps a link of its own', () => {
    expect(notificationLink({ type: 'REQUEST', link: '/etats?mois=2026-11' }, teacher)).toBe('/etats?mois=2026-11');
  });

  it('opens the message itself', () => {
    expect(notificationLink({ type: 'MESSAGE', targetType: 'Message', targetId: 'm1' }, student)).toBe(
      '/messages?open=m1',
    );
  });

  it('picks the page this portal has', () => {
    expect(notificationLink({ type: 'ABSENCE', targetType: 'Session' }, student)).toBe('/absences');
    expect(notificationLink({ type: 'ABSENCE', targetType: 'Session' }, teacher)).toBe('/seances');
    expect(notificationLink({ type: 'OTHER', targetType: 'Payment' }, student)).toBe('/paiements');
    expect(notificationLink({ type: 'NEWS', targetType: 'News' }, student)).toBe('/actualites');
    expect(notificationLink({ type: 'REQUEST', targetType: 'Installment' }, student)).toBe('/paiements');
  });

  it('gives null when the portal has no page for it', () => {
    expect(notificationLink({ type: 'NEWS' }, teacher)).toBeNull();
  });
});
