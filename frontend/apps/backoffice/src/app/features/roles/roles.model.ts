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
  EXAMENS_NOTES: 'Examens et notes',
  STAGES: 'Stages',
  FINANCES: 'Finances',
  VIE_ETABLISSEMENT: "Vie de l'établissement",
  COMMUNICATION: 'Communication',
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
}

export function layersFormOf(detail: RoleDetail): LayersForm {
  return {
    description: detail.role.description ?? '',
    visibleModules: [...detail.visibleModules],
    typePermissions: detail.typePermissions.map((rule) => ({ ...rule })),
    deniedActions: detail.deniedActions.join(', '),
  };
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
export const ENTITY_GROUPS: { module: string; entities: { code: string; label: string }[] }[] = [
  {
    module: 'Scolarité',
    entities: [
      { code: 'Student', label: 'Apprenants' },
      { code: 'Guardian', label: 'Responsables (parents)' },
      { code: 'StudentGuardian', label: 'Liens apprenant – responsable' },
      { code: 'Kinship', label: 'Liens de parenté' },
      { code: 'Enrollment', label: 'Inscriptions' },
      { code: 'ClassAssignment', label: 'Affectations aux classes' },
      { code: 'Sanction', label: 'Sanctions' },
      { code: 'DocumentRequest', label: 'Demandes de documents' },
    ],
  },
  {
    module: 'Pédagogie',
    entities: [
      { code: 'Teacher', label: 'Enseignants' },
      { code: 'TeacherGrade', label: 'Grades des enseignants' },
      { code: 'TeacherWorkload', label: 'Charges horaires' },
      { code: 'TeachingAssignment', label: 'Affectations des cours (qui enseigne quoi)' },
      { code: 'Subject', label: 'Matières' },
      { code: 'StudyPlan', label: "Plans d'étude" },
      { code: 'MakeUpRequest', label: 'Demandes de rattrapage' },
    ],
  },
  {
    module: 'Emplois du temps',
    entities: [
      { code: 'Timetable', label: 'Emplois du temps' },
      { code: 'TimeSlotTemplate', label: 'Créneaux horaires' },
      { code: 'SessionOccurrence', label: 'Séances (annulation)' },
    ],
  },
  {
    module: 'Assiduité',
    entities: [
      { code: 'AttendanceSheet', label: "Fiches d'appel" },
      { code: 'AttendanceRecord', label: 'Présences des apprenants' },
      { code: 'AttendancePolicy', label: "Règles d'absences" },
      { code: 'StudentAbsenceRequest', label: "Justificatifs d'absence" },
      { code: 'TeacherAttendance', label: 'Heures des enseignants' },
    ],
  },
  {
    module: 'Examens et notes',
    entities: [
      { code: 'ExamSession', label: "Sessions d'examens" },
      { code: 'Exam', label: 'Épreuves' },
      { code: 'GradeGrid', label: 'Grilles de notes' },
      { code: 'ReportCard', label: 'Bulletins' },
    ],
  },
  {
    module: 'Stages',
    entities: [
      { code: 'Internship', label: 'Stages' },
      { code: 'InternshipNature', label: 'Natures de stage' },
      { code: 'Company', label: 'Entreprises' },
      { code: 'Jury', label: 'Jurys' },
      { code: 'DefenseSession', label: 'Sessions de soutenance' },
      { code: 'Defense', label: 'Soutenances' },
    ],
  },
  {
    module: 'Finances',
    entities: [
      { code: 'FeeSchedule', label: 'Tarifs' },
      { code: 'StudentFeePlan', label: 'Plans de paiement' },
      { code: 'Installment', label: 'Échéances' },
      { code: 'Payment', label: 'Paiements' },
      { code: 'PaymentReminder', label: 'Relances' },
      { code: 'TeacherPayment', label: 'Paiement des enseignants' },
    ],
  },
  {
    module: "Vie de l'établissement",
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
    entities: [
      { code: 'Message', label: 'Messages' },
      { code: 'News', label: 'Actualités' },
    ],
  },
  {
    module: 'Paramétrage',
    entities: [
      { code: 'AcademicYear', label: 'Années et semestres' },
      { code: 'Cycle', label: 'Cycles' },
      { code: 'Program', label: 'Filières' },
      { code: 'StudyLevel', label: "Niveaux d'étude" },
      { code: 'SchoolClass', label: 'Classes' },
      { code: 'Room', label: 'Salles' },
    ],
  },
  {
    module: 'Administration',
    entities: [
      { code: 'UserAccount', label: 'Utilisateurs' },
      { code: 'Role', label: 'Rôles' },
      { code: 'RoleChangeRequest', label: 'Demandes de changement de rôle' },
    ],
  },
];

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
