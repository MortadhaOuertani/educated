package tn.tekup.unitek.finances.domain;

/**
 * A teacher's fee sheet: PENDING until the teacher checks it, then CONFIRMED (it can be paid) or CLAIMED (he flagged
 * lines; the staff fix the cause and recalculate). PAID once paid; CANCELLED frees its work to be paid again.
 */
public enum TeacherPaymentStatus {
    PENDING, CONFIRMED, CLAIMED, PAID, CANCELLED
}
