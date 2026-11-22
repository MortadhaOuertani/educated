import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Operation, SessionService } from '@edu/core';
import { IconName, NavItem } from '@edu/ui';

type Can = (entityType: string, operation: Operation) => boolean;

/** Each screen of the menu and the entity the role must be allowed to read to see it. */
const SCREENS: { label: string; link: string; entityType: string; icon: IconName; main?: boolean }[] = [
  { label: 'Apprenants', link: '/apprenants', entityType: 'Student', icon: 'users', main: true },
  {
    label: 'Demandes de documents',
    link: '/demandes',
    entityType: 'DocumentRequest',
    icon: 'file',
    main: true,
  },
  {
    label: 'Assiduité',
    link: '/assiduite',
    entityType: 'StudentAbsenceRequest',
    icon: 'check',
  },
  { label: 'Pédagogie', link: '/pedagogie', entityType: 'Teacher', icon: 'book' },
  { label: "Plans d'étude", link: '/plans-etude', entityType: 'StudyPlan', icon: 'grid' },
  {
    label: 'Emplois du temps',
    link: '/emplois-du-temps',
    entityType: 'Timetable',
    icon: 'calendar',
  },
  { label: 'Examens et notes', link: '/examens', entityType: 'GradeGrid', icon: 'chart' },
  { label: 'Calendrier des examens', link: '/calendrier-examens', entityType: 'ExamSession', icon: 'calendar' },
  { label: 'Stages', link: '/stages', entityType: 'Internship', icon: 'briefcase' },
  { label: 'Soutenances', link: '/soutenances', entityType: 'DefenseSession', icon: 'briefcase' },
  { label: 'Finances', link: '/finances', entityType: 'Installment', icon: 'wallet' },
  { label: 'Communication', link: '/communication', entityType: 'Message', icon: 'message' },
  {
    label: "Vie de l'établissement",
    link: '/vie-etablissement',
    entityType: 'CanteenMenu',
    icon: 'coffee',
  },
  { label: 'Billets, infirmerie et accès', link: '/services-campus', entityType: 'EntryTicket', icon: 'check' },
  { label: 'Paramétrage', link: '/parametrage', entityType: 'AcademicYear', icon: 'settings' },
  { label: 'Rôles', link: '/roles', entityType: 'Role', icon: 'grid' },
  { label: 'Utilisateurs', link: '/utilisateurs', entityType: 'UserAccount', icon: 'user' },
];

/** The side menu: only the screens the user's roles allow, plus the notifications everyone has. */
export function buildNav(can: Can): NavItem[] {
  const items: NavItem[] = [{ label: 'Tableau de bord', link: '/', icon: 'home', main: true }];
  for (const screen of SCREENS) {
    if (can(screen.entityType, 'READ')) {
      items.push({ label: screen.label, link: screen.link, icon: screen.icon, main: screen.main });
    }
  }
  items.push({ label: 'Messages', link: '/messages', icon: 'message', main: true });
  items.push({ label: 'Notifications', link: '/notifications', icon: 'bell' });
  return items;
}

/** Route guard: sends the user back to the dashboard when their roles do not allow the screen. */
export function requirePermission(entityType: string, operation: Operation): CanActivateFn {
  return () => inject(SessionService).can(entityType, operation) || inject(Router).parseUrl('/');
}
