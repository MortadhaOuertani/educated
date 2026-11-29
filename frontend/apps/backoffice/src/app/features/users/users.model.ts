import { RoleSummary, UserAccount } from '@edu/core';

export interface UserDetail {
  user: UserAccount;
  roles: RoleSummary[];
}

/** Answer of POST /api/administration/users: the account, its first password (shown once), a pending role request. */
export interface CreatedUser {
  user: UserAccount;
  temporaryPassword: string;
  pendingRole: { id: string; roleName: string } | null;
}

/** A teacher or student a new account can be linked to; a student brings the name and e-mail already known. */
export interface PersonOption {
  id: string;
  label: string;
  firstName?: string;
  lastName?: string;
  email?: string | null;
}
