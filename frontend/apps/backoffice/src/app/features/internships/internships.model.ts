import { PersonInfo } from '@edu/core';

export interface Internship {
  id: string;
  referenceNumber: string;
  title: string;
  studentName: string | null;
  matricule: string | null;
  companyName: string;
  startDate: string;
  endDate: string;
  status: string;
  academicSupervisorName: string | null;
}

export interface Teacher {
  id: string;
  person: PersonInfo;
}
