import { StatementSummary } from '@edu/core';
import { amountText, csvOf, isIdle, rowOf, sortValue } from './statements.model';

function summary(over: Partial<StatementSummary> = {}): StatementSummary {
  return {
    teacherId: 't1',
    teacherName: 'GHARBI Sonia',
    employeeNumber: 'ENS-0002',
    gradeLabel: 'Assistant',
    permanent: false,
    year: 2026,
    month: 11,
    status: 'OPEN',
    teachingAmount: 0,
    invigilationAmount: 0,
    internshipAmount: 0,
    totalAmount: 0,
    plannedSessions: 0,
    claims: 0,
    teacherApprovedAt: null,
    directionApprovedAt: null,
    payment: null,
    paidAt: null,
    paidAmount: 0,
    countedHours: 0,
    invigilations: 0,
    pfeStudents: 0,
    juries: 0,
    paidHours: 0,
    invigilationHours: 0,
    supervisionAmount: 0,
    presidentAmount: 0,
    memberAmount: 0,
    reporterAmount: 0,
    presidents: 0,
    members: 0,
    reporters: 0,
    claimComment: null,
    reminderSentAt: null,
    ...over,
  };
}

describe('statements list', () => {
  it('writes amounts with three decimals, spaced thousands and a decimal comma', () => {
    expect(amountText(1215)).toBe('1 215,000');
    expect(amountText(87.5)).toBe('87,500');
    expect(amountText(0)).toBe('0,000');
  });

  it('leaves out a month nobody worked or acted on', () => {
    expect(isIdle(summary())).toBe(true);
    expect(isIdle(summary({ plannedSessions: 2 }))).toBe(false);
    expect(isIdle(summary({ status: 'TEACHER_APPROVED' }))).toBe(false);
    expect(isIdle(summary({ juries: 1 }))).toBe(false);
  });

  it('splits a month into its fee columns and approvals', () => {
    const row = rowOf(
      summary({
        status: 'TEACHER_APPROVED',
        teachingAmount: 300,
        supervisionAmount: 150,
        presidentAmount: 50,
        reporterAmount: 30,
      }),
    );
    expect(row.key).toBe('t1|2026-11');
    expect(row.amounts).toEqual({ teach: 300, surv: 0, stage: 150, jm: 0, jp: 50, jr: 30 });
    expect(row.has.teach).toBe(true);
    expect(row.has.surv).toBe(false);
    // Work included in the salary still counts as work of that kind.
    expect(rowOf(summary({ plannedSessions: 4 })).has.teach).toBe(true);
    expect(rowOf(summary({ members: 1 })).has.jm).toBe(true);
    expect(row.ensOk).toBe(true);
    expect(row.dirOk).toBe(false);
    expect(sortValue(row, 'jp')).toBe(50);
    expect(sortValue(row, 'ens')).toBe(1);
  });

  it('exports the états for a spreadsheet', () => {
    const csv = csvOf([rowOf(summary({ teacherName: 'BEN; SALAH', totalAmount: 90.5, status: 'APPROVED' }))]);
    const [head, line] = csv.split('\r\n');
    expect(head.startsWith('Matricule;Enseignant;Grade')).toBe(true);
    expect(line).toContain('"BEN; SALAH"');
    expect(line).toContain('90,500');
    expect(line.endsWith('Approuvé')).toBe(true);
  });
});
