package tn.tekup.unitek.emploidutemps.domain;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface CalendarClosureRepository extends JpaRepository<CalendarClosure, UUID>, JpaSpecificationExecutor<CalendarClosure> {

    List<CalendarClosure> findAllByArchivedAtIsNullOrderByStartDateAsc();

    /** The closures that touch [from, to]. */
    List<CalendarClosure> findAllByArchivedAtIsNullAndStartDateLessThanEqualAndEndDateGreaterThanEqual(LocalDate to,
            LocalDate from);
}
