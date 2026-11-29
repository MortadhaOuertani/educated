package tn.tekup.unitek.shared.archive;

import java.util.Set;
import java.util.UUID;

/**
 * The state changes a module offers on one of its objects (close a year, unpublish a calendar...), run by
 * {@code PUT /api/states/{type}/{id}}. Throw a BusinessRuleException from {@link #apply} to refuse one.
 */
public interface StateAction {

    /** The entity name, as in permissions ("ExamSession"). */
    String type();

    /** The actions accepted, such as "UNPUBLISH". */
    Set<String> actions();

    void apply(UUID id, String action);
}
