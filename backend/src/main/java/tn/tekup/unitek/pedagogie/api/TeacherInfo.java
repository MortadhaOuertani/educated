package tn.tekup.unitek.pedagogie.api;

import java.util.UUID;
import tn.tekup.unitek.shared.domain.Money;

public record TeacherInfo(UUID id, String employeeNumber, String fullName, Money hourlyRate, boolean active) {
}
