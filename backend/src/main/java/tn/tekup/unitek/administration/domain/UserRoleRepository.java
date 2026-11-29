package tn.tekup.unitek.administration.domain;

import org.springframework.data.jpa.repository.Modifying;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import tn.tekup.unitek.shared.domain.PersonType;

public interface UserRoleRepository extends JpaRepository<UserRole, UUID> {

    /** Roles of a user in the current establishment (the tenant filter applies). */
    @EntityGraph(attributePaths = "role")
    List<UserRole> findAllByUserAccount_Id(UUID userAccountId);

    /** Every role given in the current establishment, with the roles read in the same query. */
    @EntityGraph(attributePaths = "role")
    List<UserRole> findAllBy();

    boolean existsByUserAccount_IdAndRole_Id(UUID userAccountId, UUID roleId);

    boolean existsByRole_Id(UUID roleId);

    /** Accounts of the given kind that have a role in the current establishment. */
    @Query("select distinct ur.userAccount.id from UserRole ur where ur.userAccount.personType = :type")
    List<UUID> findUserIdsByPersonType(@Param("type") PersonType type);

    /** Staff accounts of the current establishment, including accounts not linked to a person (administrators). */
    @Query("""
            select distinct ur.userAccount.id from UserRole ur
            where ur.userAccount.personType = tn.tekup.unitek.shared.domain.PersonType.STAFF
               or ur.userAccount.personType is null
            """)
    List<UUID> findStaffUserIds();

    /** Every role of an account, in every establishment. */
    @Modifying
    @Query(value = "delete from administration.user_role where user_account_id = :userId", nativeQuery = true)
    void deleteAllOfUser(@Param("userId") UUID userId);
}
