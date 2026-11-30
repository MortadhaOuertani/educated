package tn.tekup.unitek.finances.domain;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.hibernate.annotations.SQLRestriction;
import tn.tekup.unitek.shared.domain.TenantEntity;

/**
 * État de réalisation: a teacher's month of work (sessions, invigilations, PFE, juries). The teacher validates it or
 * claims some lines; the direction approves it. Only approved months are paid. The work itself is read from the
 * other modules; this keeps the answers, the comments and the staff's corrections ({@link TeacherStatementItem}).
 */
@Entity
@SQLRestriction("archived_at is null")
@Table(name = "teacher_statement", schema = "finances")
public class TeacherStatement extends TenantEntity {

    @Column(nullable = false)
    private UUID teacherId;

    @Column(nullable = false)
    private int year;

    @Column(nullable = false)
    private int month;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 40)
    private TeacherStatementStatus status = TeacherStatementStatus.OPEN;

    @Column(length = 4000)
    private String teacherComment;

    @Column(length = 4000)
    private String directionComment;

    private Instant teacherApprovedAt;

    private Instant directionApprovedAt;

    private UUID directionApprovedByUserId;

    /** When a reminder to approve was sent; cleared once the teacher reads it or answers. */
    private Instant reminderSentAt;

    @OneToMany(mappedBy = "statement", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<TeacherStatementItem> items = new ArrayList<>();

    public TeacherStatement() {
    }

    public TeacherStatement(UUID teacherId, YearMonth month) {
        this.teacherId = teacherId;
        this.year = month.getYear();
        this.month = month.getMonthValue();
    }

    public YearMonth yearMonth() {
        return YearMonth.of(year, month);
    }

    /** The line kept for this session or invigilation, if the teacher claimed it or the staff corrected it. */
    public Optional<TeacherStatementItem> item(StatementItemKind kind, UUID sourceId) {
        return items.stream().filter(i -> i.getSourceKind() == kind && i.getSourceId().equals(sourceId)).findFirst();
    }

    /** The line for this work, created when first needed. */
    public TeacherStatementItem itemFor(StatementItemKind kind, UUID sourceId) {
        return item(kind, sourceId).orElseGet(() -> {
            TeacherStatementItem item = new TeacherStatementItem(this, kind, sourceId);
            items.add(item);
            return item;
        });
    }

    public UUID getTeacherId() {
        return teacherId;
    }

    public int getYear() {
        return year;
    }

    public int getMonth() {
        return month;
    }

    public TeacherStatementStatus getStatus() {
        return status;
    }

    public void setStatus(TeacherStatementStatus status) {
        this.status = status;
    }

    public String getTeacherComment() {
        return teacherComment;
    }

    public void setTeacherComment(String teacherComment) {
        this.teacherComment = teacherComment;
    }

    public String getDirectionComment() {
        return directionComment;
    }

    public void setDirectionComment(String directionComment) {
        this.directionComment = directionComment;
    }

    public Instant getTeacherApprovedAt() {
        return teacherApprovedAt;
    }

    public void setTeacherApprovedAt(Instant teacherApprovedAt) {
        this.teacherApprovedAt = teacherApprovedAt;
    }

    public Instant getDirectionApprovedAt() {
        return directionApprovedAt;
    }

    public void setDirectionApprovedAt(Instant directionApprovedAt) {
        this.directionApprovedAt = directionApprovedAt;
    }

    public UUID getDirectionApprovedByUserId() {
        return directionApprovedByUserId;
    }

    public void setDirectionApprovedByUserId(UUID directionApprovedByUserId) {
        this.directionApprovedByUserId = directionApprovedByUserId;
    }

    public Instant getReminderSentAt() {
        return reminderSentAt;
    }

    public void setReminderSentAt(Instant reminderSentAt) {
        this.reminderSentAt = reminderSentAt;
    }

    public List<TeacherStatementItem> getItems() {
        return items;
    }
}
