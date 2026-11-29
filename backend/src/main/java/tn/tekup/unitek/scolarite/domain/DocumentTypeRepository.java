package tn.tekup.unitek.scolarite.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface DocumentTypeRepository extends JpaRepository<DocumentType, UUID>, JpaSpecificationExecutor<DocumentType> {

    List<DocumentType> findAllByActiveTrueOrderByCodeAscLanguageAsc();

    boolean existsByCodeAndLanguage(String code, DocumentLanguage language);
}
