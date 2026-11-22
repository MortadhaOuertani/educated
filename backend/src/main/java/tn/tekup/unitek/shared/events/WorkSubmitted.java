package tn.tekup.unitek.shared.events;

import java.util.UUID;

/**
 * Something a student or a teacher sent that the staff must handle: a document request, an internship
 * declaration, an absence proof or a make-up request. The communication module tells the staff live.
 *
 * @param kind the entity, as in the permission checks: "DocumentRequest", "Internship", "StudentAbsenceRequest",
 *     "MakeUpRequest"
 */
public record WorkSubmitted(UUID establishmentId, String kind, UUID id) {
}
