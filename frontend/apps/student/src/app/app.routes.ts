import { Route } from '@angular/router';
import { CampusLifePage, ComposePage, NewsFeedPage, NotificationsPage } from '@edu/ui';

export const appRoutes: Route[] = [
  {
    path: '',
    loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage),
    title: 'Accueil',
  },
  {
    path: 'emploi-du-temps',
    loadComponent: () => import('./features/timetable/timetable.page').then((m) => m.TimetablePage),
    title: 'Emploi du temps',
  },
  {
    path: 'cours',
    loadComponent: () => import('./features/courses/courses.page').then((m) => m.CoursesPage),
    title: 'Mes cours',
  },
  {
    path: 'absences',
    loadComponent: () => import('./features/absences/absences.page').then((m) => m.AbsencesPage),
    title: 'Mes absences',
  },
  {
    path: 'notes',
    loadComponent: () => import('./features/grades/grades.page').then((m) => m.GradesPage),
    title: 'Examens et notes',
  },
  {
    path: 'stage',
    loadComponent: () => import('./features/internship/internship.page').then((m) => m.InternshipPage),
    title: 'Mon stage',
  },
  {
    path: 'demandes',
    loadComponent: () =>
      import('./features/document-requests/document-requests.page').then((m) => m.DocumentRequestsPage),
    title: 'Demandes de documents',
  },
  {
    path: 'echeances',
    loadComponent: () => import('./features/payments/payments.page').then((m) => m.PaymentsPage),
    data: { view: 'installments' },
    title: 'Mes échéances',
  },
  {
    path: 'paiements',
    loadComponent: () => import('./features/payments/payments.page').then((m) => m.PaymentsPage),
    data: { view: 'history' },
    title: 'Historique des paiements',
  },
  {
    path: 'reclamations',
    loadComponent: () => import('./features/claims/claims.page').then((m) => m.ClaimsPage),
    title: 'Réclamations',
  },
  {
    path: 'vie-campus',
    component: CampusLifePage,
    title: 'Vie du campus',
  },
  {
    path: 'messages',
    loadComponent: () => import('./features/messaging/messaging.page').then((m) => m.MessagingPage),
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
    title: 'Actualités',
  },
  {
    path: 'notifications',
    component: NotificationsPage,
    title: 'Notifications',
  },
  {
    path: 'profil',
    loadComponent: () => import('./features/profile/profile.page').then((m) => m.ProfilePage),
    title: 'Mon profil',
  },
  {
    path: 'admission',
    loadComponent: () => import('./features/admission/admission.page').then((m) => m.AdmissionPage),
    title: 'Mon dossier d’admission',
  },
  {
    path: 'registration',
    loadComponent: () => import('./features/registration/registration.page').then((m) => m.RegistrationPage),
    title: 'Préinscription',
  },
  { path: '**', redirectTo: '' },
];
