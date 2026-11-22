import { Portal } from './config';
import { Me } from './models';

/**
 * The portals a signed-in person may use, the one that fits them best first.
 * Students use the student portal, teachers the teacher portal, and anyone with a back-office role
 * (staff, or a teacher who also has an administrative role) can use the back office.
 */
export function portalsOf(me: Me): Portal[] {
  const portals: Portal[] = [];
  if (me.personType === 'STUDENT') {
    portals.push('STUDENT');
  }
  if (me.personType === 'TEACHER') {
    portals.push('TEACHER');
  }
  if (me.administrative || Object.keys(me.permissions).length > 0) {
    portals.push('BACK_OFFICE');
  }
  return portals;
}

/** The name of each portal, as shown in the menu. */
export const PORTAL_LABEL: Record<Portal, string> = {
  STUDENT: 'Espace étudiant',
  TEACHER: 'Espace enseignant',
  BACK_OFFICE: 'Espace de gestion',
};
