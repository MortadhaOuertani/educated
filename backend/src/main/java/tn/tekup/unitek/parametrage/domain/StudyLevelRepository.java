package tn.tekup.unitek.parametrage.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface StudyLevelRepository extends JpaRepository<StudyLevel, UUID>, JpaSpecificationExecutor<StudyLevel> {

    List<StudyLevel> findAllByOrderByCode();
}
