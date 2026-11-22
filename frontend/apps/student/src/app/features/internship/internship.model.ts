import { LocalizedText } from '@edu/core';

export interface Internship {
  id: string;
  referenceNumber: string;
  title: string;
  startDate: string;
  endDate: string;
  status: string;
  nature: LocalizedText;
  companyName: string;
  academicSupervisorName: string | null;
  refusalReason: string | null;
  documents: { id: string; documentType: string }[];
  history: { toStatus: string; at: string | null }[];
  defense: {
    date: string;
    grade: number | null;
    mention: string | null;
  } | null;
}

export interface Options {
  natures: {
    id: string;
    code: string;
    label: LocalizedText;
    requiresDefense: boolean;
  }[];
  companies: { id: string; name: string }[];
  defenseSessions: {
    id: string;
    name: string;
    requestsOpenFrom: string | null;
    requestsOpenTo: string | null;
  }[];
}
