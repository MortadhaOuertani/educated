package tn.tekup.unitek.emploidutemps.service;

import org.springframework.stereotype.Component;
import tn.tekup.unitek.emploidutemps.domain.SessionOccurrenceRepository;
import tn.tekup.unitek.emploidutemps.domain.Timetable;
import tn.tekup.unitek.emploidutemps.domain.TimetableStatus;
import tn.tekup.unitek.shared.archive.ArchiveGuard;
import tn.tekup.unitek.shared.web.BusinessRuleException;

/** Only a draft that created no session can be deleted; a published timetable is replaced by a new version. */
@Component
class TimetableArchiveGuard implements ArchiveGuard {

    private final SessionOccurrenceRepository sessions;

    TimetableArchiveGuard(SessionOccurrenceRepository sessions) {
        this.sessions = sessions;
    }

    @Override
    public String type() {
        return "Timetable";
    }

    @Override
    public void check(Object entity) {
        Timetable timetable = (Timetable) entity;
        if (timetable.getStatus() != TimetableStatus.DRAFT || sessions.existsBySlot_Timetable_Id(timetable.getId())) {
            throw new BusinessRuleException("timetable.notDeletable",
                    "Only a draft with no published session can be deleted.");
        }
    }
}
