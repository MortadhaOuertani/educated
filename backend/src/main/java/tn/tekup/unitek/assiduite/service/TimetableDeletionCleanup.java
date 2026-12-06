package tn.tekup.unitek.assiduite.service;

import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import tn.tekup.unitek.assiduite.domain.AttendanceSheetRepository;
import tn.tekup.unitek.assiduite.domain.TeacherAttendanceRepository;
import tn.tekup.unitek.emploidutemps.api.TimetableSessionsDeleted;

/** A deleted timetable takes its attendance sheets and the teachers' presence on its sessions with it. */
@Component
class TimetableDeletionCleanup {

    private final AttendanceSheetRepository sheets;
    private final TeacherAttendanceRepository teacherAttendance;

    TimetableDeletionCleanup(AttendanceSheetRepository sheets, TeacherAttendanceRepository teacherAttendance) {
        this.sheets = sheets;
        this.teacherAttendance = teacherAttendance;
    }

    @EventListener
    void on(TimetableSessionsDeleted event) {
        if (event.sessionIds().isEmpty()) {
            return;
        }
        sheets.deleteAll(sheets.findAllBySessionOccurrenceIdIn(event.sessionIds()));
        teacherAttendance.deleteAllBySessionOccurrenceIdIn(event.sessionIds());
    }
}
