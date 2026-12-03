package tn.tekup.unitek.parametrage.api;

import java.util.UUID;

/** A study level as other modules see it: its program and rhythm (DAY = cours du jour, EVENING = cours du soir). */
public record StudyLevelInfo(UUID id, String code, String name, UUID programId, String rhythm, Integer yearOfStudy) {
}
