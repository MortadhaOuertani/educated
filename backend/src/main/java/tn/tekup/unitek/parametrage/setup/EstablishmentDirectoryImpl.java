package tn.tekup.unitek.parametrage.setup;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.parametrage.domain.Establishment;
import tn.tekup.unitek.parametrage.domain.EstablishmentRepository;
import tn.tekup.unitek.shared.security.EstablishmentDirectory;

@Component
@Transactional(readOnly = true)
class EstablishmentDirectoryImpl implements EstablishmentDirectory {

    private final EstablishmentRepository establishments;

    EstablishmentDirectoryImpl(EstablishmentRepository establishments) {
        this.establishments = establishments;
    }

    @Override
    public List<UUID> allEstablishmentIds() {
        return establishments.findAllByActiveTrueOrderByCode().stream().map(Establishment::getId).toList();
    }

    @Override
    public boolean exists(UUID establishmentId) {
        return establishmentId != null && establishments.existsById(establishmentId);
    }

    @Override
    public Optional<UUID> idOfCode(String code) {
        return code == null ? Optional.empty()
                : establishments.findByCode(code.trim().toUpperCase()).filter(Establishment::isActive).map(Establishment::getId);
    }

    @Override
    public Optional<String> nameOf(UUID establishmentId) {
        return establishments.findById(establishmentId)
                .map(e -> e.getName() == null || e.getName().fr() == null ? e.getCode() : e.getName().fr());
    }
}
