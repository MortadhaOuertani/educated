package tn.tekup.unitek.assiduite.web;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tn.tekup.unitek.assiduite.domain.AttendanceRecordRepository;
import tn.tekup.unitek.parametrage.api.ParametrageDirectory;
import tn.tekup.unitek.parametrage.api.SchoolClassInfo;

/** Each student's attendance rate over an academic year, in one call, for the students' list. */
@RestController
@RequestMapping("/api/assiduite")
class AttendanceRatesController {

    /** rate: the share of calls the student attended, unjustified absences only counting against it (0-100). */
    record AttendanceRateDto(UUID studentId, long calls, long absences, BigDecimal rate) {
    }

    private final AttendanceRecordRepository records;
    private final ParametrageDirectory parametrage;

    AttendanceRatesController(AttendanceRecordRepository records, ParametrageDirectory parametrage) {
        this.records = records;
        this.parametrage = parametrage;
    }

    @GetMapping("/attendance-rates")
    @PreAuthorize("@perm.can('AttendanceSheet', 'READ')")
    @Transactional(readOnly = true)
    List<AttendanceRateDto> rates(@RequestParam UUID academicYearId) {
        List<UUID> classIds = parametrage.schoolClassesOf(academicYearId).stream().map(SchoolClassInfo::id).toList();
        if (classIds.isEmpty()) {
            return List.of();
        }
        return records.countsByStudent(classIds).stream().map(row -> {
            long calls = ((Number) row[1]).longValue();
            long absences = row[2] == null ? 0 : ((Number) row[2]).longValue();
            BigDecimal rate = BigDecimal.valueOf(calls - absences).multiply(BigDecimal.valueOf(100))
                    .divide(BigDecimal.valueOf(calls), 1, RoundingMode.HALF_UP);
            return new AttendanceRateDto((UUID) row[0], calls, absences, rate);
        }).toList();
    }
}
