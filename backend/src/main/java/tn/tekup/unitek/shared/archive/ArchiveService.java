package tn.tekup.unitek.shared.archive;

import jakarta.persistence.EntityManager;
import jakarta.persistence.metamodel.EntityType;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.tekup.unitek.shared.domain.TenantEntity;
import tn.tekup.unitek.shared.web.BusinessRuleException;
import tn.tekup.unitek.shared.web.NotFoundException;

/**
 * Deletes an object of the back office by archiving it (business data is never removed): it disappears from the
 * lists (the archivable entities carry {@code @SQLRestriction("archived_at is null")}) while what refers to it keeps
 * working. Only the types listed here can be archived this way; a module can refuse a case with an ArchiveGuard.
 */
@Service
public class ArchiveService {

    /** The objects the back office can delete, by their permission name. */
    public static final Set<String> ARCHIVABLE = Set.of("AcademicYear", "Cycle", "Diploma", "Specialization", "Program", "StudyLevel", "SchoolClass",
            "Room", "Subject", "StudyPlan", "TeachingUnit", "StudyPlanSubject", "TeachingAssignment", "Teacher", "Sanction", "ExamSession", "Exam",
            "FeeSchedule", "Company", "DefenseSession", "Jury", "Defense", "News", "AccessPoint", "CanteenMenu",
            "Survey", "EntryTicket", "InfirmaryVisit", "Timetable", "SessionKind", "TeacherGrade", "Student", "DocumentRequest",
            "DocumentType", "Internship", "StudentAbsenceRequest", "MakeUpRequest", "TeacherPayment", "InternshipNature",
            "PreRegistrationRequest", "Enrollment", "PaymentMode", "InternshipCampaign", "DefenseMention", "PaymentPeriod", "Department",
            "MeetingType", "StructuralProject", "RaaTag");

    private final EntityManager em;
    private final List<ArchiveGuard> guards;

    public ArchiveService(EntityManager em, List<ArchiveGuard> guards) {
        this.em = em;
        this.guards = guards;
    }

    @Transactional
    public void archive(String type, UUID id) {
        if (!ARCHIVABLE.contains(type)) {
            throw new BusinessRuleException("archive.notAllowed", "This kind of object cannot be deleted here.");
        }
        Class<?> javaType = em.getMetamodel().getEntities().stream().filter(e -> e.getName().equals(type))
                .map(EntityType::getJavaType).findFirst()
                .orElseThrow(() -> new NotFoundException(type, id));
        Object entity = em.find(javaType, id);
        if (!(entity instanceof TenantEntity tenantEntity) || tenantEntity.isArchived()) {
            throw new NotFoundException(type, id);
        }
        guards.stream().filter(g -> g.type().equals(type)).forEach(g -> g.check(entity));
        tenantEntity.archive();
    }
}
