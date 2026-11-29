package tn.tekup.unitek.shared.archive;

/**
 * Lets a module refuse the archiving of one of its objects (a published timetable, the current academic year...).
 * Throw a BusinessRuleException from {@link #check} to refuse.
 */
public interface ArchiveGuard {

    /** The entity name it guards, as in permissions ("Timetable"). */
    String type();

    void check(Object entity);
}
