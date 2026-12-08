package tn.tekup.unitek.reunions.domain;

/** Planifiée, reportée (new date), annulée, tenue (its date has passed). */
public enum MeetingStatus {
    SCHEDULED, POSTPONED, CANCELLED, HELD
}
