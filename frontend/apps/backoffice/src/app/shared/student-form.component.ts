import { Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Student } from '@edu/core';

/** Every field of a student's record, as the form edits them (text for the inputs, '' for empty). */
export interface StudentDraft {
  matricule: string;
  lastName: string;
  firstName: string;
  lastNameAr: string;
  firstNameAr: string;
  gender: string;
  birthDate: string;
  birthPlace: string;
  nationality: string;
  nationalIdNumber: string;
  passportNumber: string;
  email: string;
  phone: string;
  mobile: string;
  line1: string;
  line2: string;
  city: string;
  postalCode: string;
  governorate: string;
  country: string;
  admissionDate: string;
  baccalaureateSection: string;
  baccalaureateAverage: string;
  baccalaureateYear: string;
  previousInstitution: string;
}

/** The form's fields for a student (empty for a new one). */
export function studentDraft(s?: Student | null): StudentDraft {
  const p = s?.person;
  const a = p?.address;
  return {
    matricule: s?.matricule ?? '',
    lastName: p?.lastName ?? '',
    firstName: p?.firstName ?? '',
    lastNameAr: p?.lastNameAr ?? '',
    firstNameAr: p?.firstNameAr ?? '',
    gender: p?.gender ?? '',
    birthDate: p?.birthDate ?? '',
    birthPlace: p?.birthPlace ?? '',
    nationality: p?.nationality ?? (s ? '' : 'Tunisienne'),
    nationalIdNumber: p?.nationalIdNumber ?? '',
    passportNumber: p?.passportNumber ?? '',
    email: p?.email ?? '',
    phone: p?.phone ?? '',
    mobile: p?.mobile ?? '',
    line1: a?.line1 ?? '',
    line2: a?.line2 ?? '',
    city: a?.city ?? '',
    postalCode: a?.postalCode ?? '',
    governorate: a?.governorate ?? '',
    country: a?.country ?? (s ? '' : 'Tunisie'),
    admissionDate: s?.admissionDate ?? '',
    baccalaureateSection: s?.baccalaureateSection ?? '',
    baccalaureateAverage: s?.baccalaureateAverage?.toString() ?? '',
    baccalaureateYear: s?.baccalaureateYear?.toString() ?? '',
    previousInstitution: s?.previousInstitution ?? '',
  };
}

/** The API body for a draft; on an edit the person's other fields (photo) are kept. */
export function studentBody(d: StudentDraft, existing?: Student | null) {
  const text = (v: string) => v.trim() || null;
  const address = {
    line1: text(d.line1),
    line2: text(d.line2),
    city: text(d.city),
    postalCode: text(d.postalCode),
    governorate: text(d.governorate),
    country: text(d.country),
  };
  return {
    matricule: d.matricule.trim(),
    person: {
      ...existing?.person,
      lastName: d.lastName.trim(),
      firstName: d.firstName.trim(),
      lastNameAr: text(d.lastNameAr),
      firstNameAr: text(d.firstNameAr),
      gender: d.gender || null,
      birthDate: d.birthDate || null,
      birthPlace: text(d.birthPlace),
      nationality: text(d.nationality),
      nationalIdNumber: text(d.nationalIdNumber),
      passportNumber: text(d.passportNumber),
      email: text(d.email),
      phone: text(d.phone),
      mobile: text(d.mobile),
      address: Object.values(address).some((v) => v) ? address : null,
    },
    admissionDate: d.admissionDate || null,
    baccalaureateSection: text(d.baccalaureateSection),
    baccalaureateAverage: number(d.baccalaureateAverage),
    baccalaureateYear: number(d.baccalaureateYear),
    previousInstitution: text(d.previousInstitution),
  };
}

/** A number input's value (ngModel gives a number, or null / '' once cleared). */
function number(value: string | number | null): number | null {
  return value === '' || value === null ? null : Number(value);
}

/** True when the draft has what the API requires. */
export function studentDraftValid(d: StudentDraft): boolean {
  return !!(d.matricule.trim() && d.lastName.trim() && d.firstName.trim());
}

/** A student's whole record in three groups (identity, contact, schooling); the submit button sits in the modal foot. */
@Component({
  selector: 'edu-student-form',
  imports: [FormsModule],
  templateUrl: './student-form.component.html',
})
export class StudentFormComponent {
  readonly draft = input.required<StudentDraft>();
  readonly formId = input.required<string>();
  readonly submitted = output<void>();
}
