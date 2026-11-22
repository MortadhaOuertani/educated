import { DocumentRequestStatus, StudentStatus } from './models';

/** French labels and badge colours shown in the portals. */

export const DOCUMENT_STATUS: Record<DocumentRequestStatus, { label: string; badge: string }> = {
  SUBMITTED: { label: 'Déposée', badge: 'badge-info' },
  IN_PROGRESS: { label: 'En traitement', badge: 'badge-warning' },
  DONE: { label: 'Traitée', badge: 'badge-success' },
  REJECTED: { label: 'Refusée', badge: 'badge-danger' },
};

export const STUDENT_STATUS: Record<StudentStatus, string> = {
  ACTIVE: 'Actif',
  SUSPENDED: 'Suspendu',
  EXCLUDED: 'Exclu',
  GRADUATED: 'Diplômé',
  WITHDRAWN: 'Abandon',
};

export const DOCUMENT_LANGUAGE: Record<'FR' | 'EN' | 'AR', string> = {
  FR: 'français',
  EN: 'anglais',
  AR: 'arabe',
};

/** Kind of session in a timetable. */
export const SESSION_TYPE: Record<string, string> = {
  LECTURE: 'Cours',
  TUTORIAL: 'TD',
  LAB: 'TP',
  PROJECT: 'Projet',
};

/** Kind of graded work. */
export const ASSESSMENT_TYPE: Record<string, string> = {
  EXAM: 'Examen',
  TEST: 'Contrôle continu',
  SUPERVISED_TEST: 'Devoir surveillé',
  PRACTICAL: 'TP noté',
  PROJECT: 'Projet',
  ORAL: 'Oral',
  PFE: 'PFE',
};

/** Step of a grade grid. */
export const GRID_STATUS: Record<string, { label: string; badge: string }> = {
  OPEN: { label: 'À remplir', badge: 'badge-info' },
  IN_PROGRESS: { label: 'En cours de saisie', badge: 'badge-warning' },
  CONFIRMED: { label: 'Confirmée', badge: 'badge-success' },
  PUBLISHED: { label: 'Publiée', badge: 'badge-success' },
};

/** Steps of an internship. */
export const INTERNSHIP_STATUS: Record<string, string> = {
  PENDING_APPROVAL: 'En attente de validation',
  APPROVED: 'Approuvé',
  REFUSED: 'Refusé',
  DEFENSE_REQUESTED: 'Soutenance demandée',
  AUTHORIZED_BY_SUPERVISOR: "Autorisé par l'encadrant",
  AUTHORIZED_TO_DEFEND: 'Autorisé à soutenir',
  DEFENDED: 'Soutenu',
  VALIDATED: 'Stage validé',
};

export const JURY_ROLE: Record<string, string> = {
  PRESIDENT: 'Président',
  REPORTER: 'Rapporteur',
  MEMBER: 'Membre',
  SUPERVISOR: 'Encadrant',
};

export const EMPLOYMENT_TYPE: Record<string, string> = {
  PERMANENT: 'Permanent',
  CONTRACT: 'Contractuel',
  VISITING: 'Vacataire',
};

/** Status of a timetable, a news item or a teacher payment. */
export const PUBLICATION_STATUS: Record<string, string> = {
  DRAFT: 'Brouillon',
  PUBLISHED: 'Publié',
  ARCHIVED: 'Archivé',
  PENDING: 'À payer',
  PAID: 'Payé',
  CANCELLED: 'Annulé',
  ACTIVE: 'Active',
  INACTIVE: 'Inactive',
};

export const ENROLLMENT_STATUS: Record<string, string> = {
  PENDING: 'En attente',
  ENROLLED: 'Inscrit',
  CANCELLED: 'Annulée',
  TRANSFERRED_OUT: 'Changement de classe',
};
