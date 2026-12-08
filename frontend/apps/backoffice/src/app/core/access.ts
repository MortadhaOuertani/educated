import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AppModule, Operation, SessionService } from '@edu/core';
import { IconName, NavGroup, NavItem } from '@edu/ui';

type Can = (entityType: string, operation: Operation) => boolean;
type Visible = (module: AppModule) => boolean;
type Shown = (link: string) => boolean;

/**
 * Each screen of the menu and the entity the role must be allowed to read to see it. `orEntityTypes` lists other
 * entities that also open the screen (it then shows only the parts the role may read).
 */
const SCREENS: {
  group: string;
  label: string;
  link: string;
  /** The module the role must show (visible modules of the role editor) for the screen to be in the menu. */
  module: AppModule;
  entityType: string;
  orEntityTypes?: string[];
  icon: IconName;
  main?: boolean;
  /** Shown to every back-office user whose role shows the module (their own meetings and actions). */
  always?: boolean;
}[] = [
  {
    group: 'Étudiant',
    label: 'Étudiants',
    link: '/apprenants',
    module: 'SCOLARITE',
    entityType: 'Student',
    icon: 'users',
    main: true,
  },
  {
    group: 'Étudiant',
    label: 'Classes',
    link: '/classes',
    module: 'PARAMETRAGE',
    entityType: 'SchoolClass',
    icon: 'grid',
  },
  {
    group: 'Étudiant',
    label: 'Préinscriptions',
    link: '/preinscriptions',
    module: 'SCOLARITE',
    entityType: 'PreRegistrationRequest',
    icon: 'inbox',
  },
  {
    group: 'Étudiant',
    label: 'Inscriptions',
    link: '/inscriptions',
    module: 'SCOLARITE',
    entityType: 'Enrollment',
    icon: 'clipboard',
  },
  {
    group: 'Scolarité',
    label: 'Demandes de documents',
    link: '/demandes',
    module: 'SCOLARITE',
    entityType: 'DocumentRequest',
    icon: 'file',
    main: true,
  },
  {
    group: 'Scolarité',
    label: "Justifications d'absence",
    link: '/assiduite',
    module: 'SCOLARITE',
    entityType: 'StudentAbsenceRequest',
    icon: 'check',
  },
  {
    group: 'Scolarité',
    label: "Feuilles d'appel",
    link: '/feuilles-appel',
    module: 'SCOLARITE',
    entityType: 'AttendanceSheet',
    icon: 'clipboard',
  },
  {
    group: 'Scolarité',
    label: 'Heures des enseignants',
    link: '/heures-enseignants',
    module: 'SCOLARITE',
    entityType: 'TeacherAttendance',
    icon: 'clock',
  },
  {
    group: 'Scolarité',
    label: 'Absences par classe',
    link: '/pilotage-absences',
    module: 'SCOLARITE',
    entityType: 'AttendanceRecord',
    icon: 'trend',
  },
  {
    group: 'Scolarité',
    label: 'Absences par matière',
    link: '/absences-par-matiere',
    module: 'SCOLARITE',
    entityType: 'AttendanceRecord',
    icon: 'trend',
  },
  {
    group: 'Ressources humaines',
    label: 'Enseignants',
    link: '/pedagogie',
    module: 'PEDAGOGIE',
    entityType: 'Teacher',
    icon: 'users',
  },
  {
    group: 'Ressources humaines',
    label: 'Grades',
    link: '/grades',
    module: 'PEDAGOGIE',
    entityType: 'TeacherGrade',
    icon: 'cap',
  },
  {
    group: 'Emploi du temps',
    label: 'Emplois du temps',
    link: '/emplois-du-temps',
    module: 'EMPLOIS_DU_TEMPS',
    entityType: 'Timetable',
    icon: 'calendar',
  },
  {
    group: 'Emploi du temps',
    label: 'Calendrier enseignants',
    link: '/calendrier-enseignants',
    module: 'EMPLOIS_DU_TEMPS',
    entityType: 'Timetable',
    icon: 'user',
  },
  {
    group: 'Emploi du temps',
    label: 'Planification classes',
    link: '/planification-classes',
    module: 'EMPLOIS_DU_TEMPS',
    entityType: 'Timetable',
    icon: 'users',
  },
  {
    group: 'Emploi du temps',
    label: 'Planification salles',
    link: '/planification-salles',
    module: 'EMPLOIS_DU_TEMPS',
    entityType: 'Timetable',
    icon: 'pin',
  },
  {
    group: 'Emploi du temps',
    label: 'Affectations enseignants/classes',
    link: '/affectations',
    module: 'EMPLOIS_DU_TEMPS',
    entityType: 'TeachingAssignment',
    icon: 'clipboard',
  },
  {
    group: 'Emploi du temps',
    label: 'Créneaux horaires',
    link: '/creneaux',
    module: 'EMPLOIS_DU_TEMPS',
    entityType: 'TimeSlotTemplate',
    icon: 'calendar',
  },
  {
    group: 'Emploi du temps',
    label: 'Contrôle des créneaux',
    link: '/controle-creneaux',
    module: 'EMPLOIS_DU_TEMPS',
    entityType: 'SessionOccurrence',
    icon: 'filter',
  },
  {
    group: 'Emploi du temps',
    label: 'Calendrier universitaire',
    link: '/calendrier-universitaire',
    module: 'EMPLOIS_DU_TEMPS',
    entityType: 'CalendarClosure',
    icon: 'calendar',
  },
  {
    group: 'Examens',
    label: 'Examens',
    link: '/examens',
    module: 'EXAMENS_NOTES',
    entityType: 'ExamSession',
    icon: 'clipboard',
  },
  {
    group: 'Examens',
    label: 'Calendrier des examens',
    link: '/calendrier-examens',
    module: 'EXAMENS_NOTES',
    entityType: 'ExamSession',
    icon: 'calendar',
  },
  {
    group: 'Stages',
    label: 'Demandes',
    link: '/stages',
    module: 'STAGES',
    entityType: 'Internship',
    icon: 'briefcase',
  },
  {
    group: 'Stages',
    label: 'Sessions de demande',
    link: '/sessions-stage',
    module: 'STAGES',
    entityType: 'InternshipCampaign',
    icon: 'calendar',
  },
  {
    group: 'Stages',
    label: 'Types de stage',
    link: '/types-stage',
    module: 'STAGES',
    entityType: 'InternshipNature',
    icon: 'clipboard',
  },
  {
    group: 'Stages',
    label: "Entreprises d'accueil",
    link: '/entreprises',
    module: 'STAGES',
    entityType: 'Company',
    icon: 'briefcase',
  },
  {
    group: 'Stages',
    label: 'Soutenances',
    link: '/soutenances',
    module: 'STAGES',
    entityType: 'Defense',
    icon: 'cap',
  },
  {
    group: 'Stages',
    label: 'Sessions de soutenance',
    link: '/sessions-soutenance',
    module: 'STAGES',
    entityType: 'DefenseSession',
    icon: 'calendar',
  },
  {
    group: 'Stages',
    label: 'Jurys',
    link: '/jurys',
    module: 'STAGES',
    entityType: 'Jury',
    icon: 'users',
  },
  {
    group: 'Stages',
    label: 'Mentions',
    link: '/mentions',
    module: 'STAGES',
    entityType: 'DefenseMention',
    icon: 'trophy',
  },
  {
    group: 'Évaluations',
    label: 'Toutes les évaluations',
    link: '/evaluations',
    module: 'EXAMENS_NOTES',
    entityType: 'GradeGrid',
    icon: 'chart',
  },
  {
    group: 'Évaluations',
    label: 'Saisie des notes',
    link: '/saisie-notes',
    module: 'EXAMENS_NOTES',
    entityType: 'GradeGrid',
    icon: 'edit',
  },
  {
    group: 'Évaluations',
    label: 'Grilles de notes',
    link: '/grilles-notes',
    module: 'EXAMENS_NOTES',
    entityType: 'GradeGrid',
    icon: 'clipboard',
  },
  {
    group: 'Évaluations',
    label: 'Bulletins',
    link: '/bulletins',
    module: 'EXAMENS_NOTES',
    entityType: 'ReportCard',
    icon: 'file',
  },
  {
    group: 'Finances',
    label: "Compte d'un apprenant",
    link: '/finances',
    module: 'FINANCES',
    entityType: 'StudentFeePlan',
    icon: 'wallet',
  },
  {
    group: 'Finances',
    label: 'Échéances en retard',
    link: '/echeances-retard',
    module: 'FINANCES',
    entityType: 'Installment',
    icon: 'clock',
  },
  {
    group: 'Finances',
    label: 'Frais par niveau',
    link: '/frais',
    module: 'FINANCES',
    entityType: 'FeeSchedule',
    icon: 'file',
  },
  {
    group: 'Finances',
    label: 'Modes de paiement',
    link: '/modes-paiement',
    module: 'FINANCES',
    entityType: 'PaymentMode',
    icon: 'settings',
  },
  {
    group: 'Finances',
    label: 'Tranches de paiement',
    link: '/tranches-paiement',
    module: 'FINANCES',
    entityType: 'PaymentPeriod',
    icon: 'calendar',
  },
  {
    group: 'Honoraires enseignants',
    label: 'États de réalisation',
    link: '/honoraires/etats',
    module: 'FINANCES',
    entityType: 'TeacherStatement',
    icon: 'clipboard',
  },
  {
    group: 'Honoraires enseignants',
    label: 'Heures supplémentaires',
    link: '/honoraires/heures-sup',
    module: 'FINANCES',
    entityType: 'TeacherStatement',
    icon: 'clock',
  },
  {
    group: 'Honoraires enseignants',
    label: 'Paiements du semestre',
    link: '/paiement-enseignants',
    module: 'FINANCES',
    entityType: 'TeacherPayment',
    icon: 'wallet',
  },
  {
    group: 'Campus',
    label: 'Actualités',
    link: '/communication',
    module: 'COMMUNICATION',
    entityType: 'News',
    icon: 'megaphone',
  },
  {
    group: 'Campus',
    label: "Vie de l'établissement",
    link: '/vie-etablissement',
    module: 'VIE_ETABLISSEMENT',
    entityType: 'CanteenMenu',
    icon: 'coffee',
  },
  {
    group: 'Campus',
    label: "Billets d'entrée",
    link: '/services-campus',
    module: 'VIE_ETABLISSEMENT',
    entityType: 'EntryTicket',
    icon: 'check',
  },
  {
    group: 'Campus',
    label: 'Infirmerie',
    link: '/infirmerie',
    module: 'VIE_ETABLISSEMENT',
    entityType: 'InfirmaryVisit',
    icon: 'plus',
  },
  {
    group: 'Campus',
    label: "Contrôle d'accès",
    link: '/controle-acces',
    module: 'VIE_ETABLISSEMENT',
    entityType: 'AccessEvent',
    icon: 'key',
  },
  {
    group: 'Réunions',
    label: 'Mes réunions',
    link: '/reunions',
    module: 'REUNIONS',
    entityType: 'Meeting',
    icon: 'calendar',
    main: true,
    always: true,
  },
  {
    group: 'Réunions',
    label: 'Suivi des actions',
    link: '/reunions-actions',
    module: 'REUNIONS',
    entityType: 'MeetingAction',
    icon: 'check',
    always: true,
  },
  {
    group: 'Réunions',
    label: 'Toutes les réunions',
    link: '/reunions-liste',
    module: 'REUNIONS',
    entityType: 'Meeting',
    icon: 'users',
  },
  {
    group: 'Réunions',
    label: 'Décisions',
    link: '/reunions-decisions',
    module: 'REUNIONS',
    entityType: 'Decision',
    icon: 'flag',
  },
  {
    group: 'Réunions',
    label: 'Pilotage',
    link: '/reunions-pilotage',
    module: 'REUNIONS',
    entityType: 'Meeting',
    icon: 'trend',
  },
  {
    group: 'Réunions',
    label: 'Archives',
    link: '/reunions-archives',
    module: 'REUNIONS',
    entityType: 'Meeting',
    icon: 'inbox',
  },
  {
    group: 'Réunions',
    label: 'Types de réunions',
    link: '/reunions-types',
    module: 'REUNIONS',
    entityType: 'MeetingType',
    icon: 'clipboard',
  },
  {
    group: 'Réunions',
    label: 'Projets structurants',
    link: '/reunions-projets',
    module: 'REUNIONS',
    entityType: 'StructuralProject',
    icon: 'briefcase',
  },
  {
    group: 'Réunions',
    label: 'Étiquettes RAA',
    link: '/reunions-etiquettes',
    module: 'REUNIONS',
    entityType: 'RaaTag',
    icon: 'star',
  },
  {
    group: 'Administration',
    label: 'Années universitaires',
    link: '/parametrage',
    module: 'PARAMETRAGE',
    entityType: 'AcademicYear',
    icon: 'settings',
  },
  {
    group: 'Administration',
    label: 'Salles',
    link: '/salles',
    module: 'PARAMETRAGE',
    entityType: 'Room',
    icon: 'pin',
  },
  {
    group: 'Administration',
    label: 'Départements',
    link: '/departements',
    module: 'PARAMETRAGE',
    entityType: 'Department',
    icon: 'grid',
  },
  {
    group: 'Parcours académique',
    label: 'Cycles',
    link: '/cycles',
    module: 'PARAMETRAGE',
    entityType: 'Cycle',
    icon: 'refresh',
  },
  {
    group: 'Parcours académique',
    label: 'Diplômes',
    link: '/diplomes',
    module: 'PARAMETRAGE',
    entityType: 'Diploma',
    icon: 'cap',
  },
  {
    group: 'Parcours académique',
    label: 'Filières',
    link: '/filieres',
    module: 'PARAMETRAGE',
    entityType: 'Program',
    icon: 'book',
  },
  {
    group: 'Parcours académique',
    label: 'Spécialités',
    link: '/specialites',
    module: 'PARAMETRAGE',
    entityType: 'Specialization',
    icon: 'clipboard',
  },
  {
    group: 'Parcours académique',
    label: "Niveaux d'études",
    link: '/niveaux',
    module: 'PARAMETRAGE',
    entityType: 'StudyLevel',
    icon: 'grid',
  },
  {
    group: "Plan d'études",
    label: 'Matières',
    link: '/matieres',
    module: 'PEDAGOGIE',
    entityType: 'Subject',
    icon: 'book',
  },
  {
    group: "Plan d'études",
    label: 'Unités',
    link: '/unites',
    module: 'PEDAGOGIE',
    entityType: 'TeachingUnit',
    icon: 'grid',
  },
  {
    group: "Plan d'études",
    label: 'Matières des unités',
    link: '/matieres-unites',
    module: 'PEDAGOGIE',
    entityType: 'StudyPlanSubject',
    icon: 'book',
  },
  {
    group: "Plan d'études",
    label: 'Types séances',
    link: '/types-seances',
    module: 'EMPLOIS_DU_TEMPS',
    entityType: 'SessionKind',
    icon: 'clipboard',
  },
  {
    group: 'Administration',
    label: 'Établissement',
    link: '/etablissement',
    module: 'ADMINISTRATION',
    entityType: 'Establishment',
    icon: 'home',
  },
  {
    group: 'Administration',
    label: 'Rôles',
    link: '/roles',
    module: 'ADMINISTRATION',
    entityType: 'Role',
    icon: 'grid',
  },
  {
    group: 'Administration',
    label: 'Utilisateurs',
    link: '/utilisateurs',
    module: 'ADMINISTRATION',
    entityType: 'UserAccount',
    icon: 'user',
  },
];

/** The modules of the back office, in rail order, with their icon. */
const GROUPS: { label: string; icon: IconName }[] = [
  // Daily work first, then the academic structure set up once a year, then the rest.
  { label: 'Accueil', icon: 'home' },
  { label: 'Étudiant', icon: 'user' },
  { label: 'Scolarité', icon: 'users' },
  { label: 'Emploi du temps', icon: 'calendar' },
  { label: 'Examens', icon: 'cap' },
  { label: 'Stages', icon: 'briefcase' },
  { label: 'Évaluations', icon: 'chart' },
  { label: 'Parcours académique', icon: 'clipboard' },
  { label: "Plan d'études", icon: 'book' },
  { label: 'Ressources humaines', icon: 'briefcase' },
  { label: 'Finances', icon: 'wallet' },
  { label: 'Honoraires enseignants', icon: 'briefcase' },
  { label: 'Campus', icon: 'coffee' },
  { label: 'Réunions', icon: 'users' },
  { label: 'Administration', icon: 'settings' },
];

/**
 * The menu, by module: only the screens the user's roles allow, plus the home everyone has (messages and
 * notifications are in the top bar). A module with no allowed screen is left out of the rail.
 */
export function buildNavGroups(can: Can, visible: Visible = () => true, shown: Shown = () => true): NavGroup[] {
  const home: NavItem[] = [{ label: 'Tableau de bord', link: '/', icon: 'home', main: true }];
  // A screen shows when its module is visible for the role, the role does not hide the section AND the role may read
  // what the screen lists.
  const allowed = SCREENS.filter(
    (screen) =>
      visible(screen.module) &&
      shown(screen.link) &&
      (screen.always || [screen.entityType, ...(screen.orEntityTypes ?? [])].some((type) => can(type, 'READ'))),
  );
  return GROUPS.map((group) => ({
    ...group,
    items:
      group.label === 'Accueil'
        ? home
        : allowed
            .filter((screen) => screen.group === group.label)
            .map(({ label, link, icon, main }) => ({ label, link, icon, main })),
  })).filter((group) => group.items.length > 0);
}

/** The module of a screen of the menu (its link), or null for the home and unknown links. */
export function moduleOfScreen(link: string): AppModule | null {
  return SCREENS.find((screen) => screen.link === link)?.module ?? null;
}

/** The sections of a module, in menu order, for the role editor (each can be hidden for a role). */
export function sectionsOf(module: AppModule): { label: string; link: string; group: string; entityType: string }[] {
  return SCREENS.filter((screen) => screen.module === module).map(({ label, link, group, entityType }) => ({
    label,
    link,
    group,
    entityType,
  }));
}

/** The menu section a page belongs to: its own link, or the section it opens from ('/honoraires/etats/…'). */
export function sectionOfUrl(url: string): string | null {
  const path = url.split(/[?#]/)[0];
  return SCREENS.find((screen) => path === screen.link || path.startsWith(screen.link + '/'))?.link ?? null;
}

/** The same menu as one list (tests, shortcuts). */
export function buildNav(can: Can, visible: Visible = () => true, shown: Shown = () => true): NavItem[] {
  return buildNavGroups(can, visible, shown).flatMap((group) => group.items);
}

/** True when the roles of the user do not hide the section of the page. */
function sectionAllowed(session: SessionService, url: string): boolean {
  const section = sectionOfUrl(url);
  return section === null || session.isSectionVisible(section);
}

/** Route guard: sends the user back to the dashboard when their roles do not allow the screen or hide it. */
export function requirePermission(entityType: string, operation: Operation): CanActivateFn {
  return (_route, state) => {
    const session = inject(SessionService);
    return (session.can(entityType, operation) && sectionAllowed(session, state.url)) || inject(Router).parseUrl('/');
  };
}

/** Route guard: opens the screen when the role may read at least one of the entities and does not hide it. */
export function requireAnyPermission(entityTypes: string[], operation: Operation): CanActivateFn {
  return (_route, state) => {
    const session = inject(SessionService);
    const allowed = entityTypes.some((type) => session.can(type, operation)) && sectionAllowed(session, state.url);
    return allowed || inject(Router).parseUrl('/');
  };
}
