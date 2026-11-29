package tn.tekup.unitek.finances.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.util.UUID;
import org.hibernate.annotations.SQLRestriction;
import tn.tekup.unitek.shared.domain.TenantEntity;

/**
 * A line of a month the teacher claimed (with his comment) or the staff corrected: the minutes counted for a session
 * or an invigilation, which replace the recorded ones in the fees.
 */
@Entity
@SQLRestriction("archived_at is null")
@Table(name = "teacher_statement_item", schema = "finances")
public class TeacherStatementItem extends TenantEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "statement_id", nullable = false)
    private TeacherStatement statement;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 40)
    private StatementItemKind sourceKind;

    @Column(nullable = false)
    private UUID sourceId;

    /** Minutes counted, set by the staff to correct the recorded duration. */
    private Integer countedMinutes;

    @Column(length = 1000)
    private String claimComment;

    public TeacherStatementItem() {
    }

    TeacherStatementItem(TeacherStatement statement, StatementItemKind sourceKind, UUID sourceId) {
        this.statement = statement;
        this.sourceKind = sourceKind;
        this.sourceId = sourceId;
    }

    public TeacherStatement getStatement() {
        return statement;
    }

    public StatementItemKind getSourceKind() {
        return sourceKind;
    }

    public UUID getSourceId() {
        return sourceId;
    }

    public Integer getCountedMinutes() {
        return countedMinutes;
    }

    public void setCountedMinutes(Integer countedMinutes) {
        this.countedMinutes = countedMinutes;
    }

    public String getClaimComment() {
        return claimComment;
    }

    public void setClaimComment(String claimComment) {
        this.claimComment = claimComment;
    }
}
