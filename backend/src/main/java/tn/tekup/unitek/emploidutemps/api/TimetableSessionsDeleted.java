package tn.tekup.unitek.emploidutemps.api;

import java.util.List;
import java.util.UUID;

/**
 * A super admin deleted a timetable with all its sessions, past ones included: the modules listening drop what they
 * kept on those sessions (assiduité: attendance sheets, teachers' presence; pédagogie is called directly, as this
 * module already depends on it). Published inside the deleting transaction, so everything goes or nothing does.
 */
public record TimetableSessionsDeleted(UUID timetableId, List<UUID> sessionIds) {
}
