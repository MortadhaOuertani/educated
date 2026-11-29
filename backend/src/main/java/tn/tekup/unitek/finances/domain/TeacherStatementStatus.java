package tn.tekup.unitek.finances.domain;

/**
 * A month of a teacher's work: OPEN (waiting for the teacher), CLAIMED (he flagged lines; the staff fix them and send
 * it back), TEACHER_APPROVED (he validated it), APPROVED (the direction approved it: it can be paid).
 */
public enum TeacherStatementStatus {
    OPEN, CLAIMED, TEACHER_APPROVED, APPROVED
}
