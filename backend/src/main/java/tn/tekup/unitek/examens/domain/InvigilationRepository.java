package tn.tekup.unitek.examens.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InvigilationRepository extends JpaRepository<Invigilation, UUID> {

    List<Invigilation> findAllByTeacherIdAndPublishedTrueOrderByExam_ExamDateAscExam_StartTimeAsc(UUID teacherId);

    List<Invigilation> findAllByPublishedTrueAndExam_ExamDateBetween(java.time.LocalDate from, java.time.LocalDate to);
}
