export interface Internship {
  id: string;
  title: string;
  studentName: string | null;
  matricule: string | null;
  companyName: string;
  status: string;
  startDate: string;
  endDate: string;
}

export interface Jury {
  id: string;
  code: string;
  juryDate: string;
  members: { name: string | null; role: string }[];
  defenses: {
    id: string;
    studentName: string | null;
    startTime: string;
    endTime: string;
    grade: number | null;
  }[];
}
