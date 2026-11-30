import { claimLines, statusHelp } from './statements.model';

describe('my monthly statements', () => {
  it('turns the flagged lines into claims', () => {
    expect(claimLines({ 'TEACHING:s1': ' Séance de 2 h ', 'INVIGILATION:i1': 'Pas surveillé' })).toEqual([
      { kind: 'TEACHING', sourceId: 's1', comment: 'Séance de 2 h' },
      { kind: 'INVIGILATION', sourceId: 'i1', comment: 'Pas surveillé' },
    ]);
  });

  it('tells the teacher what to do with the month', () => {
    expect(statusHelp('OPEN')).toContain('validez');
    expect(statusHelp('APPROVED')).toContain('payé');
  });

  it('says when a month has not started yet', () => {
    expect(statusHelp('OPEN', false)).toContain('pas encore commencé');
  });
});
