package tn.tekup.unitek.finances.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import tn.tekup.unitek.shared.domain.Money;
import tn.tekup.unitek.shared.domain.TenantEntity;

/**
 * One piece of paid work in a teacher's fees: hours taught in a session, an exam invigilation, a PFE student or a
 * jury seat. `sourceId` is the work it pays (the validated hours, the invigilation, the internship, the defense), so
 * the same work is never paid twice.
 */
@Entity
@Table(name = "teacher_payment_line", schema = "finances")
public class TeacherPaymentLine extends TenantEntity {

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 40)
    private TeacherFeeKind kind;

    @Column(nullable = false)
    private UUID sourceId;

    /** The validated hours paid, for teaching lines. */
    private UUID teacherAttendanceId;

    /** The day the work was done (used for the weekly totals). */
    @Column(nullable = false)
    private LocalDate workDate;

    /** Hours for teaching and invigilation; 1 for a PFE student or a jury seat. */
    @Column(nullable = false, precision = 5, scale = 2)
    private BigDecimal quantity;

    /** The grade's price for one unit, TND. */
    @Column(precision = 14, scale = 3)
    private BigDecimal rate;

    @Embedded
    private Money amount;

    private String label;

    /** The teacher's comment when he says this line is wrong. */
    @Column(length = 1000)
    private String claimComment;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "payment_id", nullable = false)
    private TeacherPayment payment;

    public TeacherPaymentLine() {
    }

    public TeacherFeeKind getKind() {
        return kind;
    }

    public void setKind(TeacherFeeKind kind) {
        this.kind = kind;
    }

    public UUID getSourceId() {
        return sourceId;
    }

    public void setSourceId(UUID sourceId) {
        this.sourceId = sourceId;
    }

    public UUID getTeacherAttendanceId() {
        return teacherAttendanceId;
    }

    public void setTeacherAttendanceId(UUID teacherAttendanceId) {
        this.teacherAttendanceId = teacherAttendanceId;
    }

    public LocalDate getWorkDate() {
        return workDate;
    }

    public void setWorkDate(LocalDate workDate) {
        this.workDate = workDate;
    }

    public BigDecimal getQuantity() {
        return quantity;
    }

    public void setQuantity(BigDecimal quantity) {
        this.quantity = quantity;
    }

    public BigDecimal getRate() {
        return rate;
    }

    public void setRate(BigDecimal rate) {
        this.rate = rate;
    }

    public Money getAmount() {
        return amount;
    }

    public void setAmount(Money amount) {
        this.amount = amount;
    }

    public String getLabel() {
        return label;
    }

    public void setLabel(String label) {
        this.label = label;
    }

    public String getClaimComment() {
        return claimComment;
    }

    public void setClaimComment(String claimComment) {
        this.claimComment = claimComment;
    }

    public TeacherPayment getPayment() {
        return payment;
    }

    public void setPayment(TeacherPayment payment) {
        this.payment = payment;
    }
}
