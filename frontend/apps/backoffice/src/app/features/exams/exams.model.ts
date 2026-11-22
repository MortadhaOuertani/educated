export interface Grid {
  id: string;
  subjectName: string;
  assessmentType: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'CONFIRMED' | 'PUBLISHED';
  rows: unknown[];
}

export interface ReportCard {
  id: string;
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
