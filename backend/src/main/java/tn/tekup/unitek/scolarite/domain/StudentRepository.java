package tn.tekup.unitek.scolarite.domain;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface StudentRepository extends JpaRepository<Student, UUID>, JpaSpecificationExecutor<Student> {

    Optional<Student> findByMatricule(String matricule);

    boolean existsByPerson_NationalIdNumber(String number);

    boolean existsByPerson_EmailIgnoreCase(String email);

    boolean existsByPerson_EmailIgnoreCaseAndIdNot(String email, java.util.UUID id);

    boolean existsByPerson_PassportNumber(String number);

    /** The highest matricule with this prefix, archived students included (their matricule stays theirs). */
    @Query(value = "select max(matricule) from scolarite.student where matricule like concat(:prefix, '%')",
            nativeQuery = true)
    String maxMatriculeStartingWith(String prefix);

    /** Serialises matricule numbering until the end of the transaction (two acceptances at the same time). */
    @Query(value = "select pg_advisory_xact_lock(hashtext('scolarite.matricule')) is not null", nativeQuery = true)
    boolean lockMatriculeNumbering();

    @Query("""
            select s from Student s
            where s.archivedAt is null
              and (:text = ''
                or lower(s.matricule) like lower(concat('%', :text, '%'))
                or lower(s.person.firstName) like lower(concat('%', :text, '%'))
                or lower(s.person.lastName) like lower(concat('%', :text, '%')))
            """)
    Page<Student> search(@Param("text") String text, Pageable pageable);
}
