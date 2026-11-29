package tn.tekup.unitek.scolarite.service;

import org.springframework.stereotype.Component;
import tn.tekup.unitek.scolarite.domain.DocumentRequestRepository;
import tn.tekup.unitek.scolarite.domain.DocumentType;
import tn.tekup.unitek.shared.archive.ArchiveGuard;
import tn.tekup.unitek.shared.web.BusinessRuleException;

/** A document already requested cannot be deleted. */
@Component
class DocumentTypeArchiveGuard implements ArchiveGuard {

    private final DocumentRequestRepository requests;

    DocumentTypeArchiveGuard(DocumentRequestRepository requests) {
        this.requests = requests;
    }

    @Override
    public String type() {
        return "DocumentType";
    }

    @Override
    public void check(Object entity) {
        if (requests.existsByDocumentType_Id(((DocumentType) entity).getId())) {
            throw new BusinessRuleException("documentType.used", "Requests use this document: deactivate it instead.");
        }
    }
}
