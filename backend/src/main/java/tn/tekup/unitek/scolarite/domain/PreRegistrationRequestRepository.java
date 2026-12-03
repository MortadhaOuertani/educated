package tn.tekup.unitek.scolarite.domain;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;

public interface PreRegistrationRequestRepository extends JpaRepository<PreRegistrationRequest, UUID>,
        JpaSpecificationExecutor<PreRegistrationRequest> {

    /** Another live request (not refused) of the same year with this email; {@code id} is the one being edited. */
    @Query("""
            select count(r) > 0 from PreRegistrationRequest r
            where r.academicYearId = :yearId and lower(r.applicant.email) = lower(:email)
              and r.status <> tn.tekup.unitek.scolarite.domain.PreRegistrationStatus.REJECTED
              and (:id is null or r.id <> :id)""")
    boolean emailTaken(UUID yearId, String email, UUID id);

    @Query("""
            select count(r) > 0 from PreRegistrationRequest r
            where r.academicYearId = :yearId and r.idDocumentNumber = :number
              and r.status <> tn.tekup.unitek.scolarite.domain.PreRegistrationStatus.REJECTED
              and (:id is null or r.id <> :id)""")
    boolean idDocumentTaken(UUID yearId, String number, UUID id);

    Optional<PreRegistrationRequest> findByEnrollmentId(UUID enrollmentId);

    Optional<PreRegistrationRequest> findFirstByConvertedTo_IdOrderByCreatedAtDesc(UUID studentId);
}
