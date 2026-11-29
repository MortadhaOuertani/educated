package tn.tekup.unitek.emploidutemps.service;

import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import tn.tekup.unitek.pedagogie.api.AssignmentTeacherChanged;
import tn.tekup.unitek.pedagogie.api.MakeUpConfirmed;
import tn.tekup.unitek.shared.tenant.TenantContext;

/** Schedules the make-up session once the pedagogie module has saved the confirmation. */
@Component
class MakeUpListener {

    private final TimetableService timetables;

    MakeUpListener(TimetableService timetables) {
        this.timetables = timetables;
    }

    @TransactionalEventListener
    void on(MakeUpConfirmed event) {
        TenantContext.runAs(event.establishmentId(), () -> timetables.scheduleMakeUp(event));
    }

    /** The teacher of an assignment changed: its sessions follow, once the pedagogie module has saved it. */
    @TransactionalEventListener
    void on(AssignmentTeacherChanged event) {
        TenantContext.runAs(event.establishmentId(), () -> timetables.reassignTeacher(event));
    }
}
