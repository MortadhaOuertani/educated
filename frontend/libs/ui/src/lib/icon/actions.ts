import { IconName } from './icon.component';

/**
 * The one icon, word and colour of each action, the same on every screen. Lists show them with <edu-row-actions>;
 * a button elsewhere takes its icon from here: `<edu-icon [name]="actionIcons.edit" />`.
 */
export const actionIcons = {
  view: 'eye',
  edit: 'edit',
  delete: 'trash',
  add: 'plus',
  publish: 'send',
  unpublish: 'eye-off',
  activate: 'power',
  deactivate: 'ban',
  approve: 'approve',
  refuse: 'refuse',
  undo: 'undo',
  open: 'unlock',
  close: 'lock',
  current: 'star',
  duplicate: 'copy',
  export: 'download',
  password: 'key',
  roles: 'shield',
  move: 'refresh',
  remind: 'bell',
  pay: 'wallet',
  grade: 'chart',
  assign: 'users',
  status: 'flag',
} as const satisfies Record<string, IconName>;

export type ActionName = keyof typeof actionIcons;

/** The French word of each action (tooltip, and text of the buttons that have one). */
export const actionLabels: Record<ActionName, string> = {
  view: 'Voir',
  edit: 'Modifier',
  delete: 'Supprimer',
  add: 'Ajouter',
  publish: 'Publier',
  unpublish: 'Dépublier',
  activate: 'Activer',
  deactivate: 'Désactiver',
  approve: 'Valider',
  refuse: 'Refuser',
  undo: 'Annuler',
  open: 'Rouvrir',
  close: 'Clôturer',
  current: 'Définir comme année en cours',
  duplicate: 'Dupliquer',
  export: 'Exporter',
  password: 'Réinitialiser le mot de passe',
  roles: 'Rôles',
  move: 'Changer de classe',
  remind: 'Relancer',
  pay: 'Payer',
  grade: 'Noter',
  assign: 'Affecter',
  status: 'Changer le statut',
};

/** What an action does to the record, shown by its colour. */
export type ActionTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger';

export const actionTones: Record<ActionName, ActionTone> = {
  view: 'neutral',
  edit: 'primary',
  delete: 'danger',
  add: 'primary',
  publish: 'success',
  unpublish: 'warning',
  activate: 'success',
  deactivate: 'warning',
  approve: 'success',
  refuse: 'danger',
  undo: 'warning',
  open: 'success',
  close: 'warning',
  current: 'primary',
  duplicate: 'neutral',
  export: 'neutral',
  password: 'neutral',
  roles: 'neutral',
  move: 'neutral',
  remind: 'warning',
  pay: 'success',
  grade: 'primary',
  assign: 'primary',
  status: 'neutral',
};

/** One action of a record. `off` keeps it in its place but disabled, and says why. */
export interface RowAction {
  kind: ActionName;
  /** Another word than the action's own ("Confirmer" for approve). */
  label?: string;
  /** Opens a page instead of running something. */
  link?: string | unknown[];
  run?: () => void;
  off?: string | null;
}
