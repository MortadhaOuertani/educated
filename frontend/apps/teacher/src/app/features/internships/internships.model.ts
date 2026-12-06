export interface Internship {
  id: string;
  title: string;
  studentName: string | null;
  matricule: string | null;
  companyName: string;
  status: string;
  startDate: string;
  endDate: string;
  referenceNumber: string;
  nature: { fr: string | null };
  requiresDefense: boolean;
  campaignName: string | null;
  yearNumber: number | null;
  academicSupervisorId: string | null;
  followUpTeacherId: string | null;
  authorizationRequestedAt: string | null;
  objectives: string | null;
  supervisor: { firstName: string | null; lastName: string | null; email: string | null; phone: string | null } | null;
}

/** The requests the office handed to this teacher that still wait for their decision. */
export function toDecide(list: Internship[], teacherId: string): Internship[] {
  return list.filter((i) => i.followUpTeacherId === teacherId && i.status === 'PENDING_APPROVAL');
}

/** The internships this teacher supervises (the academic supervisor). */
export function supervised(list: Internship[], teacherId: string): Internship[] {
  return list.filter((i) => i.academicSupervisorId === teacherId && i.status !== 'PENDING_APPROVAL');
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
