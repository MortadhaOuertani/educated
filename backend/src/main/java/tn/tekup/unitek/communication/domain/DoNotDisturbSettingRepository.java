package tn.tekup.unitek.communication.domain;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DoNotDisturbSettingRepository extends JpaRepository<DoNotDisturbSetting, UUID> {
}
