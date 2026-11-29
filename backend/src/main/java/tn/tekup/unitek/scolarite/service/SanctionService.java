package tn.tekup.unitek.scolarite.service;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.scolarite.api.SanctionIssued;
import tn.tekup.unitek.scolarite.domain.Sanction;
import tn.tekup.unitek.scolarite.domain.SanctionRepository;
import tn.tekup.unitek.scolarite.domain.SanctionType;
import tn.tekup.unitek.scolarite.domain.Student;
import tn.tekup.unitek.scolarite.domain.StudentStatus;
import tn.tekup.unitek.shared.audit.AuditLogger;
import tn.tekup.unitek.shared.security.CurrentUserProvider;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.NotFoundException;
import tn.tekup.unitek.shared.tenant.TenantContext;

@Service
@Transactional
public class SanctionService {

    private final SanctionRepository sanctions;
    private final StudentService studentService;
    private final CurrentUserProvider currentUserProvider;
    private final AuditLogger audit;
    private final ApplicationEventPublisher events;

    public SanctionService(SanctionRepository sanctions, StudentService studentService,
            CurrentUserProvider currentUserProvider, AuditLogger audit, ApplicationEventPublisher events) {
        this.sanctions = sanctions;
        this.studentService = studentService;
        this.currentUserProvider = currentUserProvider;
        this.audit = audit;
        this.events = events;
    }

    public Sanction issue(UUID studentId, SanctionType type, String reason, LocalDate incidentDate, LocalDate startDate,
            LocalDate endDate, boolean notifyGuardians) {
        if (startDate != null && endDate != null && endDate.isBefore(startDate)) {
            throw new BusinessRuleException("sanction.dates", "The end date is before the start date.");
        }
        Student student = studentService.get(studentId);
        Sanction sanction = new Sanction();
        sanction.setStudent(student);
        sanction.setSanctionType(type);
        sanction.setReason(reason);
        sanction.setIncidentDate(incidentDate);
        sanction.setStartDate(startDate);
        sanction.setEndDate(endDate);
        sanction.setNotifyGuardians(notifyGuardians);
        sanction.setIssuedByUserId(currentUserProvider.require().userId());
        sanction = sanctions.save(sanction);
        if (type == SanctionType.DEFINITIVE_EXCLUSION) {
            student.setStatus(StudentStatus.EXCLUDED);
        }
        audit.record("scolarite", "SANCTION_ISSUED", "Sanction", sanction.getId(), null);
        events.publishEvent(new SanctionIssued(TenantContext.requireEstablishment(), sanction.getId(), studentId,
                notifyGuardians));
        return sanction;
    }

    /** Corrects a sanction; guardians are not notified again. */
    public Sanction update(UUID id, SanctionType type, String reason, LocalDate incidentDate, LocalDate startDate,
            LocalDate endDate) {
        if (startDate != null && endDate != null && endDate.isBefore(startDate)) {
            throw new BusinessRuleException("sanction.dates", "The end date is before the start date.");
        }
        Sanction sanction = sanctions.findById(id).orElseThrow(() -> new NotFoundException("Sanction", id));
        sanction.setSanctionType(type);
        sanction.setReason(reason);
        sanction.setIncidentDate(incidentDate);
        sanction.setStartDate(startDate);
        sanction.setEndDate(endDate);
        if (type == SanctionType.DEFINITIVE_EXCLUSION) {
            sanction.getStudent().setStatus(StudentStatus.EXCLUDED);
        }
        audit.record("scolarite", "SANCTION_UPDATED", "Sanction", id, null);
        return sanction;
    }

    @Transactional(readOnly = true)
    public List<Sanction> sanctionsOf(UUID studentId) {
        return sanctions.findAllByStudent_IdOrderByIncidentDateDesc(studentId);
    }
}
