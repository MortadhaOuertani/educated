export interface Grid {
  id: string;
  recordNumber?: number;
  schoolClassId?: string;
  classCode?: string | null;
  academicPeriodId?: string;
  subjectName: string;
  assessmentType: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'CONFIRMED' | 'PUBLISHED';
  maxScore: number;
  rows: GradeRow[];
}

/** One assessment of the year (GET /api/examens/evaluations): its figures, without the students' grades. */
export interface Evaluation {
  id: string;
  subjectCode: string | null;
  subjectName: string | null;
  schoolClassId: string;
  classCode: string | null;
  academicPeriodId: string;
  teacherId: string | null;
  teacherName: string | null;
  assessmentType: string;
  maxScore: number;
  status: Grid['status'];
  confirmedAt: string | null;
  publishedAt: string | null;
  students: number;
  graded: number;
  average: number | null;
  lowest: number | null;
  highest: number | null;
}

/** A student's line in a grid: a score, or the reason there is none. */
export interface GradeRow {
  studentId: string;
  matricule: string | null;
  fullName: string | null;
  score: number | null;
  reason: string | null;
}

export const GRADE_REASON: Record<string, string> = {
  JUSTIFIED_ABSENCE: 'Absence justifiée',
  UNJUSTIFIED_ABSENCE: 'Absence non justifiée',
  EXEMPTED: 'Dispensé(e)',
  FRAUD: 'Fraude',
};

/** One student of the grade sheet, with a cell per grid of the subject (null when not in that grid). */
export interface SheetLine {
  studentId: string;
  matricule: string | null;
  fullName: string | null;
  cells: (GradeRow | null)[];
}

export function isLocked(grid: Pick<Grid, 'status'>): boolean {
  return grid.status === 'CONFIRMED' || grid.status === 'PUBLISHED';
}

/** The grids of one subject side by side: a line per student, a cell per grid (copies, to be typed in). */
export function sheetOf(grids: Grid[]): SheetLine[] {
  const lines = new Map<string, SheetLine>();
  grids.forEach((grid, i) =>
    grid.rows.forEach((row) => {
      const line = lines.get(row.studentId) ?? {
        studentId: row.studentId,
        matricule: row.matricule,
        fullName: row.fullName,
        cells: grids.map(() => null),
      };
      line.cells[i] = { ...row };
      lines.set(row.studentId, line);
    }),
  );
  return [...lines.values()].sort((a, b) => (a.fullName ?? '').localeCompare(b.fullName ?? '', 'fr'));
}

/** True when every cell has a score or a reason. */
export function isComplete(line: SheetLine): boolean {
  return line.cells.every((c) => c === null || c.score !== null || !!c.reason);
}

/** Why a cell is wrong, or null (same rules as the server). */
export function cellProblem(cell: Pick<GradeRow, 'score' | 'reason'>, maxScore: number): string | null {
  if (cell.score !== null && cell.reason) {
    return 'donnez une note ou un motif, pas les deux.';
  }
  return cell.score !== null && (cell.score < 0 || cell.score > maxScore)
    ? `la note doit être entre 0 et ${maxScore}.`
    : null;
}

/** The cells of a grid that differ from what the server holds. */
export function changesOf(grid: Grid, cells: (GradeRow | null)[]) {
  return cells
    .filter((c): c is GradeRow => c !== null)
    .filter((c) => {
      const before = grid.rows.find((r) => r.studentId === c.studentId);
      return (c.score ?? null) !== (before?.score ?? null) || (c.reason || null) !== (before?.reason || null);
    })
    .map((c) => ({ studentId: c.studentId, score: c.score ?? null, reason: c.reason || null }));
}

export interface ReportCard {
  id: string;
  studentId: string;
  matricule: string | null;
  fullName: string | null;
  average: number | null;
  rankInClass: number | null;
  creditsEarned: number;
  appreciation: string | null;
  published: boolean;
}

export const GRID_STATUS: Record<Grid['status'], { label: string; badge: string }> = {
  OPEN: { label: 'Ouverte', badge: 'badge-info' },
  IN_PROGRESS: { label: 'En saisie', badge: 'badge-warning' },
  CONFIRMED: { label: 'Confirmée', badge: 'badge-success' },
  PUBLISHED: { label: 'Publiée', badge: 'badge-success' },
};
