package tn.tekup.unitek.stages.api;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.stages.domain.Defense;
import tn.tekup.unitek.stages.domain.DefenseRepository;
import tn.tekup.unitek.stages.domain.DefenseStatus;
import tn.tekup.unitek.stages.domain.InternshipRepository;
import tn.tekup.unitek.stages.domain.JuryMember;
import tn.tekup.unitek.stages.domain.JuryRole;

/**
 * Read-only access for other modules: report cards include the published defense grades; teacher fees pay the PFE
 * supervisions and the jury duties.
 */
@Service
@Transactional(readOnly = true)
public class InternshipDirectory {

    private final DefenseRepository defenses;
    private final InternshipRepository internships;

    InternshipDirectory(DefenseRepository defenses, InternshipRepository internships) {
        this.defenses = defenses;
        this.internships = internships;
    }

    public List<DefenseGrade> publishedGradesOf(UUID studentId) {
        return defenses.findAllByInternship_StudentIdAndPublishedTrue(studentId).stream()
                .map(d -> new DefenseGrade(d.getInternship().getId(), studentId,
                        d.getInternship().getAcademicYearId(), d.getInternship().getNature().getCode(), d.getGrade(),
                        d.getMention() == null ? null : d.getMention().name()))
                .toList();
    }

    /**
     * The PFE students a teacher supervises (internships of a nature with a defense, once approved), oldest approval
     * first, so the caller can tell which ones come after the grade's number of students.
     */
    public List<SupervisionInfo> pfeSupervisionsOf(UUID teacherId) {
        return internships.findAllByAcademicSupervisorIdOrderByCreatedAtDesc(teacherId).stream()
                .filter(i -> i.getApprovedAt() != null && i.getNature().isRequiresDefense())
                .map(i -> new SupervisionInfo(i.getId(), teacherId, i.getStudentId(), i.getAcademicYearId(),
                        LocalDate.ofInstant(i.getApprovedAt(), ZoneId.systemDefault()), i.getTitle(), i.getStartDate(),
                        i.getEndDate()))
                .sorted(Comparator.comparing(SupervisionInfo::approvedOn).thenComparing(SupervisionInfo::internshipId))
                .toList();
    }

    /** The jury seats of teachers (president, member, rapporteur) at defenses between two dates, not cancelled. */
    public List<JuryDutyInfo> juryDutiesBetween(LocalDate from, LocalDate to) {
        List<JuryDutyInfo> duties = new ArrayList<>();
        for (Defense d : defenses.findAllByDefenseDateBetween(from, to)) {
            if (d.getStatus() == DefenseStatus.CANCELLED || d.getStatus() == DefenseStatus.POSTPONED
                    || d.getJury() == null) {
                continue;
            }
            for (JuryMember m : d.getJury().getMembers()) {
                if (m.getTeacherId() != null && m.getRole() != JuryRole.SUPERVISOR) {
                    duties.add(new JuryDutyInfo(d.getId(), m.getTeacherId(), m.getRole().name(),
                            d.getDefenseDate(), d.getStartTime(), d.getInternship().getTitle()));
                }
            }
        }
        return duties;
    }
}
