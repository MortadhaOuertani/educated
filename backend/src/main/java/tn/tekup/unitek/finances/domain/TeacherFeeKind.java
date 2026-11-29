package tn.tekup.unitek.finances.domain;

/**
 * What a fee line pays. A vacataire is paid for all of them; a permanent teacher for evening work, his day hours
 * beyond his grade's hours per semester (TEACHING_DAY_EXTRA), evening invigilations and juries, and the PFE students
 * above his grade's number.
 */
public enum TeacherFeeKind {
    TEACHING_DAY, TEACHING_DAY_EXTRA, TEACHING_EVENING, INVIGILATION_DAY, INVIGILATION_EVENING, SUPERVISION, JURY, REPORTER
}
