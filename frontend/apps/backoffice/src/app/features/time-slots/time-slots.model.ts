/** A standard time slot of the establishment (GET /api/emploidutemps/time-slots). */
export interface TimeSlotRow {
  id: string;
  code: string;
  startTime: string;
  endTime: string;
  type: 'DAY' | 'EVENING';
  orderIndex: number;
}

/** What the form sends to create or change a slot. Times as "08:45". */
export interface TimeSlotForm {
  code: string;
  startTime: string;
  endTime: string;
  type: 'DAY' | 'EVENING';
  orderIndex: number | null;
}

export const SLOT_TYPE: Record<TimeSlotRow['type'], string> = {
  DAY: 'Cours du jour',
  EVENING: 'Cours du soir (jour aménagé)',
};

/** An empty form for a new slot. */
export function emptySlot(): TimeSlotForm {
  return { code: '', startTime: '', endTime: '', type: 'DAY', orderIndex: null };
}

/** A form filled with a slot's values, times cut to hours and minutes for the time inputs. */
export function formOf(slot: TimeSlotRow): TimeSlotForm {
  return {
    code: slot.code,
    startTime: slot.startTime.substring(0, 5),
    endTime: slot.endTime.substring(0, 5),
    type: slot.type,
    orderIndex: slot.orderIndex,
  };
}

/** Why the form cannot be sent yet, or null when it is complete (the server checks the same rules). */
export function slotProblem(form: TimeSlotForm): string | null {
  if (!form.code.trim() || !form.startTime || !form.endTime) {
    return 'Indiquez le code, le début et la fin.';
  }
  if (form.endTime <= form.startTime) {
    return 'La fin doit être après le début.';
  }
  return null;
}
