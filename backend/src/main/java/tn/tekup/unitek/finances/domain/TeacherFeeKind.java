package tn.tekup.unitek.finances.domain;

/**
 * What a fee line pays. A vacataire is paid for all of them; a permanent teacher only for evening work, evening
 * juries and the PFE students above his grade's number.
 */
public enum TeacherFeeKind {
    TEACHING_DAY, TEACHING_EVENING, INVIGILATION_DAY, INVIGILATION_EVENING, SUPERVISION, JURY, REPORTER
}
