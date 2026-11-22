package tn.tekup.unitek.scolarite.api;

import java.util.UUID;

public record StudentInfo(UUID id, String matricule, String fullName) {
}
