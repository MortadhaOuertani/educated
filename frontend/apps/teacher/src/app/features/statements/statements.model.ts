import { StatementStatus } from '@edu/core';

/** A month already answered or approved (GET /teacher/statements). */
export interface MonthState {
  year: number;
  month: number;
  status: StatementStatus;
  claims: number;
}

/** A line the teacher flags, keyed "TEACHING:<id>" or "INVIGILATION:<id>". */
export type FlagKey = `${'TEACHING' | 'INVIGILATION'}:${string}`;

/** The claim lines to send, from the flagged lines and their comments. */
export function claimLines(flags: Record<string, string>): { kind: string; sourceId: string; comment: string }[] {
  return Object.entries(flags).map(([key, comment]) => {
    const [kind, sourceId] = key.split(':');
    return { kind, sourceId, comment: comment.trim() };
  });
}

/** What the teacher can do with the month, in one sentence. */
export function statusHelp(status: StatementStatus, started = true): string {
  switch (status) {
    case 'OPEN':
      if (!started) {
        return "Ce mois n'a pas encore commencé : vous le vérifierez une fois votre travail fait.";
      }
      return 'Vérifiez vos séances et surveillances : validez le mois, ou signalez les lignes fausses.';
    case 'CLAIMED':
      return "Votre réclamation est envoyée. L'administration corrige et vous renverra le mois à vérifier.";
    case 'TEACHER_APPROVED':
      return 'Vous avez approuvé ce mois. Il attend la direction : vous pouvez encore le désapprouver.';
    case 'APPROVED':
      return 'Mois approuvé par la direction : il sera payé avec le semestre.';
  }
}
