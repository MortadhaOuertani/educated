package tn.tekup.unitek.stages.api;

import java.util.UUID;

/** The internship office handed internship requests to a permanent teacher, who approves or refuses them. */
public record InternshipsAssigned(UUID establishmentId, UUID teacherId, int count) {
}
