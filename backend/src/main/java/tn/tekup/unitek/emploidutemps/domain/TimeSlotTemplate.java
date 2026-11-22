package tn.tekup.unitek.emploidutemps.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.time.LocalTime;
import tn.tekup.unitek.shared.domain.TenantEntity;

/** A standard time slot, e.g. 08:45-10:15. */
@Entity
@Table(name = "time_slot_template", schema = "emploidutemps")
public class TimeSlotTemplate extends TenantEntity {

    @Column(nullable = false, length = 20)
    private String code;

    @Column(nullable = false)
    private LocalTime startTime;

    @Column(nullable = false)
    private LocalTime endTime;

    @Column(nullable = false)
    private Integer orderIndex;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 40)
    private TimeSlotType slotType = TimeSlotType.DAY;

    public TimeSlotTemplate() {
    }

    public String getCode() {
        return code;
    }

    public void setCode(String code) {
        this.code = code;
    }

    public LocalTime getStartTime() {
        return startTime;
    }

    public void setStartTime(LocalTime startTime) {
        this.startTime = startTime;
    }

    public LocalTime getEndTime() {
        return endTime;
    }

    public void setEndTime(LocalTime endTime) {
        this.endTime = endTime;
    }

    public Integer getOrderIndex() {
        return orderIndex;
    }

    public void setOrderIndex(Integer orderIndex) {
        this.orderIndex = orderIndex;
    }

    public TimeSlotType getSlotType() {
        return slotType;
    }

    public void setSlotType(TimeSlotType slotType) {
        this.slotType = slotType;
    }

}
