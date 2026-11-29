package tn.tekup.unitek.emploidutemps.service;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.emploidutemps.domain.CalendarClosure;
import tn.tekup.unitek.emploidutemps.domain.CalendarClosureRepository;
import tn.tekup.unitek.emploidutemps.domain.ClosureType;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.NotFoundException;

/**
 * University calendar: public holidays and vacations. Timetables published afterwards create no session on these
 * days; sessions already created are left as they are (cancel them from the timetable if needed).
 */
@Service
@Transactional
public class CalendarService {

    private final CalendarClosureRepository closures;

    CalendarService(CalendarClosureRepository closures) {
        this.closures = closures;
    }

    @Transactional(readOnly = true)
    public List<CalendarClosure> closures() {
        return closures.findAllByArchivedAtIsNullOrderByStartDateAsc();
    }

    public CalendarClosure create(String label, ClosureType type, LocalDate startDate, LocalDate endDate) {
        if (endDate.isBefore(startDate)) {
            throw new BusinessRuleException("closure.dates", "The last day must be on or after the first day.");
        }
        CalendarClosure closure = new CalendarClosure();
        closure.setLabel(label.trim());
        closure.setClosureType(type);
        closure.setStartDate(startDate);
        closure.setEndDate(endDate);
        return closures.save(closure);
    }

    public CalendarClosure update(UUID id, String label, ClosureType type, LocalDate startDate, LocalDate endDate) {
        if (endDate.isBefore(startDate)) {
            throw new BusinessRuleException("closure.dates", "The last day must be on or after the first day.");
        }
        CalendarClosure closure = closures.findById(id).orElseThrow(() -> new NotFoundException("CalendarClosure", id));
        closure.setLabel(label.trim());
        closure.setClosureType(type);
        closure.setStartDate(startDate);
        closure.setEndDate(endDate);
        return closure;
    }

    public void delete(UUID id) {
        closures.findById(id).orElseThrow(() -> new NotFoundException("CalendarClosure", id)).archive();
    }
}
