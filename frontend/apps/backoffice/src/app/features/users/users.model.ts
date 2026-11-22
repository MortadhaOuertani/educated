import { RoleSummary, UserAccount } from '@edu/core';

export interface UserDetail {
  user: UserAccount;
  roles: RoleSummary[];
}
