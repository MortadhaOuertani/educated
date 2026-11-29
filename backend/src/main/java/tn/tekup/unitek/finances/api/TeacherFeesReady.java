package tn.tekup.unitek.finances.api;

import java.math.BigDecimal;
import java.util.UUID;

/** A teacher's fee sheet is ready: he is asked to check it (confirm, or flag the wrong lines). */
public record TeacherFeesReady(UUID establishmentId, UUID paymentId, UUID teacherId, String periodName,
        BigDecimal totalAmount) {
}
