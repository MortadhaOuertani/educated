package tn.tekup.unitek.assiduite.domain;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AttendanceRecordRepository extends JpaRepository<AttendanceRecord, UUID> {

    List<AttendanceRecord> findAllByStudentIdAndSheet_Status(UUID studentId, AttendanceSheetStatus status);

    List<AttendanceRecord> findAllByStudentIdAndSheet_SessionOccurrenceIdIn(UUID studentId,
            Collection<UUID> sessionOccurrenceIds);

    /** Per student, in these classes: calls recorded and unjustified absences. Rows: studentId, calls, absences. */
    @org.springframework.data.jpa.repository.Query("""
            select r.studentId, count(r),
                   sum(case when r.status = tn.tekup.unitek.assiduite.domain.AttendanceStatus.ABSENT
                            and r.justified = false then 1 else 0 end)
            from AttendanceRecord r
            where r.sheet.schoolClassId in :classIds
            group by r.studentId""")
    List<Object[]> countsByStudent(Collection<UUID> classIds);
}
