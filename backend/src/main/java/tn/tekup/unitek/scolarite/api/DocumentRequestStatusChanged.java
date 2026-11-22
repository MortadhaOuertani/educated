package tn.tekup.unitek.scolarite.api;

import java.util.UUID;

public record DocumentRequestStatusChanged(UUID establishmentId, UUID requestId, UUID studentId, String status) {
}
