package tn.tekup.unitek.pedagogie.domain;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TeacherWorkloadRepository extends JpaRepository<TeacherWorkload, UUID> {
}
