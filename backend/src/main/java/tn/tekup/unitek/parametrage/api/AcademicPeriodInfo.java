package tn.tekup.unitek.parametrage.api;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** A semester or trimester of an academic year. */
public record AcademicPeriodInfo(UUID id, String code, String name, int orderIndex, LocalDate startDate,
        LocalDate endDate, UUID academicYearId) {

    /** P1 and P2, 7 weeks each. */
    public List<PeriodPart> parts() {
        return PeriodPart.of(startDate, endDate);
    }
}
