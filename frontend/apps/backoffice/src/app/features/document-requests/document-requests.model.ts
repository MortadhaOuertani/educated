import { DocumentRequestStatus } from '@edu/core';

/** The next statuses a request may take (same rule as the backend). */
export function nextStatuses(status: DocumentRequestStatus): DocumentRequestStatus[] {
  switch (status) {
    case 'SUBMITTED':
      return ['IN_PROGRESS', 'REJECTED'];
    case 'IN_PROGRESS':
      return ['DONE', 'REJECTED'];
    default:
      return [];
  }
}

export const ACTION_LABELS: Record<DocumentRequestStatus, string> = {
  SUBMITTED: '',
  IN_PROGRESS: 'Prendre en charge',
  DONE: 'Marquer traitée',
  REJECTED: 'Refuser',
};
