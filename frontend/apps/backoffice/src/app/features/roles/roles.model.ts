import { AppModule, PermissionPolicy, RoleDetail, TypeRule } from '@edu/core';

export const POLICY_LABELS: Record<PermissionPolicy, string> = {
  DENY_ALL_BY_DEFAULT: 'Tout refuser par défaut',
  READ_ONLY_ALL_BY_DEFAULT: 'Lecture seule par défaut',
  ALLOW_ALL_BY_DEFAULT: 'Tout autoriser par défaut',
};

export const MODULE_LABELS: Record<AppModule, string> = {
  SCOLARITE: 'Scolarité',
  PEDAGOGIE: 'Pédagogie',
  EMPLOIS_DU_TEMPS: 'Emplois du temps',
  EXAMENS_NOTES: 'Examens et évaluations',
  STAGES: 'Stages',
  FINANCES: 'Finances',
  VIE_ETABLISSEMENT: "Vie de l'établissement",
  COMMUNICATION: 'Communication',
  REUNIONS: 'Réunions',
  PARAMETRAGE: 'Paramétrage',
  ADMINISTRATION: 'Administration',
};

export const STATE_LABELS: Record<string, string> = {
  INHERIT: 'Hérité',
  ALLOW: 'Autorisé',
  DENY: 'Refusé',
};

export const CHANGE_TYPE: Record<string, string> = {
  CREATE_ROLE: 'Création du rôle',
  CHANGE_POLICY: 'Changement de politique',
  GRANT_ADMINISTRATIVE: 'Droits administratifs',
  GRANT_CAN_EDIT_MODEL: 'Modification du modèle',
  ASSIGN_ROLE: "Attribution d'un rôle",
  DELETE_ROLE: 'Suppression du rôle',
};

/** A pending change of a sensitive setting, approved by a second Super Admin. */
export interface ChangeRequest {
  id: string;
  roleName: string;
  changeType: string;
  payloadJson: string | null;
  status: string;
  requestedAt: string;
}

/** The editable copy of a role's layers, as the PUT /roles/{id}/layers body expects them. */
export interface LayersForm {
  description: string;
  visibleModules: AppModule[];
  typePermissions: TypeRule[];
  deniedActions: string;
  /** The menu sections (their link) the role hides, kept as navigation rules set to « Refusé ». */
  hiddenSections: string[];
}

export function layersFormOf(detail: RoleDetail): LayersForm {
  return {
    description: detail.role.description ?? '',
    visibleModules: [...detail.visibleModules],
    typePermissions: detail.typePermissions.map((rule) => ({ ...rule })),
    deniedActions: detail.deniedActions.join(', '),
    hiddenSections: detail.navigationPermissions.filter((n) => n.navigate === 'DENY').map((n) => n.itemPath),
  };
}

/** The navigation rules to save: one « Refusé » rule per hidden section. */
export function navigationRulesOf(form: LayersForm): { itemPath: string; navigate: string }[] {
  return form.hiddenSections.map((itemPath) => ({ itemPath, navigate: 'DENY' }));
}

/** "Payer, Publier" → ['Payer', 'Publier'] (empty items dropped). */
export function splitActions(text: string): string[] {
  return text
    .split(',')
    .map((a) => a.trim())
    .filter((a) => a !== '');
}

export function emptyRule(targetType: string): TypeRule {
  return { targetType, read: 'INHERIT', write: 'INHERIT', create: 'INHERIT', delete: 'INHERIT', navigate: 'INHERIT' };
}

/**
 * Every object the backend checks rights on, grouped by module, with the name staff know it by.
 * The codes are the backend's entity names (see @perm.can in the controllers).
 */
export const ENTITY_GROUPS: { module: string; appModule: AppModule; entities: { code: string; label: string }[] }[] = [
  {
    module: 'Scolarité',
    appModule: 'SCOLARITE',
    entities: [
      { code: 'Student', label: 'Apprenants' },
      { code: 'Guardian', label: 'Responsables (parents)' },
      { code: 'StudentGuardian', label: 'Liens apprenant – responsable' },
      { code: 'Kinship', label: 'Liens de parenté' },
      { code: 'PreRegistrationRequest', label: 'Préinscriptions' },
      { code: 'Enrollment', label: 'Inscriptions' },
      { code: 'ClassAssignment', label: 'Affectations aux classes' },
      { code: 'Sanction', label: 'Sanctions' },
      { code: 'DocumentRequest', label: 'Demandes de documents' },
      { code: 'DocumentType', label: 'Types de documents' },
    ],
  },
  {
    module: 'Pédagogie',
    appModule: 'PEDAGOGIE',
    entities: [
      { code: 'Teacher', label: 'Enseignants' },
      { code: 'TeacherGrade', label: 'Grades des enseignants' },
      { code: 'TeacherWorkload', label: 'Charges horaires' },
      { code: 'Subject', label: 'Matières' },
      { code: 'StudyPlan', label: "Plans d'étude" },
      { code: 'TeachingUnit', label: 'Unités' },
      { code: 'StudyPlanSubject', label: 'Matières des unités' },
      { code: 'MakeUpRequest', label: 'Demandes de rattrapage' },
    ],
  },
  {
    module: 'Emplois du temps',
    appModule: 'EMPLOIS_DU_TEMPS',
    entities: [
      { code: 'Timetable', label: 'Emplois du temps' },
      { code: 'TeachingAssignment', label: 'Affectations enseignants/classes (qui enseigne quoi)' },
      { code: 'TimeSlotTemplate', label: 'Créneaux horaires' },
      { code: 'SessionKind', label: 'Types séances' },
      { code: 'SessionOccurrence', label: 'Séances (annulation, contrôle des créneaux)' },
      { code: 'CalendarClosure', label: 'Calendrier universitaire (jours fériés, vacances)' },
    ],
  },
  {
    module: 'Assiduité',
    appModule: 'SCOLARITE',
    entities: [
      { code: 'AttendanceSheet', label: "Fiches d'appel" },
      { code: 'AttendanceRecord', label: 'Présences des apprenants' },
      { code: 'AttendancePolicy', label: "Règles d'absences" },
      { code: 'StudentAbsenceRequest', label: "Justificatifs d'absence" },
      { code: 'TeacherAttendance', label: 'Heures des enseignants' },
    ],
  },
  {
    module: 'Examens',
    appModule: 'EXAMENS_NOTES',
    entities: [
      { code: 'ExamSession', label: "Sessions d'examens" },
      { code: 'Exam', label: 'Épreuves' },
    ],
  },
  {
    module: 'Évaluations',
    appModule: 'EXAMENS_NOTES',
    entities: [
      { code: 'GradeGrid', label: 'Évaluations et grilles de notes' },
      { code: 'GradeEntry', label: 'Saisie des notes' },
      { code: 'ReportCard', label: 'Bulletins' },
    ],
  },
  {
    module: 'Stages',
    appModule: 'STAGES',
    entities: [
      { code: 'Internship', label: 'Demandes de stage' },
      { code: 'InternshipCampaign', label: 'Sessions de demande' },
      { code: 'InternshipNature', label: 'Types de stage' },
      { code: 'Company', label: 'Entreprises' },
      { code: 'Jury', label: 'Jurys' },
      { code: 'DefenseSession', label: 'Sessions de soutenance' },
      { code: 'Defense', label: 'Soutenances' },
      { code: 'DefenseMention', label: 'Mentions' },
    ],
  },
  {
    module: 'Finances',
    appModule: 'FINANCES',
    entities: [
      { code: 'FeeSchedule', label: 'Frais par niveau' },
      { code: 'PaymentMode', label: 'Modes de paiement' },
      { code: 'PaymentPeriod', label: 'Tranches de paiement' },
      { code: 'StudentFeePlan', label: "Comptes des apprenants (plans de paiement)" },
      { code: 'Installment', label: 'Échéances' },
      { code: 'Payment', label: 'Paiements' },
      { code: 'PaymentReminder', label: 'Relances' },
      { code: 'TeacherStatement', label: 'États de réalisation et heures supplémentaires' },
      { code: 'TeacherPayment', label: 'Paiements des enseignants (semestre)' },
    ],
  },
  {
    module: "Vie de l'établissement",
    appModule: 'VIE_ETABLISSEMENT',
    entities: [
      { code: 'Survey', label: 'Sondages' },
      { code: 'CanteenMenu', label: 'Menus de la cantine' },
      { code: 'InfirmaryVisit', label: 'Infirmerie' },
      { code: 'EntryTicket', label: "Billets d'entrée" },
      { code: 'AccessPoint', label: "Points d'accès" },
      { code: 'AccessEvent', label: 'Passages (contrôle des accès)' },
    ],
  },
  {
    module: 'Communication',
    appModule: 'COMMUNICATION',
    entities: [
      { code: 'Message', label: 'Messages' },
      { code: 'News', label: 'Actualités' },
    ],
  },
  {
    module: 'Réunions',
    appModule: 'REUNIONS',
    entities: [
      { code: 'Meeting', label: 'Réunions (toutes, pilotage, archives)' },
      { code: 'MeetingMinutes', label: 'Comptes rendus (validation, publication)' },
      { code: 'Decision', label: 'Décisions' },
      { code: 'MeetingAction', label: 'Actions (toutes)' },
      { code: 'MeetingType', label: 'Types de réunions' },
      { code: 'StructuralProject', label: 'Projets structurants' },
      { code: 'RaaTag', label: 'Étiquettes RAA' },
    ],
  },
  {
    module: 'Paramétrage',
    appModule: 'PARAMETRAGE',
    entities: [
      { code: 'AcademicYear', label: 'Années et semestres' },
      { code: 'Cycle', label: 'Cycles' },
      { code: 'Diploma', label: 'Diplômes' },
      { code: 'Program', label: 'Filières' },
      { code: 'Specialization', label: 'Spécialités' },
      { code: 'StudyLevel', label: "Niveaux d'étude" },
      { code: 'SchoolClass', label: 'Classes' },
      { code: 'Room', label: 'Salles' },
      { code: 'Department', label: 'Départements' },
    ],
  },
  {
    module: 'Administration',
    appModule: 'ADMINISTRATION',
    entities: [
      { code: 'Establishment', label: 'Établissement (nom, logo)' },
      { code: 'UserAccount', label: 'Utilisateurs' },
      { code: 'Role', label: 'Rôles' },
      { code: 'RoleChangeRequest', label: 'Demandes de changement de rôle' },
    ],
  },
];

/** The actions a role can be denied (the buttons that run them are hidden). */
export const DENIABLE_ACTIONS = ['Payer', 'Annuler paiements'];

export type Right = 'read' | 'write' | 'create' | 'delete';

export const RIGHT_LABELS: Record<Right, string> = {
  read: 'Voir',
  write: 'Modifier, activer, publier',
  create: 'Créer',
  delete: 'Supprimer',
};

/** A copy of the rules with one right changed; an object whose rights are all inherited has no rule. */
export function withRight(rules: TypeRule[], code: string, right: Right, state: string): TypeRule[] {
  const before = rules.find((r) => r.targetType === code) ?? emptyRule(code);
  const after = { ...before, [right]: state, ...(right === 'read' ? { navigate: state } : {}) };
  const others = rules.filter((r) => r.targetType !== code);
  const inherited = [after.read, after.write, after.create, after.delete, after.navigate].every((s) => s === 'INHERIT');
  return inherited ? others : [...others, after];
}

/** The objects of a module (Assiduité counts as Scolarité, like in the menu). */
export function entitiesOf(module: AppModule): string[] {
  return ENTITY_GROUPS.filter((g) => g.appModule === module).flatMap((g) => g.entities.map((e) => e.code));
}

/** The module an object belongs to, or null when it is not in the catalogue. */
export function moduleOf(code: string): AppModule | null {
  return ENTITY_GROUPS.find((g) => g.entities.some((e) => e.code === code))?.appModule ?? null;
}

/**
 * What the screens of a module also read in other modules (a student found by matricule in Finances, the classes
 * and rooms in the timetables…). Checking the module gives these reads too, so its screens are not left half empty.
 */
export const RELATED_READS: Partial<Record<AppModule, string[]>> = {
  SCOLARITE: ['AcademicYear', 'SchoolClass', 'StudyLevel'],
  PEDAGOGIE: ['AcademicYear', 'SchoolClass', 'StudyLevel', 'Room', 'TeachingAssignment'],
  EMPLOIS_DU_TEMPS: ['AcademicYear', 'SchoolClass', 'StudyLevel', 'Room', 'Teacher', 'Subject'],
  EXAMENS_NOTES: ['AcademicYear', 'SchoolClass', 'Room', 'Teacher', 'TeachingAssignment'],
  STAGES: ['AcademicYear', 'Student', 'Teacher', 'Room'],
  FINANCES: ['AcademicYear', 'Student', 'StudyLevel', 'Teacher'],
  VIE_ETABLISSEMENT: ['Student'],
  COMMUNICATION: ['AcademicYear', 'SchoolClass'],
  REUNIONS: ['AcademicYear', 'Room', 'Teacher'],
};

/** True when a right only lets the role read and open the object (what checking a module adds). */
export function isPlainRead(rule: TypeRule): boolean {
  return rule.read === 'ALLOW' && rule.write === 'INHERIT' && rule.create === 'INHERIT' && rule.delete === 'INHERIT';
}

/** A new right that lets the role see an object: read and open it, the rest left to the default policy. */
export function readRule(targetType: string): TypeRule {
  return { ...emptyRule(targetType), read: 'ALLOW', navigate: 'ALLOW' };
}

/** The French name of an entity code, or the code itself when it is not in the catalogue. */
export function entityLabel(code: string): string {
  for (const group of ENTITY_GROUPS) {
    const found = group.entities.find((e) => e.code === code);
    if (found) {
      return found.label;
    }
  }
  return code;
}
