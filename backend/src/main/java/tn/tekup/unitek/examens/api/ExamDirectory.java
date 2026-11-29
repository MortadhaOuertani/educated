package tn.tekup.unitek.examens.api;

import java.time.LocalDate;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.examens.domain.InvigilationRepository;

/** Read-only access for other modules (teacher fees pay the published invigilations). */
@Service
@Transactional(readOnly = true)
public class ExamDirectory {

    private final InvigilationRepository invigilations;

    ExamDirectory(InvigilationRepository invigilations) {
        this.invigilations = invigilations;
    }

    public List<InvigilationInfo> invigilationsBetween(LocalDate from, LocalDate to) {
        return invigilations.findAllByPublishedTrueAndExam_ExamDateBetween(from, to).stream()
                .map(i -> new InvigilationInfo(i.getId(), i.getTeacherId(), i.getExam().getExamDate(),
                        i.getExam().getStartTime(), i.getExam().getEndTime(), i.getExam().getDurationMinutes(),
                        i.getExam().getStudyPlanSubjectId()))
                .toList();
    }
}
