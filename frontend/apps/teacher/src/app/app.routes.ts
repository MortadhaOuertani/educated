import { Route } from '@angular/router';
import { CampusLifePage, ComposePage, MailboxPage, NewsEditorPage, NewsFeedPage, NotificationsPage } from '@edu/ui';

export const appRoutes: Route[] = [
  {
    path: '',
    loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage),
    title: 'Accueil',
  },
  {
    path: 'seances',
    loadComponent: () => import('./features/sessions/sessions.page').then((m) => m.SessionsPage),
    title: 'Emploi du temps',
  },
  {
    path: 'seances/:id/appel',
    loadComponent: () => import('./features/attendance/attendance.page').then((m) => m.AttendancePage),
    title: 'Appel',
  },
  {
    path: 'classes',
    loadComponent: () => import('./features/classes/classes.page').then((m) => m.ClassesPage),
    title: 'Mes classes',
  },
  {
    path: 'notes',
    loadComponent: () => import('./features/grades/grades.page').then((m) => m.GradesPage),
    title: 'Notes',
  },
  {
    path: 'stages',
    loadComponent: () => import('./features/internships/internships.page').then((m) => m.InternshipsPage),
    title: 'Stages',
  },
  {
    path: 'etats',
    loadComponent: () => import('./features/statements/statements.page').then((m) => m.StatementsPage),
    title: 'États de réalisation',
  },
  {
    path: 'honoraires',
    loadComponent: () => import('./features/fees/fees.page').then((m) => m.FeesPage),
    title: 'Mes honoraires',
  },
  {
    path: 'profil',
    loadComponent: () => import('./features/profile/profile.page').then((m) => m.ProfilePage),
    title: 'Mon profil',
  },
  {
    path: 'vie-campus',
    component: CampusLifePage,
    title: 'Vie du campus',
  },
  {
    path: 'messages',
    component: MailboxPage,
    title: 'Messagerie',
  },
  {
    path: 'messages/nouveau',
    component: ComposePage,
    title: 'Nouveau message',
  },
  {
    path: 'actualites',
    component: NewsFeedPage,
    data: { canWrite: true },
    title: 'Actualités',
  },
  {
    path: 'actualites/nouvelle',
    component: NewsEditorPage,
    data: { listPath: '/actualites' },
    title: 'Nouvelle actualité',
  },
  {
    path: 'reunions',
    loadComponent: () => import('@edu/ui/reunions').then((m) => m.ReunionsHomePage),
    title: 'Réunions',
  },
  {
    path: 'reunions/nouvelle',
    loadComponent: () => import('@edu/ui/reunions').then((m) => m.MeetingFormPage),
    title: 'Nouvelle réunion',
  },
  {
    path: 'reunions/:id',
    loadComponent: () => import('@edu/ui/reunions').then((m) => m.MeetingDetailPage),
    title: 'Réunion',
  },
  {
    path: 'reunions/:id/modifier',
    loadComponent: () => import('@edu/ui/reunions').then((m) => m.MeetingFormPage),
    title: 'Modifier la réunion',
  },
  {
    path: 'reunions-actions',
    loadComponent: () => import('@edu/ui/reunions').then((m) => m.ActionsPage),
    title: 'Mes actions',
  },
  {
    path: 'notifications',
    component: NotificationsPage,
    title: 'Notifications',
  },
  { path: '**', redirectTo: '' },
];
