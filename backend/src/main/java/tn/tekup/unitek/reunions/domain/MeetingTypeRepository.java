package tn.tekup.unitek.reunions.domain;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MeetingTypeRepository extends JpaRepository<MeetingType, UUID> {

    List<MeetingType> findAllByOrderByCode();

    Optional<MeetingType> findByCode(String code);

    List<MeetingType> findAllByCodeIgnoreCase(String code);
}
