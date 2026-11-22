import { Route } from '@angular/router';
import { MessagesPage, NotificationsPage } from '@edu/ui';
import { requireAnyPermission, requirePermission } from './core/access';

export const appRoutes: Route[] = [
  {
    path: '',
    loadComponent: () => import('./features/dashboard/dashboard.page').then((m) => m.DashboardPage),
    title: 'Tableau de bord',
  },
  {
    path: 'apprenants',
    canActivate: [requirePermission('Student', 'READ')],
    loadComponent: () => import('./features/students/students.page').then((m) => m.StudentsPage),
    title: 'Apprenants',
  },
  {
    path: 'apprenants/:id',
    canActivate: [requirePermission('Student', 'READ')],
    loadComponent: () => import('./features/student-detail/student-detail.page').then((m) => m.StudentDetailPage),
    title: 'Fiche apprenant',
  },
  {
    path: 'demandes',
    canActivate: [requirePermission('DocumentRequest', 'READ')],
    loadComponent: () =>
      import('./features/document-requests/document-requests.page').then((m) => m.DocumentRequestsPage),
    title: 'Demandes de documents',
  },
  {
    path: 'roles',
    canActivate: [requirePermission('Role', 'READ')],
    loadComponent: () => import('./features/roles/roles.page').then((m) => m.RolesPage),
    title: 'Rôles',
  },
  {
    path: 'utilisateurs',
    canActivate: [requirePermission('UserAccount', 'READ')],
    loadComponent: () => import('./features/users/users.page').then((m) => m.UsersPage),
    title: 'Utilisateurs',
  },
  {
    path: 'assiduite',
    canActivate: [requirePermission('StudentAbsenceRequest', 'READ')],
    loadComponent: () => import('./features/attendance/attendance.page').then((m) => m.AttendancePage),
    title: 'Assiduité',
  },
  {
    path: 'pedagogie',
    canActivate: [requirePermission('Teacher', 'READ')],
    loadComponent: () => import('./features/teaching/teaching.page').then((m) => m.TeachingPage),
    title: 'Pédagogie',
  },
  {
    path: 'plans-etude',
    canActivate: [requireAnyPermission(['StudyPlan', 'Subject', 'TeachingAssignment'], 'READ')],
    loadComponent: () => import('./features/catalog/catalog.page').then((m) => m.CatalogPage),
    title: "Plans d'étude et affectations",
  },
  {
    path: 'emplois-du-temps',
    canActivate: [requirePermission('Timetable', 'READ')],
    loadComponent: () => import('./features/timetables/timetables.page').then((m) => m.TimetablesPage),
    title: 'Emplois du temps',
  },
  {
    path: 'creneaux',
    canActivate: [requirePermission('TimeSlotTemplate', 'READ')],
    loadComponent: () => import('./features/time-slots/time-slots.page').then((m) => m.TimeSlotsPage),
    title: 'Créneaux horaires',
  },
  {
    path: 'examens',
    canActivate: [requirePermission('GradeGrid', 'READ')],
    loadComponent: () => import('./features/exams/exams.page').then((m) => m.ExamsPage),
    title: 'Examens et notes',
  },
  {
    path: 'calendrier-examens',
    canActivate: [requirePermission('ExamSession', 'READ')],
    loadComponent: () => import('./features/exam-calendar/exam-calendar.page').then((m) => m.ExamCalendarPage),
    title: 'Calendrier des examens',
  },
  {
    path: 'soutenances',
    canActivate: [requirePermission('DefenseSession', 'READ')],
    loadComponent: () => import('./features/defenses/defenses.page').then((m) => m.DefensesPage),
    title: 'Soutenances',
  },
  {
    path: 'stages',
    canActivate: [requirePermission('Internship', 'READ')],
    loadComponent: () => import('./features/internships/internships.page').then((m) => m.InternshipsPage),
    title: 'Stages',
  },
  {
    path: 'finances',
    canActivate: [requirePermission('Installment', 'READ')],
    loadComponent: () => import('./features/finances/finances.page').then((m) => m.FinancesPage),
    title: 'Finances',
  },
  {
    path: 'communication',
    canActivate: [requirePermission('Message', 'READ')],
    loadComponent: () => import('./features/communication/communication.page').then((m) => m.CommunicationPage),
    title: 'Communication',
  },
  {
    path: 'vie-etablissement',
    canActivate: [requirePermission('CanteenMenu', 'READ')],
    loadComponent: () => import('./features/campus/campus.page').then((m) => m.CampusPage),
    title: "Vie de l'établissement",
  },
  {
    path: 'services-campus',
    canActivate: [requirePermission('EntryTicket', 'READ')],
    loadComponent: () => import('./features/campus-services/campus-services.page').then((m) => m.CampusServicesPage),
    title: 'Billets, infirmerie et accès',
  },
  {
    path: 'parametrage',
    canActivate: [requirePermission('AcademicYear', 'READ')],
    loadComponent: () => import('./features/settings/settings.page').then((m) => m.SettingsPage),
    title: 'Paramétrage',
  },
  {
    path: 'messages',
    component: MessagesPage,
    title: 'Messages',
  },
  {
    path: 'notifications',
    component: NotificationsPage,
    title: 'Notifications',
  },
  { path: '**', redirectTo: '' },
];
