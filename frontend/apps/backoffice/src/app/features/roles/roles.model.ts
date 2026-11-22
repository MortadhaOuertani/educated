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
