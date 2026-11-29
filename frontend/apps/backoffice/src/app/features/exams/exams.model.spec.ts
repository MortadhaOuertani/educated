import { Grid, GradeRow, cellProblem, changesOf, isComplete, sheetOf } from './exams.model';

const row = (studentId: string, score: number | null, reason: string | null = null): GradeRow => ({
  studentId,
  matricule: null,
  fullName: studentId,
  score,
  reason,
});
const grid = (id: string, rows: GradeRow[]): Grid => ({
  id,
  subjectName: 'Algèbre',
  assessmentType: 'EXAM',
  status: 'IN_PROGRESS',
  maxScore: 20,
  rows,
});

describe('grade sheet', () => {
  const grids = [grid('g1', [row('b', 12), row('a', null)]), grid('g2', [row('a', null, 'EXEMPTED')])];

  it('puts the grids side by side, a line per student in order', () => {
    const lines = sheetOf(grids);
    expect(lines.map((l) => l.studentId)).toEqual(['a', 'b']);
    expect(lines[1].cells[1]).toBeNull();
    expect(lines.map(isComplete)).toEqual([false, true]);
  });

  it('sends only what changed, a cleared cell included', () => {
    const lines = sheetOf(grids);
    const cells = lines.map((l) => l.cells[0]);
    expect(changesOf(grids[0], cells)).toEqual([]);
    (cells[0] as GradeRow).score = 9;
    (cells[1] as GradeRow).score = null;
    expect(changesOf(grids[0], cells)).toEqual([
      { studentId: 'a', score: 9, reason: null },
      { studentId: 'b', score: null, reason: null },
    ]);
  });

  it('refuses a score out of range, or a score with a reason', () => {
    expect(cellProblem({ score: 21, reason: null }, 20)).toContain('entre 0 et 20');
    expect(cellProblem({ score: 10, reason: 'FRAUD' }, 20)).toContain('pas les deux');
    expect(cellProblem({ score: null, reason: null }, 20)).toBeNull();
  });
});
